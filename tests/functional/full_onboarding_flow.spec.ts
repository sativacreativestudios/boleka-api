import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import KycRecord from '#models/kyc_record'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

let nextId = 0

function makeUniqueUser(role: 'lender' | 'borrower') {
  nextId++
  const timestamp = Date.now()
  const email = `e2e_${role}_${nextId}_${timestamp}@example.com`
  const phone = role === 'lender'
    ? `+277${String(nextId).padStart(8, '0')}`
    : `+278${String(nextId).padStart(8, '0')}`
  const idNumber = role === 'lender'
    ? `9001015${String(nextId).padStart(6, '0')}`
    : `9501015${String(nextId).padStart(6, '0')}`
  return {
    role,
    first_name: `E2e${role}`,
    last_name: 'Test',
    email,
    phone,
    id_number: idNumber,
    password: 'Secure@789',
    confirm_password: 'Secure@789',
  }
}

async function cleanup(...emails: string[]) {
  if (emails.length > 0) {
    await User.query().whereIn('email', emails).delete()
  }
}

// ===========================================================================
// E2E Tests
// ===========================================================================

test.group('Full Onboarding Flow E2E', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('Lender full onboarding flow integration', async ({ client, assert }) => {
    const payload = makeUniqueUser('lender')
    emails.push(payload.email)

    // 1. Register
    const regRes = await client.post('/api/v1/auth/register').json(payload)
    regRes.assertStatus(201)
    const { userId } = regRes.body()

    // 2. Set OTP in DB
    const codeHash = createHash('sha256').update('111111').digest('hex')
    await db.from('users').where('id', userId).update({
      otp_code_hash: codeHash,
      otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
      otp_attempt_count: 0,
    })

    // 3. Verify OTP
    const verifyRes = await client.post('/api/v1/auth/verify-otp').json({
      user_id: userId,
      code: '111111',
    })
    verifyRes.assertStatus(200)
    const { onboardingToken } = verifyRes.body()

    // 4. Submit KYC
    const kycRes = await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ id_number: payload.id_number })
    kycRes.assertStatus(202)

    // 5. Backdate KYC in DB to settle mock
    const kycRecord = await KycRecord.findByOrFail('userId', userId)
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = kycRecord.providerRef.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', kycRecord.id).update({
      provider_ref: updatedRef,
      created_at: DateTime.now().minus({ seconds: 10 }).toISO(),
    })

    // 6. Poll KYC status to complete it
    const kycStatusRes = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    kycStatusRes.assertStatus(200)
    assert.equal(kycStatusRes.body().status, 'verified')

    // 7. Submit Lender Business Info (operates_as: 'individual')
    const bizRes = await client
      .post('/api/v1/onboarding/lender/business-info')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ operates_as: 'individual' })
    bizRes.assertStatus(201)

    // 8. Submit Lender Preferences
    const prefRes = await client
      .post('/api/v1/onboarding/lender/preferences')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        min_interest_rate: 5.0,
        max_interest_rate: 15.0,
        bio: 'Top rate lender',
        township: 'Soweto',
        town: 'Johannesburg',
      })
    prefRes.assertStatus(200)

    // 9. Complete onboarding
    const completeRes = await client
      .post('/api/v1/onboarding/lender/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)
    completeRes.assertStatus(200)
    const { accessToken } = completeRes.body()
    assert.properties(completeRes.body(), ['accessToken', 'user'])

    // 10. GET /auth/me profile fetch
    const meRes = await client
      .get('/api/v1/auth/me')
      .header('Authorization', `Bearer ${accessToken}`)
    meRes.assertStatus(200)
    assert.equal(meRes.body().role, 'lender')
    assert.equal(meRes.body().status, 'active')
    assert.isNotNull(meRes.body().lenderProfile)
  })

  test('Borrower full onboarding flow integration', async ({ client, assert }) => {
    const payload = makeUniqueUser('borrower')
    emails.push(payload.email)

    // 1. Register
    const regRes = await client.post('/api/v1/auth/register').json(payload)
    regRes.assertStatus(201)
    const { userId } = regRes.body()

    // 2. Set OTP in DB
    const codeHash = createHash('sha256').update('111111').digest('hex')
    await db.from('users').where('id', userId).update({
      otp_code_hash: codeHash,
      otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
      otp_attempt_count: 0,
    })

    // 3. Verify OTP
    const verifyRes = await client.post('/api/v1/auth/verify-otp').json({
      user_id: userId,
      code: '111111',
    })
    verifyRes.assertStatus(200)
    const { onboardingToken } = verifyRes.body()

    // 4. Submit KYC
    const kycRes = await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({ id_number: payload.id_number })
    kycRes.assertStatus(202)

    // 5. Backdate KYC in DB to settle mock
    const kycRecord = await KycRecord.findByOrFail('userId', userId)
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = kycRecord.providerRef.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', kycRecord.id).update({
      provider_ref: updatedRef,
      created_at: DateTime.now().minus({ seconds: 10 }).toISO(),
    })

    // 6. Poll KYC status to complete it
    const kycStatusRes = await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)
    kycStatusRes.assertStatus(200)
    assert.equal(kycStatusRes.body().status, 'verified')

    // 7. Submit Borrower Profile
    const profileRes = await client
      .post('/api/v1/onboarding/borrower/profile')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({
        employment_status: 'employed',
        monthly_income_est: 25000,
      })
    profileRes.assertStatus(201)

    // 8. Complete onboarding
    const completeRes = await client
      .post('/api/v1/onboarding/borrower/complete')
      .header('Authorization', `Bearer ${onboardingToken}`)
    completeRes.assertStatus(200)
    const { accessToken } = completeRes.body()
    assert.properties(completeRes.body(), ['accessToken', 'user'])

    // 9. GET /auth/me profile fetch
    const meRes = await client
      .get('/api/v1/auth/me')
      .header('Authorization', `Bearer ${accessToken}`)
    meRes.assertStatus(200)
    assert.equal(meRes.body().role, 'borrower')
    assert.equal(meRes.body().status, 'active')
    assert.isNotNull(meRes.body().borrowerProfile)
  })
})
