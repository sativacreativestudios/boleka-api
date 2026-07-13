import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import BorrowerProfile from '#models/borrower_profile'
import OnboardingToken from '#models/onboarding_token'

// ---------------------------------------------------------------------------
// Test Fixtures
// ---------------------------------------------------------------------------

const lenderFixture = {
  role: 'lender' as const,
  first_name: 'Lindiwe',
  last_name: 'Sithole',
  email: 'lindiwe.sithole.borrower.test@example.com',
  phone: '+27721230005',
  id_number: '9001015001086',
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

const borrowerFixture = {
  role: 'borrower' as const,
  first_name: 'Thabo',
  last_name: 'Mokoena',
  email: 'thabo.mokoena.borrower.test@example.com',
  phone: '+27831230005',
  id_number: '9501015001089',
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let nextId = 0

function makeUniqueFixture(fixture: typeof borrowerFixture) {
  nextId++
  const timestamp = Date.now()
  const uniqueEmail = `borrower_onb_${nextId}_${timestamp}@example.com`
  const phone = `+278${String(nextId).padStart(8, '0')}`
  const idNumber = `9501015${String(nextId).padStart(6, '0')}`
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

async function registerAndVerify(
  client: any,
  fixture: typeof borrowerFixture
): Promise<{ userId: string; onboardingToken: string; fixture: any }> {
  const unique = makeUniqueFixture(fixture)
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

test.group('Borrower Onboarding — Role Isolation', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('lender token is forbidden (403) from borrower endpoints', async ({ client }) => {
    // Generate unique lender token
    const uniqueLender = {
      ...lenderFixture,
      email: `lender_isol_${Date.now()}@example.com`,
      phone: `+277${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`,
      id_number: `9001015${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`,
    }
    const reg = await client.post('/api/v1/auth/register').json(uniqueLender)
    const { userId } = reg.body()
    emails.push(uniqueLender.email)

    const codeHash = createHash('sha256').update('111111').digest('hex')
    await db.from('users').where('id', userId).update({
      otp_code_hash: codeHash,
      otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
      otp_attempt_count: 0,
    })

    const verify = await client.post('/api/v1/auth/verify-otp').json({ user_id: userId, code: '111111' })
    const { onboardingToken } = verify.body()

    const endpoints = [
      { method: 'post', url: '/api/v1/onboarding/borrower/profile', body: {} },
      { method: 'post', url: '/api/v1/onboarding/borrower/complete', body: null },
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
// POST /onboarding/borrower/profile
// ===========================================================================

test.group('POST /api/v1/onboarding/borrower/profile', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('submits profile successfully with all fields', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, borrowerFixture)
    emails.push(fixture.email)

    const res = await client
      .post('/api/v1/onboarding/borrower/profile')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        employment_status: 'employed',
        monthly_income_est: 15000.5,
      })

    res.assertStatus(201)
    assert.equal(res.body().employmentStatus, 'employed')
    assert.equal(Number(res.body().monthlyIncomeEst), 15000.5)

    const profile = await BorrowerProfile.findBy('userId', userId)
    assert.isNotNull(profile)
    assert.equal(profile!.employmentStatus, 'employed')
    assert.equal(Number(profile!.monthlyIncomeEst), 15000.5)

    const token = await OnboardingToken.query().where('user_id', userId).first()
    assert.equal(token!.currentStep, 'profile_submitted')
  })

  test('submits profile successfully without optional fields (nullable)', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, borrowerFixture)
    emails.push(fixture.email)

    const res = await client
      .post('/api/v1/onboarding/borrower/profile')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    res.assertStatus(201)
    assert.isNull(res.body().employmentStatus)
    assert.isNull(res.body().monthlyIncomeEst)

    const profile = await BorrowerProfile.findBy('userId', userId)
    assert.isNotNull(profile)
    assert.isNull(profile!.employmentStatus)
    assert.isNull(profile!.monthlyIncomeEst)
  })
})

// ===========================================================================
// POST /onboarding/borrower/complete
// ===========================================================================

test.group('POST /api/v1/onboarding/borrower/complete', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('blocks completion if KYC is not verified', async ({ client }) => {
    const { onboardingToken, fixture } = await registerAndVerify(client, borrowerFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/borrower/profile')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ employment_status: 'employed', monthly_income_est: 10000 })

    const res = await client
      .post('/api/v1/onboarding/borrower/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)

    res.assertStatus(400)
    res.assertBodyContains({
      error: 'error',
      message: 'KYC verification must be verified. Current status: not_started',
    })
  })

  test('succeeds, deletes onboarding token, updates status to active, and returns full access token', async ({ client, assert }) => {
    const { userId, onboardingToken, fixture } = await registerAndVerify(client, borrowerFixture)
    emails.push(fixture.email)

    await client
      .post('/api/v1/onboarding/borrower/profile')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ employment_status: 'employed', monthly_income_est: 10000 })

    // Force KYC verified directly in DB to bypass KYC check
    await db.from('users').where('id', userId).update({ kyc_status: 'verified' })

    const res = await client
      .post('/api/v1/onboarding/borrower/complete')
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
