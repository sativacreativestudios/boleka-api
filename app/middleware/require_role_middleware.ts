import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * RequireRoleMiddleware
 *
 * Named middleware to enforce role-based access control during onboarding.
 * Used to ensure lender-only endpoints can only be accessed by lenders,
 * and borrower-only endpoints by borrowers.
 */
export default class RequireRoleMiddleware {
  async handle(ctx: HttpContext, next: NextFn, options: { role: 'lender' | 'borrower' }) {
    if (!ctx.onboardingSession) {
      return ctx.response.unauthorized({
        error: 'unauthorized',
        message: 'Missing onboarding session',
      })
    }

    const allowedRole = options.role
    if (ctx.onboardingSession.role !== allowedRole) {
      return ctx.response.forbidden({
        error: 'forbidden',
        message: `Access denied: role mismatch. Required: ${allowedRole}, Current: ${ctx.onboardingSession.role}`,
      })
    }

    return next()
  }
}
