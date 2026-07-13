import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import LenderProfile from '#models/lender_profile'
import KybRecord from '#models/kyb_record'
import OnboardingToken from '#models/onboarding_token'

// ---------------------------------------------------------------------------
// Test Fixtures
// ---------------------------------------------------------------------------

const lenderFixture = {
  role: 'lender' as const,
  first_name: 'Lindiwe',
  last_name: 'Sithole',
  email: 'lindiwe.sithole.onboarding@example.com',
  phone: '+27721230005',
  id_number: '9001015001086',
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

const borrowerFixture = {
  role: 'borrower' as const,
  first_name: 'Thabo',
  last_name: 'Mokoena',
  email: 'thabo.mokoena.onboarding@example.com',
  phone: '+27831230005',
  id_number: '9501015001089',
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let nextId = 0

function makeUniqueFixture(fixture: typeof lenderFixture, forceEndDigit?: string) {
  nextId++
  const timestamp = Date.now()
  const uniqueEmail = `${fixture.role}_${nextId}_${timestamp}@example.com`
  const phone = `+277${String(nextId).padStart(8, '0')}`
  let idNumber = `9001015${String(nextId).padStart(6, '0')}`
  if (forceEndDigit !== undefined) {
    idNumber = `9001015${String(nextId).padStart(5, '0')}${forceEndDigit}`
  }
  return {
    ...fixture,
    email: uniqueEmail,
    phone,
    id_number: idNumber,
  }
}

async function cleanup(...emails: string[]) {
  if (emails.length > 0) {
    await User.query().whereIn('email', emails).delete()
  }
}

/**
 * Register a user, verify OTP, and return their onboarding token.
 */
async function registerAndVerify(
  client: any,
  fixture: typeof lenderFixture,
  forceEndDigit?: string
): Promise<{ userId: string; onboardingToken: string; fixture: any }> {
  const unique = makeUniqueFixture(fixture, forceEndDigit)
  const reg = await client.post('/api/v1/auth/register').json(unique)
  const { userId } = reg.body()

  if (!userId) {
    throw new Error(`Registration failed: ${JSON.stringify(reg.body())}`)
  }

  const codeHash = createHash('sha256').update('111111').digest('hex')
  await db.from('users').where('id', userId).update({
    otp_code_hash: codeHash,
    otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
    otp_attempt_count: 0,
  })

  const verify = await client.post('/api/v1/auth/verify-otp').json({ user_id: userId, code: '111111' })
  const { onboardingToken } = verify.body()

  return { userId, onboardingToken, fixture: unique }
}

// ===========================================================================
// Role Isolation
// ===========================================================================

test.group('Lender Onboarding — Role Isolation', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('borrower token is forbidden (403) from lender endpoints', async ({ client }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, borrowerFixture)
    emails.push(fixture.email)

    const endpoints = [
      { method: 'post', url: '/api/v1/onboarding/lender/business-info', body: {} },
      { method: 'get', url: '/api/v1/onboarding/lender/kyb/status', body: null },
      { method: 'post', url: '/api/v1/onboarding/lender/preferences', body: {} },
      { method: 'post', url: '/api/v1/onboarding/lender/complete', body: null },
    ]

    for (const ep of endpoints) {
      let res
      if (ep.method === 'post') {
        const req = client
          .post(ep.url)
          .header('Authorization', `Bearer ${onboardingToken}`)
        if (ep.body !== null) {
          req.json(ep.body)
        }
        res = await req
      } else {
        res = await client
          .get(ep.url)
          .header('Authorization', `Bearer ${onboardingToken}`)
      }
      res.assertStatus(403)
      res.assertBodyContains({ error: 'forbidden' })
    }
  })
})

// ===========================================================================
// POST /onboarding/lender/business-info
// ===========================================================================

test.group('POST /api/v1/onboarding/lender/business-info', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('individual path sets kyb_status to not_applicable and creates no kyb records', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    const res = await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'individual',
      })

    res.assertStatus(201)
    assert.equal(res.body().operatesAs, 'individual')
    assert.equal(res.body().kybStatus, 'not_applicable')

    // Confirm DB profile
    const profile = await LenderProfile.findBy('userId', userId)
    assert.isNotNull(profile)
    assert.equal(profile!.kybStatus, 'not_applicable')

    // Confirm step advance
    const token = await OnboardingToken.query().where('user_id', userId).first()
    assert.equal(token!.currentStep, 'business_info_submitted')

    // Confirm no KybRecord exists
    const kybCount = await KybRecord.query().where('lender_profile_id', profile!.id).count('* as total')
    assert.equal(Number(kybCount[0].$extras.total), 0)
  })

  test('business path creates pending kyb record and lender profile', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    const res = await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
        business_name: 'Sithole Enterprises',
        ncr_number: 'NCRCP12345',
      })

    res.assertStatus(201)
    assert.equal(res.body().operatesAs, 'business')
    assert.equal(res.body().kybStatus, 'pending')

    const profile = await LenderProfile.findBy('userId', userId)
    assert.isNotNull(profile)
    assert.equal(profile!.businessName, 'Sithole Enterprises')
    assert.equal(profile!.ncrNumber, 'NCRCP12345')

    // Confirm KybRecord created
    const kyb = await KybRecord.query().where('lender_profile_id', profile!.id).first()
    assert.isNotNull(kyb)
    assert.equal(kyb!.ncrNumber, 'NCRCP12345')
    assert.equal(kyb!.status, 'pending')
  })

  test('validates required business name and ncr number for business path', async ({ client, fixture }) => {
    const { onboardingToken, fixture: uFixture } = await registerAndVerify(client, lenderFixture)
    emails.push(uFixture.email)

    const res = await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
      })

    res.assertStatus(422)
    res.assertBodyContains({
      error: 'validation_error',
      fields: {
        business_name: 'The business_name field must be defined',
        ncr_number: 'The ncr_number field must be defined',
      },
    })
  })
})

// ===========================================================================
// GET /onboarding/lender/kyb/status
// ===========================================================================

test.group('GET /api/v1/onboarding/lender/kyb/status', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('returns not_applicable immediately for individual path', async ({ client, assert }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })

    const res = await client
      .get('/api/v1/onboarding/lender/kyb/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(200)
    assert.equal(res.body().status, 'not_applicable')
  })

  test('returns pending immediately after business info submit', async ({ client, assert }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
        business_name: 'Sithole Enterprises',
        ncr_number: 'NCRCP12345',
      })

    const res = await client
      .get('/api/v1/onboarding/lender/kyb/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(200)
    assert.equal(res.body().status, 'pending')
  })

  test('transitions to verified after mock delay for valid NCR number', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
        business_name: 'Sithole Enterprises',
        ncr_number: 'NCRCP12345',
      })

    const profile = await LenderProfile.findByOrFail('userId', userId)
    const kyb = await KybRecord.query().where('lender_profile_id', profile.id).firstOrFail()

    // Backdate kyb record to bypass mock delay
    await db.from('kyb_records').where('id', kyb.id).update({
      created_at: DateTime.now().minus({ seconds: 10 }).toISO(),
    })

    const res = await client
      .get('/api/v1/onboarding/lender/kyb/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(200)
    assert.equal(res.body().status, 'verified')

    // Profile status synced
    await profile.refresh()
    assert.equal(profile.kybStatus, 'verified')
  })

  test('transitions to rejected after mock delay if NCR number ends in 0', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture, '0')
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
        business_name: 'Sithole Enterprises',
        ncr_number: fixture.id_number, // ends in '0'
      })

    const profile = await LenderProfile.findByOrFail('userId', userId)
    const kyb = await KybRecord.query().where('lender_profile_id', profile.id).firstOrFail()

    // Backdate kyb record
    await db.from('kyb_records').where('id', kyb.id).update({
      created_at: DateTime.now().minus({ seconds: 10 }).toISO(),
    })

    const res = await client
      .get('/api/v1/onboarding/lender/kyb/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(200)
    assert.equal(res.body().status, 'rejected')
    assert.include(res.body().reason, 'NCR number could not be matched')

    // Profile status synced
    await profile.refresh()
    assert.equal(profile.kybStatus, 'rejected')
  })
})

// ===========================================================================
// POST /onboarding/lender/preferences
// ===========================================================================

test.group('POST /api/v1/onboarding/lender/preferences', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('validates interest rates and updates lender profile preferences', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })

    const res = await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 5.5,
        max_interest_rate: 15.0,
        bio: 'Experienced community lender',
        township: 'Soweto',
        town: 'Johannesburg',
      })

    res.assertStatus(200)
    assert.equal(Number(res.body().minInterestRate), 5.5)
    assert.equal(Number(res.body().maxInterestRate), 15.0)
    assert.equal(res.body().bio, 'Experienced community lender')

    // Verify User model updated with township/town
    const user = await User.findOrFail(userId)
    assert.equal(user.township, 'Soweto')
    assert.equal(user.town, 'Johannesburg')

    // Verify token step updated
    const token = await OnboardingToken.query().where('user_id', userId).first()
    assert.equal(token!.currentStep, 'preferences_submitted')
  })

  test('blocks preferences if min_interest_rate is greater than max_interest_rate', async ({ client }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })

    const res = await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 15.5,
        max_interest_rate: 10.0,
        bio: 'Experienced community lender',
      })

    res.assertStatus(422)
    res.assertBodyContains({
      error: 'validation_error',
      fields: {
        min_interest_rate: 'min_interest_rate must be less than or equal to max_interest_rate',
      },
    })
  })
})

// ===========================================================================
// POST /onboarding/lender/complete
// ===========================================================================

test.group('POST /api/v1/onboarding/lender/complete', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('blocks completion if KYC is not verified', async ({ client }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })

    await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 5.0,
        max_interest_rate: 15.0,
      })

    const res = await client
      .post('/api/v1/onboarding/lender/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(400)
    res.assertBodyContains({
      error: 'error',
      message: 'KYC verification must be verified. Current status: not_started',
    })
  })

  test('blocks completion if KYB is pending (for business path)', async ({ client }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        operates_as: 'business',
        business_name: 'Sithole Enterprises',
        ncr_number: 'NCRCP12345',
      })

    await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 5.0,
        max_interest_rate: 15.0,
      })

    // Force KYC to be verified directly in DB to isolate KYB gate
    await db.from('users').where('id', userId).update({ kyc_status: 'verified' })

    const res = await client
      .post('/api/v1/onboarding/lender/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(400)
    res.assertBodyContains({
      error: 'error',
      message: 'KYB verification must be verified or not_applicable. Current status: pending',
    })
  })

  test('succeeds, deletes onboarding token, updates status to active, and returns full access token', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, lenderFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })

    await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 5.0,
        max_interest_rate: 15.0,
      })

    // Force KYC to be verified directly in DB
    await db.from('users').where('id', userId).update({ kyc_status: 'verified' })

    const res = await client
      .post('/api/v1/onboarding/lender/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(200)
    assert.properties(res.body(), ['accessToken', 'user'])
    assert.equal(res.body().user.status, 'active')

    // Confirm user is active in DB
    const user = await User.findOrFail(userId)
    assert.equal(user.status, 'active')

    // Confirm onboarding token is deleted
    const token = await OnboardingToken.query().where('user_id', userId).first()
    assert.isNull(token)
  })
})
