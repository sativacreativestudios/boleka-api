import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'health.show': { paramsTuple?: []; params?: {} }
    'auth.register': { paramsTuple?: []; params?: {} }
    'auth.verify_otp': { paramsTuple?: []; params?: {} }
    'auth.resend_otp': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'auth.me': { paramsTuple?: []; params?: {} }
    'onboarding.submit_kyc': { paramsTuple?: []; params?: {} }
    'onboarding.kyc_status': { paramsTuple?: []; params?: {} }
    'onboarding.resubmit_kyc': { paramsTuple?: []; params?: {} }
    'onboarding.onboarding_status': { paramsTuple?: []; params?: {} }
    'lender_onboarding.business_info': { paramsTuple?: []; params?: {} }
    'lender_onboarding.kyb_status': { paramsTuple?: []; params?: {} }
    'lender_onboarding.preferences': { paramsTuple?: []; params?: {} }
    'lender_onboarding.complete': { paramsTuple?: []; params?: {} }
    'borrower_onboarding.profile': { paramsTuple?: []; params?: {} }
    'borrower_onboarding.complete': { paramsTuple?: []; params?: {} }
  }
  GET: {
    'health.show': { paramsTuple?: []; params?: {} }
    'auth.me': { paramsTuple?: []; params?: {} }
    'onboarding.kyc_status': { paramsTuple?: []; params?: {} }
    'onboarding.onboarding_status': { paramsTuple?: []; params?: {} }
    'lender_onboarding.kyb_status': { paramsTuple?: []; params?: {} }
  }
  HEAD: {
    'health.show': { paramsTuple?: []; params?: {} }
    'auth.me': { paramsTuple?: []; params?: {} }
    'onboarding.kyc_status': { paramsTuple?: []; params?: {} }
    'onboarding.onboarding_status': { paramsTuple?: []; params?: {} }
    'lender_onboarding.kyb_status': { paramsTuple?: []; params?: {} }
  }
  POST: {
    'auth.register': { paramsTuple?: []; params?: {} }
    'auth.verify_otp': { paramsTuple?: []; params?: {} }
    'auth.resend_otp': { paramsTuple?: []; params?: {} }
    'auth.login': { paramsTuple?: []; params?: {} }
    'onboarding.submit_kyc': { paramsTuple?: []; params?: {} }
    'onboarding.resubmit_kyc': { paramsTuple?: []; params?: {} }
    'lender_onboarding.business_info': { paramsTuple?: []; params?: {} }
    'lender_onboarding.preferences': { paramsTuple?: []; params?: {} }
    'lender_onboarding.complete': { paramsTuple?: []; params?: {} }
    'borrower_onboarding.profile': { paramsTuple?: []; params?: {} }
    'borrower_onboarding.complete': { paramsTuple?: []; params?: {} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}