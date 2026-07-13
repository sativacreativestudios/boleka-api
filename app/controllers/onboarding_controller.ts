import type { HttpContext } from '@adonisjs/core/http'
import { DateTime } from 'luxon'
import { errors as vineErrors } from '@vinejs/vine'
import User from '#models/user'
import KycRecord from '#models/kyc_record'
import OnboardingToken from '#models/onboarding_token'
import { kycService } from '#services/kyc_service'
import { emailService } from '#services/email_service'
import { submitKycValidator, resubmitKycValidator } from '#validators/onboarding'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function apiError(message: string, fields?: Record<string, string>) {
  return fields ? { error: 'validation_error', message, fields } : { error: 'error', message }
}

/**
 * Compute the next recommended endpoint for the mobile app based on
 * where the user currently is in their onboarding journey.
 */
function computeNextEndpoint(
  role: 'lender' | 'borrower',
  currentStep: string,
  kycStatus: string
): string {
  // KYC not yet started
  if (currentStep === 'personal_details_complete') {
    return '/api/v1/onboarding/kyc'
  }

  // KYC submitted but still pending
  if (currentStep === 'kyc_submitted' && kycStatus === 'pending') {
    return '/api/v1/onboarding/kyc/status'
  }

  // KYC rejected — user can resubmit
  if (kycStatus === 'rejected') {
    return '/api/v1/onboarding/kyc/resubmit'
  }

  // KYC verified — route to role-specific next step
  if (kycStatus === 'verified') {
    if (role === 'lender') {
      if (currentStep === 'kyc_submitted' || currentStep === 'personal_details_complete') {
        return '/api/v1/onboarding/lender/business-info'
      }
      if (currentStep === 'business_info_submitted') {
        return '/api/v1/onboarding/lender/preferences'
      }
      if (currentStep === 'preferences_submitted') {
        return '/api/v1/onboarding/lender/complete'
      }
    }

    if (role === 'borrower') {
      if (currentStep === 'kyc_submitted' || currentStep === 'personal_details_complete') {
        return '/api/v1/onboarding/borrower/profile'
      }
      if (currentStep === 'profile_submitted') {
        return '/api/v1/onboarding/borrower/complete'
      }
    }
  }

  return '/api/v1/onboarding/status'
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export default class OnboardingController {
  /**
   * POST /onboarding/kyc
   * Protected by onboarding_auth_middleware.
   */
  async submitKyc(ctx: HttpContext) {
    const { request, response } = ctx

    try {
      await submitKycValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) fields[msg.field] = msg.message
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const { userId, tokenId } = ctx.onboardingSession
    const user = await User.findOrFail(userId)

    // Guard: already pending or verified
    if (user.kycStatus === 'pending' || user.kycStatus === 'verified') {
      return response.badRequest(
        apiError(
          `KYC already ${user.kycStatus} — use GET /onboarding/kyc/status to check progress`
        )
      )
    }

    // Submit via service (interface binding — never class name)
    const { providerRef, status } = await kycService.submit(userId, user.idNumber)

    const kycRecord = await KycRecord.create({
      userId,
      provider: 'mock',
      providerRef,
      status,
    })

    user.kycStatus = 'pending'
    await user.save()

    // Advance onboarding step on the token
    await OnboardingToken.query().where('id', tokenId).update({ current_step: 'kyc_submitted' })
    ctx.onboardingSession.currentStep = 'kyc_submitted'

    return response.accepted({ kycRecordId: kycRecord.id, status: kycRecord.status })
  }

  /**
   * GET /onboarding/kyc/status
   * Protected by onboarding_auth_middleware.
   * Designed to be polled by the mobile app while status is 'pending'.
   */
  async kycStatus(ctx: HttpContext) {
    const { response } = ctx
    const { userId } = ctx.onboardingSession

    const user = await User.findOrFail(userId)

    const kycRecord = await KycRecord.query()
      .where('user_id', userId)
      .orderBy('created_at', 'desc')
      .first()

    if (!kycRecord) {
      return response.notFound(apiError('No KYC record found — submit KYC first'))
    }

    // If already settled, return without calling the service again
    if (kycRecord.status !== 'pending') {
      return response.ok({
        status: kycRecord.status,
        reason: kycRecord.rejectionReason ?? undefined,
      })
    }

    // Poll service
    const { status, reason } = await kycService.checkStatus(kycRecord.providerRef!, user.idNumber)

    // Transition: persist the change exactly once
    if (status !== 'pending') {
      const wasAlreadySettled = kycRecord.status !== 'pending'

      kycRecord.status = status
      if (status === 'verified') {
        kycRecord.verifiedAt = DateTime.now()
      }
      if (status === 'rejected') {
        kycRecord.rejectionReason = reason ?? 'Identity verification failed'
      }
      await kycRecord.save()

      // Sync user-level KYC status and fire email — once per transition only
      if (!wasAlreadySettled) {
        user.kycStatus = status
        await user.save()

        if (status === 'verified') {
          void emailService.sendKycVerifiedEmail(user)
        } else if (status === 'rejected') {
          void emailService.sendKycRejectedEmail(user, kycRecord.rejectionReason ?? 'Identity verification failed')
        }
      }
    }

    return response.ok({
      status,
      reason: status === 'rejected' ? (reason ?? kycRecord.rejectionReason) : undefined,
    })
  }

  /**
   * POST /onboarding/kyc/resubmit
   * Protected by onboarding_auth_middleware.
   * Only allowed when kyc_status = 'rejected'.
   */
  async resubmitKyc(ctx: HttpContext) {
    const { request, response } = ctx

    try {
      await resubmitKycValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) fields[msg.field] = msg.message
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const { userId, tokenId } = ctx.onboardingSession
    const user = await User.findOrFail(userId)

    if (user.kycStatus !== 'rejected') {
      return response.badRequest(
        apiError(
          `KYC resubmission only allowed after a rejection. Current status: ${user.kycStatus}`
        )
      )
    }

    // Update user's ID number in the database before submitting
    const resubmittedId = request.input('id_number')
    if (resubmittedId) {
      user.idNumber = resubmittedId
      await user.save()
    }

    const { providerRef, status } = await kycService.submit(userId, user.idNumber)

    const kycRecord = await KycRecord.create({
      userId,
      provider: 'mock',
      providerRef,
      status,
    })

    user.kycStatus = 'pending'
    await user.save()

    await OnboardingToken.query().where('id', tokenId).update({ current_step: 'kyc_submitted' })
    ctx.onboardingSession.currentStep = 'kyc_submitted'

    return response.accepted({ kycRecordId: kycRecord.id, status: kycRecord.status })
  }

  /**
   * GET /onboarding/status
   * Protected by onboarding_auth_middleware.
   * Returns current onboarding state so the Expo app can resume correctly
   * after being closed mid-flow.
   */
  async onboardingStatus(ctx: HttpContext) {
    const { response } = ctx
    const { userId, role, currentStep } = ctx.onboardingSession

    const user = await User.findOrFail(userId)

    return response.ok({
      role,
      currentStep,
      kycStatus: user.kycStatus,
      phoneVerified: user.phoneVerifiedAt !== null,
      nextEndpoint: computeNextEndpoint(role, currentStep, user.kycStatus),
    })
  }
}
