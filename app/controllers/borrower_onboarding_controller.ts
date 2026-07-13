import type { HttpContext } from '@adonisjs/core/http'
import { errors as vineErrors } from '@vinejs/vine'
import User from '#models/user'
import BorrowerProfile from '#models/borrower_profile'
import OnboardingToken from '#models/onboarding_token'
import { emailService } from '#services/email_service'
import { borrowerProfileValidator } from '#validators/onboarding'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function apiError(message: string, fields?: Record<string, string>) {
  return fields ? { error: 'validation_error', message, fields } : { error: 'error', message }
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export default class BorrowerOnboardingController {
  /**
   * POST /onboarding/borrower/profile
   * Protected by onboardingAuth + requireRole('borrower')
   */
  async profile(ctx: HttpContext) {
    const { request, response } = ctx
    let data: Awaited<ReturnType<typeof borrowerProfileValidator.validate>>

    try {
      data = await borrowerProfileValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) fields[msg.field] = msg.message
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const { userId, tokenId } = ctx.onboardingSession

    // Retrieve or create BorrowerProfile
    let bProfile = await BorrowerProfile.findBy('userId', userId)
    if (!bProfile) {
      bProfile = new BorrowerProfile()
      bProfile.userId = userId
    }

    bProfile.employmentStatus = data.employment_status ?? null
    bProfile.monthlyIncomeEst = data.monthly_income_est ?? null
    await bProfile.save()

    // Update onboarding token step to profile_submitted
    await OnboardingToken.query().where('id', tokenId).update({ current_step: 'profile_submitted' })
    ctx.onboardingSession.currentStep = 'profile_submitted'

    return response.created(bProfile)
  }

  /**
   * POST /onboarding/borrower/complete
   * Protected by onboardingAuth + requireRole('borrower')
   */
  async complete(ctx: HttpContext) {
    const { response } = ctx
    const { userId, tokenId } = ctx.onboardingSession

    const user = await User.findOrFail(userId)

    // Verify KYC gate (no KYB requirement for borrowers)
    if (user.kycStatus !== 'verified') {
      return response.badRequest(
        apiError(`KYC verification must be verified. Current status: ${user.kycStatus}`)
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
