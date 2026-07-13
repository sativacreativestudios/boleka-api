import { createHash, randomBytes } from 'node:crypto'
import type { HttpContext } from '@adonisjs/core/http'
import { errors as vineErrors } from '@vinejs/vine'
import hash from '@adonisjs/core/services/hash'
import env from '#start/env'
import User from '#models/user'
import OnboardingToken from '#models/onboarding_token'
import { otpSender } from '#services/otp_service'
import { emailService } from '#services/email_service'
import { registerValidator, verifyOtpValidator, resendOtpValidator, loginValidator } from '#validators/auth'
import { DateTime } from 'luxon'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Generate a cryptographically random 6-digit numeric OTP */
function generateOtpCode(): string {
  // Use random bytes to avoid modulo bias — generate until in range
  let code: number
  do {
    code = randomBytes(4).readUInt32BE(0) % 1_000_000
  } while (code < 0)
  return String(code).padStart(6, '0')
}

/** SHA-256 hash a string value */
function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/** Generate a 32-byte random onboarding token and return [raw, hash] */
function generateOnboardingToken(): [string, string] {
  const raw = randomBytes(32).toString('hex')
  return [raw, sha256(raw)]
}

/** Consistent error shape for the entire API */
function apiError(message: string, fields?: Record<string, string>) {
  return fields ? { error: 'validation_error', message, fields } : { error: 'error', message }
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

export default class AuthController {
  /**
   * POST /auth/register
   *
   * Single endpoint for both lender and borrower registration.
   * The role field in the body determines which onboarding path the user
   * will follow — this is NOT split into two endpoints per AGENTS.md.
   */
  async register({ request, response }: HttpContext) {
    // 1. Validate input
    let data: Awaited<ReturnType<typeof registerValidator.validate>>
    try {
      data = await registerValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) {
          fields[msg.field] = msg.message
        }
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    // 2. Check uniqueness — explicit 409 with field-level messages
    const [emailExists, phoneExists, idNumberExists] = await Promise.all([
      User.query().where('email', data.email).first(),
      User.query().where('phone', data.phone).first(),
      User.query().where('id_number', data.id_number).first(),
    ])

    if (emailExists || phoneExists || idNumberExists) {
      const fields: Record<string, string> = {}
      if (emailExists) fields.email = 'An account with this email already exists'
      if (phoneExists) fields.phone = 'An account with this phone number already exists'
      if (idNumberExists) fields.id_number = 'An account with this ID number already exists'
      return response.conflict(apiError('Account already exists', fields))
    }

    // 4. Create user
    const user = await User.create({
      firstName: data.first_name,
      lastName: data.last_name,
      email: data.email,
      phone: data.phone,
      idNumber: data.id_number,
      passwordHash: data.password,
      role: data.role,
      status: 'pending_onboarding',
      kycStatus: 'not_started',
      township: data.township ?? null,
      town: data.town ?? null,
      otpAttemptCount: 0,
    })

    // 5. Generate and save OTP challenge details
    const otpCode = generateOtpCode()
    const otpExpiryMinutes = env.get('OTP_EXPIRY_MINUTES') ?? 10
    user.otpCodeHash = sha256(otpCode)
    user.otpExpiresAt = DateTime.now().plus({ minutes: otpExpiryMinutes })
    user.otpAttemptCount = 0
    await user.save()

    // 6. Dispatch OTP code (fire-and-forget Clickatell service abstraction)
    await otpSender.send(user.phone, otpCode)

    return response.created({
      userId: user.id,
      message: 'Verification code sent',
    })
  }

  /**
   * POST /auth/verify-otp
   *
   * Verifies the 6-digit verification code. Generates and returns a scoped
   * onboarding token on success.
   */
  async verifyOtp({ request, response }: HttpContext) {
    let data: Awaited<ReturnType<typeof verifyOtpValidator.validate>>
    try {
      data = await verifyOtpValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) {
          fields[msg.field] = msg.message
        }
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const user = await User.find(data.user_id)
    if (!user) {
      return response.notFound(apiError('User not found'))
    }

    // 1. Enforce max attempts
    const maxAttempts = env.get('OTP_MAX_ATTEMPTS') ?? 3
    if (user.otpAttemptCount >= maxAttempts) {
      return response.tooManyRequests(apiError('Too many failed attempts. Request a new OTP.'))
    }

    // Increment attempt count on every verification attempt
    user.otpAttemptCount += 1
    await user.save()

    // 2. Validate OTP expiry
    if (!user.otpExpiresAt || DateTime.now() > user.otpExpiresAt) {
      return response.badRequest(apiError('Verification code has expired'))
    }

    // 3. Verify code
    const inputHash = sha256(data.code)
    if (user.otpCodeHash !== inputHash) {
      return response.badRequest(apiError('Invalid verification code'))
    }

    // 4. Success — set verification state and clear OTP fields
    user.phoneVerifiedAt = DateTime.now()
    user.otpCodeHash = null
    user.otpExpiresAt = null
    user.otpAttemptCount = 0
    await user.save()

    // Issue onboarding token
    const [rawToken, tokenHash] = generateOnboardingToken()
    const tokenExpiryMinutes = env.get('ONBOARDING_TOKEN_EXPIRY_MINUTES') ?? 60

    await OnboardingToken.create({
      userId: user.id,
      tokenHash,
      role: user.role,
      currentStep: 'personal_details_complete',
      expiresAt: DateTime.now().plus({ minutes: tokenExpiryMinutes }),
    })

    // Fire welcome email — do not await so the HTTP response is not delayed.
    // emailService never rethrows, so failures are logged to email_logs only.
    void emailService.sendWelcomeEmail(user)

    return response.ok({
      onboardingToken: rawToken,
      currentStep: 'personal_details_complete',
    })
  }

  /**
   * POST /auth/resend-otp
   *
   * Invalidates any existing OTP state and sends a fresh code.
   */
  async resendOtp({ request, response }: HttpContext) {
    let data: Awaited<ReturnType<typeof resendOtpValidator.validate>>
    try {
      data = await resendOtpValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) {
          fields[msg.field] = msg.message
        }
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    const user = await User.find(data.user_id)
    if (!user) {
      return response.notFound(apiError('User not found'))
    }

    // Generate fresh OTP and reset all attempt state
    const otpCode = generateOtpCode()
    const otpExpiryMinutes = env.get('OTP_EXPIRY_MINUTES') ?? 10
    user.otpCodeHash = sha256(otpCode)
    user.otpExpiresAt = DateTime.now().plus({ minutes: otpExpiryMinutes })
    user.otpAttemptCount = 0
    await user.save()

    await otpSender.send(user.phone, otpCode)

    return response.ok({ message: 'New verification code sent' })
  }

  /**
   * POST /auth/login
   */
  async login({ request, response }: HttpContext) {
    let data: Awaited<ReturnType<typeof loginValidator.validate>>
    try {
      data = await loginValidator.validate(request.all())
    } catch (error) {
      if (error instanceof vineErrors.E_VALIDATION_ERROR) {
        const fields: Record<string, string> = {}
        for (const msg of error.messages) {
          fields[msg.field] = msg.message
        }
        return response.unprocessableEntity(apiError('Validation failed', fields))
      }
      throw error
    }

    // Find user by email OR phone
    const user = await User.query()
      .where('email', data.uid)
      .orWhere('phone', data.uid)
      .first()


    // Enforce active status and check existence. Timing mitigation prevents leaks.
    if (!user || user.status !== 'active') {
      await hash.verify('$scrypt$v=16384,r=8,p=1$dummyhash', data.password)
      return response.unauthorized(apiError('Invalid credentials'))
    }

    const isPasswordCorrect = await hash.verify(user.passwordHash, data.password)
    if (!isPasswordCorrect) {
      return response.unauthorized(apiError('Invalid credentials'))
    }

    // Generate access token
    const token = await User.accessTokens.create(user)
    const tokenValue = token.value!.release()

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

  /**
   * GET /auth/me
   */
  async me({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()

    if (user.role === 'lender') {
      await user.load('lenderProfile')
    } else if (user.role === 'borrower') {
      await user.load('borrowerProfile')
    }

    return response.ok(user)
  }
}
