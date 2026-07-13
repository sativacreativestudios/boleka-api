/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

const placeholder: any = {}

const routes = {
  'health.show': {
    methods: ["GET","HEAD"],
    pattern: '/health',
    tokens: [{"old":"/health","type":0,"val":"health","end":""}],
    types: placeholder as Registry['health.show']['types'],
  },
  'auth.register': {
    methods: ["POST"],
    pattern: '/api/v1/auth/register',
    tokens: [{"old":"/api/v1/auth/register","type":0,"val":"api","end":""},{"old":"/api/v1/auth/register","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/register","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/register","type":0,"val":"register","end":""}],
    types: placeholder as Registry['auth.register']['types'],
  },
  'auth.verify_otp': {
    methods: ["POST"],
    pattern: '/api/v1/auth/verify-otp',
    tokens: [{"old":"/api/v1/auth/verify-otp","type":0,"val":"api","end":""},{"old":"/api/v1/auth/verify-otp","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/verify-otp","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/verify-otp","type":0,"val":"verify-otp","end":""}],
    types: placeholder as Registry['auth.verify_otp']['types'],
  },
  'auth.resend_otp': {
    methods: ["POST"],
    pattern: '/api/v1/auth/resend-otp',
    tokens: [{"old":"/api/v1/auth/resend-otp","type":0,"val":"api","end":""},{"old":"/api/v1/auth/resend-otp","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/resend-otp","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/resend-otp","type":0,"val":"resend-otp","end":""}],
    types: placeholder as Registry['auth.resend_otp']['types'],
  },
  'auth.login': {
    methods: ["POST"],
    pattern: '/api/v1/auth/login',
    tokens: [{"old":"/api/v1/auth/login","type":0,"val":"api","end":""},{"old":"/api/v1/auth/login","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/login","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/login","type":0,"val":"login","end":""}],
    types: placeholder as Registry['auth.login']['types'],
  },
  'auth.me': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/auth/me',
    tokens: [{"old":"/api/v1/auth/me","type":0,"val":"api","end":""},{"old":"/api/v1/auth/me","type":0,"val":"v1","end":""},{"old":"/api/v1/auth/me","type":0,"val":"auth","end":""},{"old":"/api/v1/auth/me","type":0,"val":"me","end":""}],
    types: placeholder as Registry['auth.me']['types'],
  },
  'onboarding.submit_kyc': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/kyc',
    tokens: [{"old":"/api/v1/onboarding/kyc","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/kyc","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/kyc","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/kyc","type":0,"val":"kyc","end":""}],
    types: placeholder as Registry['onboarding.submit_kyc']['types'],
  },
  'onboarding.kyc_status': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/onboarding/kyc/status',
    tokens: [{"old":"/api/v1/onboarding/kyc/status","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/kyc/status","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/kyc/status","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/kyc/status","type":0,"val":"kyc","end":""},{"old":"/api/v1/onboarding/kyc/status","type":0,"val":"status","end":""}],
    types: placeholder as Registry['onboarding.kyc_status']['types'],
  },
  'onboarding.resubmit_kyc': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/kyc/resubmit',
    tokens: [{"old":"/api/v1/onboarding/kyc/resubmit","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/kyc/resubmit","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/kyc/resubmit","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/kyc/resubmit","type":0,"val":"kyc","end":""},{"old":"/api/v1/onboarding/kyc/resubmit","type":0,"val":"resubmit","end":""}],
    types: placeholder as Registry['onboarding.resubmit_kyc']['types'],
  },
  'onboarding.onboarding_status': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/onboarding/status',
    tokens: [{"old":"/api/v1/onboarding/status","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/status","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/status","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/status","type":0,"val":"status","end":""}],
    types: placeholder as Registry['onboarding.onboarding_status']['types'],
  },
  'lender_onboarding.business_info': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/lender/business-info',
    tokens: [{"old":"/api/v1/onboarding/lender/business-info","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/lender/business-info","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/lender/business-info","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/lender/business-info","type":0,"val":"lender","end":""},{"old":"/api/v1/onboarding/lender/business-info","type":0,"val":"business-info","end":""}],
    types: placeholder as Registry['lender_onboarding.business_info']['types'],
  },
  'lender_onboarding.kyb_status': {
    methods: ["GET","HEAD"],
    pattern: '/api/v1/onboarding/lender/kyb/status',
    tokens: [{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"lender","end":""},{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"kyb","end":""},{"old":"/api/v1/onboarding/lender/kyb/status","type":0,"val":"status","end":""}],
    types: placeholder as Registry['lender_onboarding.kyb_status']['types'],
  },
  'lender_onboarding.preferences': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/lender/preferences',
    tokens: [{"old":"/api/v1/onboarding/lender/preferences","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/lender/preferences","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/lender/preferences","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/lender/preferences","type":0,"val":"lender","end":""},{"old":"/api/v1/onboarding/lender/preferences","type":0,"val":"preferences","end":""}],
    types: placeholder as Registry['lender_onboarding.preferences']['types'],
  },
  'lender_onboarding.complete': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/lender/complete',
    tokens: [{"old":"/api/v1/onboarding/lender/complete","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/lender/complete","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/lender/complete","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/lender/complete","type":0,"val":"lender","end":""},{"old":"/api/v1/onboarding/lender/complete","type":0,"val":"complete","end":""}],
    types: placeholder as Registry['lender_onboarding.complete']['types'],
  },
  'borrower_onboarding.profile': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/borrower/profile',
    tokens: [{"old":"/api/v1/onboarding/borrower/profile","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/borrower/profile","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/borrower/profile","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/borrower/profile","type":0,"val":"borrower","end":""},{"old":"/api/v1/onboarding/borrower/profile","type":0,"val":"profile","end":""}],
    types: placeholder as Registry['borrower_onboarding.profile']['types'],
  },
  'borrower_onboarding.complete': {
    methods: ["POST"],
    pattern: '/api/v1/onboarding/borrower/complete',
    tokens: [{"old":"/api/v1/onboarding/borrower/complete","type":0,"val":"api","end":""},{"old":"/api/v1/onboarding/borrower/complete","type":0,"val":"v1","end":""},{"old":"/api/v1/onboarding/borrower/complete","type":0,"val":"onboarding","end":""},{"old":"/api/v1/onboarding/borrower/complete","type":0,"val":"borrower","end":""},{"old":"/api/v1/onboarding/borrower/complete","type":0,"val":"complete","end":""}],
    types: placeholder as Registry['borrower_onboarding.complete']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
