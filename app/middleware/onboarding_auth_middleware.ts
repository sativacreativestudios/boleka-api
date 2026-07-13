import { createHash } from 'node:crypto'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { DateTime } from 'luxon'
import OnboardingToken from '#models/onboarding_token'

/**
 * OnboardingAuthMiddleware
 *
 * Guards all in-progress onboarding routes. Expects a Bearer token in the
 * Authorization header — this is the raw onboarding token issued by
 * POST /auth/verify-otp, NOT the full session access token.
 *
 * On success, attaches { userId, role, currentStep, tokenId } to the request
 * context so downstream controllers don't need to re-query the token.
 *
 * Returns 401 on any failure: missing header, token not found, token expired.
 * Never reveals which check failed to avoid enumeration.
 */
export default class OnboardingAuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const authHeader = ctx.request.header('Authorization')

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ctx.response.unauthorized({ error: 'unauthorized', message: 'Missing onboarding token' })
    }

    const rawToken = authHeader.slice(7) // strip "Bearer "
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const onboardingToken = await OnboardingToken.query()
      .where('token_hash', tokenHash)
      .first()

    if (!onboardingToken) {
      return ctx.response.unauthorized({ error: 'unauthorized', message: 'Invalid or expired onboarding token' })
    }

    if (DateTime.now() > onboardingToken.expiresAt) {
      // Clean up expired token
      await onboardingToken.delete()
      return ctx.response.unauthorized({ error: 'unauthorized', message: 'Invalid or expired onboarding token' })
    }

    // Attach to context for downstream use
    ctx.onboardingSession = {
      userId: onboardingToken.userId,
      role: onboardingToken.role,
      currentStep: onboardingToken.currentStep,
      tokenId: onboardingToken.id,
    }

    return next()
  }
}

// ---------------------------------------------------------------------------
// Module augmentation — makes ctx.onboardingSession available type-safely
// ---------------------------------------------------------------------------
declare module '@adonisjs/core/http' {
  interface HttpContext {
    onboardingSession: {
      userId: string
      role: 'lender' | 'borrower'
      currentStep: string
      tokenId: string
    }
  }
}
