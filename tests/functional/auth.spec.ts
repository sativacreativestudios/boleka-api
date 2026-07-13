import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import OnboardingToken from '#models/onboarding_token'

// ---------------------------------------------------------------------------
// Shared test fixtures
// ---------------------------------------------------------------------------

const validLender = {
  role: 'lender',
  first_name: 'Thabo',
  last_name: 'Mokoena',
  email: 'thabo.mokoena@example.com',
  phone: '+27721234567',
  id_number: '9001015800085',
  password: 'Secure@123',
  confirm_password: 'Secure@123',
  township: 'Soweto',
  town: 'Johannesburg',
}

const validBorrower = {
  role: 'borrower',
  first_name: 'Nomsa',
  last_name: 'Dlamini',
  email: 'nomsa.dlamini@example.com',
  phone: '+27831234567',
  id_number: '9501015800086',
  password: 'Secure@456',
  confirm_password: 'Secure@456',
}

// ---------------------------------------------------------------------------
// Helper: retrieve the OTP code for a user directly from the DB hash
// ---------------------------------------------------------------------------
// In tests we need the raw OTP without relying on console output.
// We bypass the normal flow by reading the raw hash and generating a fresh
// code that matches — instead, we just write a known code directly.
async function setKnownOtp(userId: string, code: string): Promise<void> {
  const { createHash } = await import('node:crypto')
  const { DateTime } = await import('luxon')
  const codeHash = createHash('sha256').update(code).digest('hex')
  await db.from('users').where('id', userId).update({
    otp_code_hash: codeHash,
    otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
    otp_attempt_count: 0,
  })
}

// ---------------------------------------------------------------------------
// Cleanup helper: delete test users by email
// ---------------------------------------------------------------------------
async function cleanup(...emails: string[]) {
  await User.query().whereIn('email', emails).delete()
}

// ===========================================================================
// POST /auth/register
// ===========================================================================

test.group('POST /api/v1/auth/register', (group) => {
  group.each.teardown(async () => {
    await cleanup(validLender.email, validBorrower.email)
  })

  test('registers a lender successfully', async ({ client, assert }) => {
    const res = await client.post('/api/v1/auth/register').json(validLender)
    res.assertStatus(201)
    assert.properties(res.body(), ['userId', 'message'])
    assert.equal(res.body().message, 'Verification code sent')
  })

  test('registers a borrower successfully', async ({ client, assert }) => {
    const res = await client.post('/api/v1/auth/register').json(validBorrower)
    res.assertStatus(201)
    assert.properties(res.body(), ['userId', 'message'])
  })

  test('returns 409 on duplicate email', async ({ client, assert }) => {
    await client.post('/api/v1/auth/register').json(validLender)
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, phone: '+27611111111', id_number: '8801015800081' })
    res.assertStatus(409)
    assert.property(res.body().fields, 'email')
  })

  test('returns 409 on duplicate phone', async ({ client, assert }) => {
    await client.post('/api/v1/auth/register').json(validLender)
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, email: 'other@example.com', id_number: '8801015800081' })
    res.assertStatus(409)
    assert.property(res.body().fields, 'phone')
  })

  test('returns 422 on invalid phone format', async ({ client }) => {
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, phone: '0721234567' })
    res.assertStatus(422)
  })

  test('returns 422 on password mismatch', async ({ client }) => {
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, confirm_password: 'Wrong@999' })
    res.assertStatus(422)
  })

  test('returns 422 on weak password (no uppercase)', async ({ client }) => {
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, password: 'secure@123', confirm_password: 'secure@123' })
    res.assertStatus(422)
  })

  test('returns 422 on invalid id_number (not 13 digits)', async ({ client }) => {
    const res = await client
      .post('/api/v1/auth/register')
      .json({ ...validLender, id_number: '12345' })
    res.assertStatus(422)
  })
})

// ===========================================================================
// POST /auth/verify-otp
// ===========================================================================

test.group('POST /api/v1/auth/verify-otp', (group) => {
  group.each.teardown(async () => {
    await cleanup(validLender.email, validBorrower.email)
  })

  test('returns onboarding token on correct OTP for lender', async ({ client, assert }) => {
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()
    await setKnownOtp(userId, '123456')

    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '123456' })
    res.assertStatus(200)
    assert.properties(res.body(), ['onboardingToken', 'currentStep'])
    assert.equal(res.body().currentStep, 'personal_details_complete')
    assert.isString(res.body().onboardingToken)
  })

  test('returns onboarding token on correct OTP for borrower', async ({ client, assert }) => {
    const reg = await client.post('/api/v1/auth/register').json(validBorrower)
    const { userId } = reg.body()
    await setKnownOtp(userId, '654321')

    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '654321' })
    res.assertStatus(200)
    assert.properties(res.body(), ['onboardingToken', 'currentStep'])
  })

  test('returns 400 on wrong OTP code', async ({ client }) => {
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()
    await setKnownOtp(userId, '111111')

    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '999999' })
    res.assertStatus(400)
  })

  test('returns 429 after exceeding max OTP attempts', async ({ client }) => {
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()
    await setKnownOtp(userId, '111111')

    // Exhaust all attempts with wrong codes
    for (let i = 0; i < 5; i++) {
      await client
        .post('/api/v1/auth/verify-otp')
        .json({ user_id: userId, code: '000000' })
    }

    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '111111' })
    res.assertStatus(429)
  })

  test('returns 400 on expired OTP', async ({ client }) => {
    const { DateTime } = await import('luxon')
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()

    // Manually expire the OTP
    const { createHash } = await import('node:crypto')
    await db.from('users').where('id', userId).update({
      otp_code_hash: createHash('sha256').update('123456').digest('hex'),
      otp_expires_at: DateTime.now().minus({ minutes: 1 }).toISO(),
      otp_attempt_count: 0,
    })

    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '123456' })
    res.assertStatus(400)
  })

  test('onboarding token is saved in DB after successful verification', async ({
    client,
    assert,
  }) => {
    const reg = await client.post('/api/v1/auth/register').json(validBorrower)
    const { userId } = reg.body()
    await setKnownOtp(userId, '777777')

    await client.post('/api/v1/auth/verify-otp').json({ user_id: userId, code: '777777' })

    const tokenRecord = await OnboardingToken.query().where('user_id', userId).first()
    assert.isNotNull(tokenRecord)
    assert.equal(tokenRecord!.currentStep, 'personal_details_complete')
    assert.equal(tokenRecord!.role, 'borrower')
  })
})

// ===========================================================================
// POST /auth/resend-otp
// ===========================================================================

test.group('POST /api/v1/auth/resend-otp', (group) => {
  group.each.teardown(async () => {
    await cleanup(validLender.email)
  })

  test('resend OTP resets attempt count and sends a new code', async ({ client, assert }) => {
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()
    await setKnownOtp(userId, '111111')

    // Burn some attempts
    for (let i = 0; i < 3; i++) {
      await client.post('/api/v1/auth/verify-otp').json({ user_id: userId, code: '000000' })
    }

    // Resend — should reset attempt count
    const resend = await client
      .post('/api/v1/auth/resend-otp')
      .json({ user_id: userId })
    resend.assertStatus(200)
    assert.equal(resend.body().message, 'New verification code sent')

    // Attempt count should be 0 again in the DB
    const user = await User.findOrFail(userId)
    assert.equal(user.otpAttemptCount, 0)
  })

  test('resend OTP replaces the old OTP hash', async ({ client, assert }) => {
    const reg = await client.post('/api/v1/auth/register').json(validLender)
    const { userId } = reg.body()
    await setKnownOtp(userId, '111111')

    await client.post('/api/v1/auth/resend-otp').json({ user_id: userId })

    // Old code '111111' should no longer work
    const res = await client
      .post('/api/v1/auth/verify-otp')
      .json({ user_id: userId, code: '111111' })
    res.assertStatus(400)

    // New OTP hash exists in DB
    const user = await User.findOrFail(userId)
    assert.isNotNull(user.otpCodeHash)
  })
})

// ===========================================================================
// NOTE: onboarding_auth_middleware smoke tests live in
// tests/functional/onboarding_kyc.spec.ts (Phase 3) where the protected
// routes they need (/api/v1/onboarding/status, /api/v1/onboarding/kyc)
// are first defined.
// ===========================================================================
