/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  health: {
    show: typeof routes['health.show']
  }
  auth: {
    register: typeof routes['auth.register']
    verifyOtp: typeof routes['auth.verify_otp']
    resendOtp: typeof routes['auth.resend_otp']
    login: typeof routes['auth.login']
    me: typeof routes['auth.me']
  }
  onboarding: {
    submitKyc: typeof routes['onboarding.submit_kyc']
    kycStatus: typeof routes['onboarding.kyc_status']
    resubmitKyc: typeof routes['onboarding.resubmit_kyc']
    onboardingStatus: typeof routes['onboarding.onboarding_status']
  }
  lenderOnboarding: {
    businessInfo: typeof routes['lender_onboarding.business_info']
    kybStatus: typeof routes['lender_onboarding.kyb_status']
    preferences: typeof routes['lender_onboarding.preferences']
    complete: typeof routes['lender_onboarding.complete']
  }
  borrowerOnboarding: {
    profile: typeof routes['borrower_onboarding.profile']
    complete: typeof routes['borrower_onboarding.complete']
  }
}
