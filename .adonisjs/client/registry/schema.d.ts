/* eslint-disable prettier/prettier */
/// <reference path="../manifest.d.ts" />

import type { ExtractBody, ExtractErrorResponse, ExtractQuery, ExtractQueryForGet, ExtractResponse } from '@tuyau/core/types'
import type { InferInput, SimpleError } from '@vinejs/vine/types'

export type ParamValue = string | number | bigint | boolean

export interface Registry {
  'health.show': {
    methods: ["GET","HEAD"]
    pattern: '/health'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/health_controller').default['show']>>>
    }
  }
  'auth.register': {
    methods: ["POST"]
    pattern: '/api/v1/auth/register'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').registerValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').registerValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['register']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['register']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.verify_otp': {
    methods: ["POST"]
    pattern: '/api/v1/auth/verify-otp'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').verifyOtpValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').verifyOtpValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['verifyOtp']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['verifyOtp']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.resend_otp': {
    methods: ["POST"]
    pattern: '/api/v1/auth/resend-otp'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').resendOtpValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').resendOtpValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['resendOtp']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['resendOtp']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.login': {
    methods: ["POST"]
    pattern: '/api/v1/auth/login'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/auth').loginValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/auth').loginValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['login']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['login']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'auth.me': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/auth/me'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['me']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/auth_controller').default['me']>>>
    }
  }
  'onboarding.submit_kyc': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/kyc'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').submitKycValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').submitKycValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['submitKyc']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['submitKyc']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'onboarding.kyc_status': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/onboarding/kyc/status'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['kycStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['kycStatus']>>>
    }
  }
  'onboarding.resubmit_kyc': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/kyc/resubmit'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').resubmitKycValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').resubmitKycValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['resubmitKyc']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['resubmitKyc']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'onboarding.onboarding_status': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/onboarding/status'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['onboardingStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/onboarding_controller').default['onboardingStatus']>>>
    }
  }
  'lender_onboarding.business_info': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/lender/business-info'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').businessInfoValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').businessInfoValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['businessInfo']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['businessInfo']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'lender_onboarding.kyb_status': {
    methods: ["GET","HEAD"]
    pattern: '/api/v1/onboarding/lender/kyb/status'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['kybStatus']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['kybStatus']>>>
    }
  }
  'lender_onboarding.preferences': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/lender/preferences'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').preferencesValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').preferencesValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['preferences']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['preferences']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'lender_onboarding.complete': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/lender/complete'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['complete']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/lender_onboarding_controller').default['complete']>>>
    }
  }
  'borrower_onboarding.profile': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/borrower/profile'
    types: {
      body: ExtractBody<InferInput<(typeof import('#validators/onboarding').borrowerProfileValidator)>>
      paramsTuple: []
      params: {}
      query: ExtractQuery<InferInput<(typeof import('#validators/onboarding').borrowerProfileValidator)>>
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/borrower_onboarding_controller').default['profile']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/borrower_onboarding_controller').default['profile']>>> | { status: 422; response: { errors: SimpleError[] } }
    }
  }
  'borrower_onboarding.complete': {
    methods: ["POST"]
    pattern: '/api/v1/onboarding/borrower/complete'
    types: {
      body: {}
      paramsTuple: []
      params: {}
      query: {}
      response: ExtractResponse<Awaited<ReturnType<import('#controllers/borrower_onboarding_controller').default['complete']>>>
      errorResponse: ExtractErrorResponse<Awaited<ReturnType<import('#controllers/borrower_onboarding_controller').default['complete']>>>
    }
  }
}
