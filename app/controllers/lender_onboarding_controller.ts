import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import { errors as vineErrors } from '@vinejs/vine'
import User from '#models/user'
import LenderProfile from '#models/lender_profile'
import KybRecord from '#models/kyb_record'
import OnboardingToken from '#models/onboarding_token'
import { kybService } from '#services/kyb_service'
import { emailService } from '#services/email_service'
import { businessInfoValidator, preferencesValidator } from '#validators/onboarding'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function apiError(message: string, fields?: Record<string, string>) {
  return fields ? { error: 'validation_error', message, fields } : { error: 'error', message }
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export default class LenderOnboardingController {
  /**
   * POST /onboarding/lender/business-info
   * Protected by onboardingAuth + requireRole('lender')
   */
  async businessInfo(ctx: HttpContext) {
    const { request, response } = ctx
    let data: Awaited<ReturnType<typeof businessInfoValidator.validate>>

    try {
      data = await businessInfoValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) fields[msg.field] = msg.message
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const { userId, tokenId } = ctx.onboardingSession

    // Retrieve or create LenderProfile
    let profile = await LenderProfile.findBy('userId', userId)
    if (!profile) {
      profile = new LenderProfile()
      profile.userId = userId
    }

    // Guard: block re-submission if KYB is already pending or verified
    if (profile.kybStatus === 'pending' || profile.kybStatus === 'verified') {
      return response.badRequest(
        apiError(
          `KYB verification is already ${profile.kybStatus}`
        )
      )
    }

    profile.operatesAs = data.operates_as

    if (data.operates_as === 'individual') {
      profile.businessName = null
      profile.ncrNumber = null
      profile.kybStatus = 'not_applicable'
      await profile.save()
    } else {
      profile.businessName = data.business_name || null
      profile.ncrNumber = data.ncr_number || null
      profile.kybStatus = 'pending'
      await profile.save()

      // Submit NCR verification via KybService
      const { providerRef, status } = await kybService.submit(profile.id, data.ncr_number!)

      // Create KybRecord row (uses constructed providerRef inside status check)
      await KybRecord.create({
        lenderProfileId: profile.id,
        ncrNumber: data.ncr_number!,
        provider: 'mock',
        status,
      })
    }

    // Update onboarding token step to business_info_submitted
    await OnboardingToken.query().where('id', tokenId).update({ current_step: 'business_info_submitted' })
    ctx.onboardingSession.currentStep = 'business_info_submitted'

    return response.created(profile)
  }

  /**
   * GET /onboarding/lender/kyb/status
   * Protected by onboardingAuth + requireRole('lender')
   */
  async kybStatus(ctx: HttpContext) {
    const { response } = ctx
    const { userId } = ctx.onboardingSession

    const profile = await LenderProfile.findBy('userId', userId)
    if (!profile) {
      return response.notFound(apiError('Lender profile not found'))
    }

    if (profile.kybStatus === 'not_applicable') {
      return response.ok({ status: 'not_applicable' })
    }

    const kybRecord = await KybRecord.query()
      .where('lender_profile_id', profile.id)
      .orderBy('created_at', 'desc')
      .first()

    if (!kybRecord) {
      return response.notFound(apiError('No KYB record found — submit business info first'))
    }

    if (kybRecord.status !== 'pending') {
      return response.ok({
        status: kybRecord.status,
      })
    }

    // Dynamic reconstruction of providerRef since it's not in DB
    const providerRef = `mock_kyb_${kybRecord.id}_t${Math.floor(kybRecord.createdAt.toMillis() / 1000)}`

    // Poll service
    const { status, reason } = await kybService.checkStatus(providerRef, kybRecord.ncrNumber)

    if (status !== 'pending') {
      const wasAlreadySettled = kybRecord.status !== 'pending'

      kybRecord.status = status
      if (status === 'verified') {
        kybRecord.verifiedAt = DateTime.now()
      }
      await kybRecord.save()

      // Sync lender profile level status and fire email — once per transition only
      if (!wasAlreadySettled) {
        profile.kybStatus = status
        await profile.save()

        const user = await User.findOrFail(userId)
        if (status === 'verified') {
          void emailService.sendKybVerifiedEmail(user)
        } else if (status === 'rejected') {
          void emailService.sendKybRejectedEmail(user, reason ?? 'Business verification failed')
        }
      }
    }

    return response.ok({
      status,
      reason: status === 'rejected' ? (reason ?? 'Business verification failed') : undefined,
    })
  }

  /**
   * POST /onboarding/lender/preferences
   * Protected by onboardingAuth + requireRole('lender')
   */
  async preferences(ctx: HttpContext) {
    const { request, response } = ctx
    let data: Awaited<ReturnType<typeof preferencesValidator.validate>>

    try {
      data = await preferencesValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) fields[msg.field] = msg.message
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    if (data.min_interest_rate > data.max_interest_rate) {
      return response.unprocessableEntity(
        apiError('Validation failed', {
          min_interest_rate: 'min_interest_rate must be less than or equal to max_interest_rate',
        })
      )
    }

    const { userId, tokenId } = ctx.onboardingSession

    const profile = await LenderProfile.findBy('userId', userId)
    if (!profile) {
      return response.notFound(apiError('Lender profile not found'))
    }

    profile.minInterestRate = data.min_interest_rate
    profile.maxInterestRate = data.max_interest_rate
    profile.bio = data.bio ?? null
    await profile.save()

    // Update township/town on User if provided
    if (data.township !== undefined || data.town !== undefined) {
      const user = await User.findOrFail(userId)
      if (data.township !== undefined) user.township = data.township
      if (data.town !== undefined) user.town = data.town
      await user.save()
    }

    // Update onboarding token step to preferences_submitted
    await OnboardingToken.query().where('id', tokenId).update({ current_step: 'preferences_submitted' })
    ctx.onboardingSession.currentStep = 'preferences_submitted'

    return response.ok(profile)
  }

  /**
   * POST /onboarding/lender/complete
   * Protected by onboardingAuth + requireRole('lender')
   */
  async complete(ctx: HttpContext) {
    const { response } = ctx
    const { userId, tokenId } = ctx.onboardingSession

    const user = await User.findOrFail(userId)
    const profile = await LenderProfile.findBy('userId', userId)

    if (!profile) {
      return response.badRequest(apiError('Lender profile not found'))
    }

    // Verify KYC gate
    if (user.kycStatus !== 'verified') {
      return response.badRequest(
        apiError(`KYC verification must be verified. Current status: ${user.kycStatus}`)
      )
    }

    // Verify KYB gate
    if (profile.kybStatus !== 'not_applicable' && profile.kybStatus !== 'verified') {
      return response.badRequest(
        apiError(`KYB verification must be verified or not_applicable. Current status: ${profile.kybStatus}`)
      )
    }

    // Complete onboarding: activate user
    user.status = 'active'
    await user.save()

    // Delete onboarding token
    const tokenRecord = await OnboardingToken.find(tokenId)
    if (tokenRecord) {
      await tokenRecord.delete()
    }

    // Issue full access token
    const token = await User.accessTokens.create(user)
    const tokenValue = token.value!.release()

    // Send onboarding complete email (fire-and-forget)
    void emailService.sendOnboardingCompleteEmail(user)

    return response.ok({
      accessToken: tokenValue,
      user: {
        id: user.id,
        first_name: user.firstName,
        last_name: user.lastName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        kyc_status: user.kycStatus,
      },
    })
  }
}
