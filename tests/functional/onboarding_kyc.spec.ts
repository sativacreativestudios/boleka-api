import { test } from '@japa/runner'
import { createHash, randomBytes } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import OnboardingToken from '#models/onboarding_token'
import KycRecord from '#models/kyc_record'

// ---------------------------------------------------------------------------
// Test Fixtures
// ---------------------------------------------------------------------------

const lenderFixture = {
  role: 'lender' as const,
  first_name: 'Sipho',
  last_name: 'Khumalo',
  email: 'sipho.khumalo.kyc@example.com',
  // Non-zero ending → will verify after mock delay
  phone: '+27721230001',
  id_number: '9001015001081', // does NOT end in '0'
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

const lenderRejectedFixture = {
  role: 'lender' as const,
  first_name: 'Zandile',
  last_name: 'Mthembu',
  email: 'zandile.kyc@example.com',
  phone: '+27721230002',
  id_number: '9001015000080', // ends in '0' → will be rejected by mock
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

const borrowerFixture = {
  role: 'borrower' as const,
  first_name: 'Lerato',
  last_name: 'Dlamini',
  email: 'lerato.kyc@example.com',
  phone: '+27831230001',
  id_number: '9501015001085', // does NOT end in '0'
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function cleanup(...emails: string[]) {
  await User.query().whereIn('email', emails).delete()
}

/**
 * Register a user, set a known OTP, verify it, and return the raw onboarding
 * token so tests can use it as a Bearer token.
 */
async function registerAndVerify(
  client: any,
  fixture: typeof lenderFixture
): Promise<{ userId: string; onboardingToken: string }> {
  const reg = await client.post('/api/v1/auth/register').json(fixture)
  const { userId } = reg.body()

  // Inject a known OTP directly into DB
  const codeHash = createHash('sha256').update('111111').digest('hex')
  await db.from('users').where('id', userId).update({
    otp_code_hash: codeHash,
    otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
    otp_attempt_count: 0,
  })

  const verify = await client.post('/api/v1/auth/verify-otp').json({ user_id: userId, code: '111111' })
  const { onboardingToken } = verify.body()

  return { userId, onboardingToken }
}

/**
 * Create an expired onboarding token in the DB for testing middleware rejection.
 */
async function createExpiredToken(userId: string, role: 'lender' | 'borrower') {
  const raw = randomBytes(32).toString('hex')
  const tokenHash = createHash('sha256').update(raw).digest('hex')
  await OnboardingToken.create({
    userId,
    tokenHash,
    role,
    currentStep: 'personal_details_complete',
    expiresAt: DateTime.now().minus({ minutes: 5 }),
  })
  return raw
}

// ===========================================================================
// Onboarding Auth Middleware
// ===========================================================================

test.group('Onboarding auth middleware', (group) => {
  group.each.teardown(async () => {
    await cleanup(lenderFixture.email)
  })

  test('rejects request with no Authorization header', async ({ client }) => {
    const res = await client.get('/api/v1/onboarding/status')
    res.assertStatus(401)
  })

  test('rejects request with invalid token', async ({ client }) => {
    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', 'Bearer totally-invalid')
    res.assertStatus(401)
  })

  test('rejects expired token and deletes it', async ({ client, assert }) => {
    const { userId } = await registerAndVerify(client, lenderFixture)
    const expiredRaw = await createExpiredToken(userId, 'lender')

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${expiredRaw}`)
    res.assertStatus(401)

    // Expired token must have been cleaned up
    const remaining = await OnboardingToken.query()
      .where('token_hash', createHash('sha256').update(expiredRaw).digest('hex'))
      .first()
    assert.isNull(remaining)
  })

  test('accepts a valid token and returns onboarding status', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    assert.properties(res.body(), ['role', 'currentStep', 'kycStatus', 'phoneVerified', 'nextEndpoint'])
  })
})

// ===========================================================================
// POST /onboarding/kyc — Submit KYC
// ===========================================================================

test.group('POST /api/v1/onboarding/kyc', (group) => {
  group.each.teardown(async () => {
    await cleanup(lenderFixture.email, borrowerFixture.email)
  })

  test('submits KYC and returns 202 with pending status (lender)', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)

    const res = await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})
    res.assertStatus(202)
    assert.properties(res.body(), ['kycRecordId', 'status'])
    assert.equal(res.body().status, 'pending')
  })

  test('submits KYC and returns 202 with pending status (borrower)', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, borrowerFixture)

    const res = await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})
    res.assertStatus(202)
    assert.equal(res.body().status, 'pending')
  })

  test('creates a kyc_records row in DB with correct data', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)

    await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    const record = await KycRecord.query().where('user_id', userId).first()
    assert.isNotNull(record)
    assert.equal(record!.provider, 'mock')
    assert.equal(record!.status, 'pending')
    assert.isString(record!.providerRef)
  })

  test('updates onboarding_token current_step to kyc_submitted', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)

    await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    const token = await OnboardingToken.query().where('user_id', userId).first()
    assert.equal(token!.currentStep, 'kyc_submitted')
  })

  test('blocks re-submission when KYC is already pending', async ({ client }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)

    await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    const res = await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})
    res.assertStatus(400)
  })
})

// ===========================================================================
// GET /onboarding/kyc/status — Poll KYC status
// ===========================================================================

test.group('GET /api/v1/onboarding/kyc/status', (group) => {
  group.each.teardown(async () => {
    await cleanup(lenderFixture.email, lenderRejectedFixture.email)
  })

  test('returns pending immediately after submission', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    const res = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    assert.equal(res.body().status, 'pending')
  })

  test('returns verified after 5-second mock delay (id_number not ending in 0)', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    // Backdate the providerRef timestamp so the mock considers 5s elapsed
    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    // Replace the _tTIMESTAMP suffix with a timestamp 10 seconds in the past
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })

    const res = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    assert.equal(res.body().status, 'verified')

    // User-level KYC status also updated
    const user = await User.findOrFail(userId)
    assert.equal(user.kycStatus, 'verified')
  })

  test('returns rejected for id_number ending in 0', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderRejectedFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    // Backdate the providerRef
    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })

    const res = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    assert.equal(res.body().status, 'rejected')
    assert.isString(res.body().reason)
  })

  test('returns 404 if KYC not yet submitted', async ({ client }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)
    const res = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(404)
  })

  test('polling after settled status does not re-transition (idempotent)', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    // Backdate
    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })

    // First poll → transitions to verified
    await client.get('/api/v1/onboarding/kyc/status').header('Authorization', `Bearer ${onboardingToken}`)

    // Second poll → still verified, no additional records created
    const res = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    assert.equal(res.body().status, 'verified')

    // Only one kyc_records row
    const count = await KycRecord.query().where('user_id', userId).count('* as total')
    assert.equal(Number(count[0].$extras.total), 1)
  })
})

// ===========================================================================
// POST /onboarding/kyc/resubmit
// ===========================================================================

test.group('POST /api/v1/onboarding/kyc/resubmit', (group) => {
  group.each.teardown(async () => {
    await cleanup(lenderFixture.email, lenderRejectedFixture.email)
  })

  test('resubmit fails if KYC is not rejected', async ({ client }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)

    // Submit KYC (now pending) then immediately try to resubmit
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    const res = await client
      .post('/api/v1/onboarding/kyc/resubmit')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})
    res.assertStatus(400)
  })

  test('resubmit succeeds after rejection', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderRejectedFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    // Trigger rejection by backdating
    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })
    await client.get('/api/v1/onboarding/kyc/status').header('Authorization', `Bearer ${onboardingToken}`)

    // Now resubmit
    const res = await client
      .post('/api/v1/onboarding/kyc/resubmit')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})
    res.assertStatus(202)
    assert.equal(res.body().status, 'pending')

    // Verify user KYC status reset to pending
    const user = await User.findOrFail(userId)
    assert.equal(user.kycStatus, 'pending')

    // Two kyc_records rows (original + resubmission)
    const count = await KycRecord.query().where('user_id', userId).count('* as total')
    assert.equal(Number(count[0].$extras.total), 2)
  })
})

// ===========================================================================
// GET /onboarding/status — Resume hint
// ===========================================================================

test.group('GET /api/v1/onboarding/status', (group) => {
  group.each.teardown(async () => {
    await cleanup(lenderFixture.email, borrowerFixture.email)
  })

  test('returns correct state before KYC for a lender', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    res.assertStatus(200)
    const body = res.body()
    assert.equal(body.role, 'lender')
    assert.equal(body.kycStatus, 'not_started')
    assert.isTrue(body.phoneVerified)
    assert.equal(body.nextEndpoint, '/api/v1/onboarding/kyc')
  })

  test('returns correct state after KYC submitted (pending)', async ({ client, assert }) => {
    const { onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    const body = res.body()
    assert.equal(body.kycStatus, 'pending')
    assert.equal(body.nextEndpoint, '/api/v1/onboarding/kyc/status')
  })

  test('returns lender business-info endpoint after KYC verified', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    // Force verified status directly in DB
    await db.from('users').where('id', userId).update({ kyc_status: 'verified' })
    await db.from('kyc_records').where('user_id', userId).update({ status: 'verified' })

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    const body = res.body()
    assert.equal(body.kycStatus, 'verified')
    assert.equal(body.nextEndpoint, '/api/v1/onboarding/lender/business-info')
  })

  test('returns borrower profile endpoint after KYC verified', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, borrowerFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    await db.from('users').where('id', userId).update({ kyc_status: 'verified' })

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    const body = res.body()
    assert.equal(body.role, 'borrower')
    assert.equal(body.nextEndpoint, '/api/v1/onboarding/borrower/profile')
  })

  test('returns resubmit endpoint when KYC rejected', async ({ client, assert }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, lenderFixture)
    await client.post('/api/v1/onboarding/kyc').header('Authorization', `Bearer ${onboardingToken}`).json({})

    await db.from('users').where('id', userId).update({ kyc_status: 'rejected' })

    const res = await client
      .get('/api/v1/onboarding/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    assert.equal(res.body().nextEndpoint, '/api/v1/onboarding/kyc/resubmit')
  })
})
