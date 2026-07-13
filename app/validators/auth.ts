import vine from '@vinejs/vine'

/**
 * Validator for POST /auth/register
 *
 * Rules:
 *  - role: must be 'lender' or 'borrower'
 *  - phone: South African mobile — +27 followed by 6, 7, or 8, then 8 more digits
 *  - id_number: exactly 13 digits (SA ID format)
 *  - email: valid format, max 254 chars
 *  - password: min 8 chars, at least 1 uppercase, 1 digit, 1 special character
 *  - confirm_password: must match password field
 *
 * Note: uniqueness checks (email, phone, id_number) are done manually in the
 * controller with explicit 409 responses — not here — so we can return
 * field-level conflict messages per the PHASES.md spec.
 */
export const registerValidator = vine.compile(
  vine.object({
    role: vine.enum(['lender', 'borrower'] as const),
    first_name: vine.string().trim().minLength(1).maxLength(100),
    last_name: vine.string().trim().minLength(1).maxLength(100),
    email: vine.string().email().maxLength(254).normalizeEmail(),
    // VineJS v4: pass the custom message as the second arg to .regex()
    phone: vine
      .string()
      .regex(
        /^\+27[678]\d{8}$/,
        'phone must be a valid South African mobile number (+27 followed by 6/7/8 then 8 digits)'
      ),
    id_number: vine
      .string()
      .regex(/^\d{13}$/, 'id_number must be exactly 13 digits'),
    password: vine
      .string()
      .minLength(8)
      .regex(
        /^(?=.*[A-Z])(?=.*\d)(?=.*[^a-zA-Z0-9])/,
        'password must contain at least 1 uppercase letter, 1 number, and 1 special character'
      ),
    confirm_password: vine.string().sameAs('password'),
    township: vine.string().trim().optional(),
    town: vine.string().trim().optional(),
  })
)

/**
 * Validator for POST /auth/verify-otp
 */
export const verifyOtpValidator = vine.compile(
  vine.object({
    user_id: vine.string().uuid(),
    code: vine
      .string()
      .regex(/^\d{6}$/, 'code must be a 6-digit number'),
  })
)

/**
 * Validator for POST /auth/resend-otp
 */
export const resendOtpValidator = vine.compile(
  vine.object({
    user_id: vine.string().uuid(),
  })
)

/**
 * Validator for POST /auth/login
 */
export const loginValidator = vine.compile(
  vine.object({
    uid: vine.string().trim().minLength(1),
    password: vine.string().minLength(1),
  })
)

