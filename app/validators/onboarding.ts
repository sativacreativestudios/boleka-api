import vine from '@vinejs/vine'

/**
 * Validator for POST /onboarding/kyc
 *
 * id_number is already on the user record from registration.
 * This endpoint just triggers submission — only selfie_placeholder is
 * accepted in the body (represents where a real selfie upload would go).
 */
export const submitKycValidator = vine.compile(
  vine.object({
    // Optional placeholder — no real file upload in this milestone
    selfie_placeholder: vine.string().trim().optional(),
  })
)

/**
 * Validator for POST /onboarding/kyc/resubmit — same shape as submit
 */
export const resubmitKycValidator = vine.compile(
  vine.object({
    selfie_placeholder: vine.string().trim().optional(),
  })
)

/**
 * Validator for POST /onboarding/lender/business-info
 */
export const businessInfoValidator = vine.compile(
  vine.object({
    operates_as: vine.enum(['individual', 'business'] as const),
    business_name: vine
      .string()
      .trim()
      .optional()
      .requiredWhen((field) => field.data.operates_as === 'business'),
    ncr_number: vine
      .string()
      .trim()
      .optional()
      .requiredWhen((field) => field.data.operates_as === 'business'),
  })
)

/**
 * Validator for POST /onboarding/lender/preferences
 */
export const preferencesValidator = vine.compile(
  vine.object({
    min_interest_rate: vine.number().min(0).max(100),
    max_interest_rate: vine.number().min(0).max(100),
    bio: vine.string().trim().optional(),
    township: vine.string().trim().optional(),
    town: vine.string().trim().optional(),
  })
)

/**
 * Validator for POST /onboarding/borrower/profile
 */
export const borrowerProfileValidator = vine.compile(
  vine.object({
    employment_status: vine.string().trim().optional(),
    monthly_income_est: vine.number().min(0).optional(),
  })
)


