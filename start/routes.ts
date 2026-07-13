/*
|--------------------------------------------------------------------------
| Routes file
|--------------------------------------------------------------------------
*/

import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'

const HealthController = () => import('#controllers/health_controller')
const AuthController = () => import('#controllers/auth_controller')
const OnboardingController = () => import('#controllers/onboarding_controller')
const LenderOnboardingController = () => import('#controllers/lender_onboarding_controller')
const BorrowerOnboardingController = () => import('#controllers/borrower_onboarding_controller')

/*
|--------------------------------------------------------------------------
| Health check
|--------------------------------------------------------------------------
*/
router.get('/health', [HealthController, 'show'])

/*
|--------------------------------------------------------------------------
| API v1
|--------------------------------------------------------------------------
*/
router
  .group(() => {
    // ── Auth (no token required) ─────────────────────────────────────────
    router.post('/auth/register', [AuthController, 'register'])
    router.post('/auth/verify-otp', [AuthController, 'verifyOtp'])
    router.post('/auth/resend-otp', [AuthController, 'resendOtp'])
    router.post('/auth/login', [AuthController, 'login'])

    // ── Profile (requires full auth session token) ────────────────────────
    router.get('/auth/me', [AuthController, 'me']).use(middleware.auth())

    // ── Shared onboarding (requires valid onboarding token) ──────────────
    router
      .group(() => {
        // KYC flow
        router.post('/onboarding/kyc', [OnboardingController, 'submitKyc'])
        router.get('/onboarding/kyc/status', [OnboardingController, 'kycStatus'])
        router.post('/onboarding/kyc/resubmit', [OnboardingController, 'resubmitKyc'])

        // Resume hint
        router.get('/onboarding/status', [OnboardingController, 'onboardingStatus'])

        // Lender onboarding continuation (restricted to 'lender' role)
        router
          .group(() => {
            router.post('/onboarding/lender/business-info', [LenderOnboardingController, 'businessInfo'])
            router.get('/onboarding/lender/kyb/status', [LenderOnboardingController, 'kybStatus'])
            router.post('/onboarding/lender/preferences', [LenderOnboardingController, 'preferences'])
            router.post('/onboarding/lender/complete', [LenderOnboardingController, 'complete'])
          })
          .use(middleware.requireRole({ role: 'lender' }))

        // Borrower onboarding continuation (restricted to 'borrower' role)
        router
          .group(() => {
            router.post('/onboarding/borrower/profile', [BorrowerOnboardingController, 'profile'])
            router.post('/onboarding/borrower/complete', [BorrowerOnboardingController, 'complete'])
          })
          .use(middleware.requireRole({ role: 'borrower' }))
      })
      .use(middleware.onboardingAuth())
  })
  .prefix('/api/v1')
