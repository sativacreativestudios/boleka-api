import { test } from '@japa/runner'
import User from '#models/user'
import hash from '@adonisjs/core/services/hash'
import db from '@adonisjs/lucid/services/db'
import LenderProfile from '#models/lender_profile'
import BorrowerProfile from '#models/borrower_profile'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function cleanup(...emails: string[]) {
  if (emails.length > 0) {
    await User.query().whereIn('email', emails).delete()
  }
}

// ===========================================================================
// Login Tests
// ===========================================================================

test.group('Auth — Login & Me', (group) => {
  const emails: string[] = []

  group.each.teardown(async () => {
    await cleanup(...emails)
    emails.length = 0
  })

  test('succeeds for active lender and borrower, returns full access token', async ({ client, assert }) => {
    // 1. Create active lender
    const lenderEmail = `active_lender_${Date.now()}@example.com`
    const lenderPhone = `+277${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`
    emails.push(lenderEmail)

    const lender = await User.create({
      firstName: 'Lindiwe',
      lastName: 'Sithole',
      email: lenderEmail,
      phone: lenderPhone,
      idNumber: `9001015${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`,
      passwordHash: 'Password@123',
      role: 'lender',
      status: 'active',
      kycStatus: 'verified',
    })

    const lProfile = await LenderProfile.create({
      userId: lender.id,
      operatesAs: 'individual',
      kybStatus: 'not_applicable',
    })

    // 2. Create active borrower
    const borrowerEmail = `active_borrower_${Date.now()}@example.com`
    const borrowerPhone = `+278${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`
    emails.push(borrowerEmail)

    const borrower = await User.create({
      firstName: 'Thabo',
      lastName: 'Mokoena',
      email: borrowerEmail,
      phone: borrowerPhone,
      idNumber: `9501015${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`,
      passwordHash: 'Password@123',
      role: 'borrower',
      status: 'active',
      kycStatus: 'verified',
    })

    const bProfile = await BorrowerProfile.create({
      userId: borrower.id,
      employmentStatus: 'employed',
      monthlyIncomeEst: 20000,
    })

    // 3. Test lender login with email
    const resLenderEmail = await client.post('/api/v1/auth/login').json({
      uid: lenderEmail,
      password: 'Password@123',
    })
    resLenderEmail.assertStatus(200)
    assert.properties(resLenderEmail.body(), ['accessToken', 'user'])
    assert.equal(resLenderEmail.body().user.email, lenderEmail)
    assert.equal(resLenderEmail.body().user.role, 'lender')

    // 4. Test lender login with phone
    const resLenderPhone = await client.post('/api/v1/auth/login').json({
      uid: lenderPhone,
      password: 'Password@123',
    })
    resLenderPhone.assertStatus(200)

    // 5. Test borrower login with email
    const resBorrowerEmail = await client.post('/api/v1/auth/login').json({
      uid: borrowerEmail,
      password: 'Password@123',
    })
    resBorrowerEmail.assertStatus(200)
    assert.equal(resBorrowerEmail.body().user.email, borrowerEmail)
    assert.equal(resBorrowerEmail.body().user.role, 'borrower')

    // 6. Test GET /auth/me for lender
    const resMeLender = await client
      .get('/api/v1/auth/me')
      .header('Authorization', `Bearer ${resLenderEmail.body().accessToken}`)
    resMeLender.assertStatus(200)
    assert.isNotNull(resMeLender.body().lenderProfile)
    assert.equal(resMeLender.body().lenderProfile.id, lProfile.id)
    assert.notProperty(resMeLender.body(), 'passwordHash')

    // 7. Test GET /auth/me for borrower
    const resMeBorrower = await client
      .get('/api/v1/auth/me')
      .header('Authorization', `Bearer ${resBorrowerEmail.body().accessToken}`)
    resMeBorrower.assertStatus(200)
    assert.isNotNull(resMeBorrower.body().borrowerProfile)
    assert.equal(resMeBorrower.body().borrowerProfile.id, bProfile.id)
    assert.notProperty(resMeBorrower.body(), 'passwordHash')
  })

  test('returns identical response body shape and status for wrong password, non-existent user, or pending user', async ({ client, assert }) => {
    // 1. Create a pending user
    const pendingEmail = `pending_${Date.now()}@example.com`
    const pendingPhone = `+277${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`
    emails.push(pendingEmail)

    await User.create({
      firstName: 'Pending',
      lastName: 'User',
      email: pendingEmail,
      phone: pendingPhone,
      idNumber: `9001015${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`,
      passwordHash: 'Password@123',
      role: 'lender',
      status: 'pending_onboarding',
      kycStatus: 'not_started',
    })

    // 2. Create an active user to check wrong password
    const activeEmail = `active_wrong_${Date.now()}@example.com`
    emails.push(activeEmail)
    await User.create({
      firstName: 'Active',
      lastName: 'User',
      email: activeEmail,
      phone: `+277${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`,
      idNumber: `9001015${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`,
      passwordHash: 'Password@123',
      role: 'lender',
      status: 'active',
      kycStatus: 'verified',
    })

    // Request A: Non-existent user
    const resNonExistent = await client.post('/api/v1/auth/login').json({
      uid: 'doesnotexist@example.com',
      password: 'Password@123',
    })

    // Request B: Correct user, wrong password
    const resWrongPassword = await client.post('/api/v1/auth/login').json({
      uid: activeEmail,
      password: 'WrongPassword@123',
    })

    // Request C: Existing user, but pending onboarding
    const resPendingUser = await client.post('/api/v1/auth/login').json({
      uid: pendingEmail,
      password: 'Password@123',
    })

    // Assert shape, status code and bodies are identical to prevent information leakage
    resNonExistent.assertStatus(401)
    resWrongPassword.assertStatus(401)
    resPendingUser.assertStatus(401)

    assert.deepEqual(resNonExistent.body(), {
      error: 'error',
      message: 'Invalid credentials',
    })
    assert.deepEqual(resWrongPassword.body(), resNonExistent.body())
    assert.deepEqual(resPendingUser.body(), resNonExistent.body())
  })
})
