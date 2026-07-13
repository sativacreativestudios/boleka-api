import { test } from '@japa/runner'
import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import mail from '@adonisjs/mail/services/main'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import EmailLog from '#models/email_log'
import KycRecord from '#models/kyc_record'
import { emailService } from '#services/email_service'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const userFixture = {
  role: 'lender' as const,
  first_name: 'Nkosi',
  last_name: 'Dube',
  email: 'nkosi.email.test@example.com',
  phone: '+27721230099',
  id_number: '9001015001081', // does NOT end in 0 → mock-verified
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

const rejectedUserFixture = {
  role: 'borrower' as const,
  first_name: 'Zanele',
  last_name: 'Mokoena',
  email: 'zanele.email.test@example.com',
  phone: '+27831230099',
  id_number: '9001015000080', // ends in 0 → mock-rejected
  password: 'Secure@789',
  confirm_password: 'Secure@789',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function cleanup(...emails: string[]) {
  await User.query().whereIn('email', emails).delete()
}

async function registerAndVerify(
  client: any,
  fixture: typeof userFixture
): Promise<{ userId: string; onboardingToken: string }> {
  const reg = await client.post('/api/v1/auth/register').json(fixture)
  const { userId } = reg.body()

  const codeHash = createHash('sha256').update('111111').digest('hex')
  await db.from('users').where('id', userId).update({
    otp_code_hash: codeHash,
    otp_expires_at: DateTime.now().plus({ minutes: 10 }).toISO(),
    otp_attempt_count: 0,
  })

  const verify = await client
    .post('/api/v1/auth/verify-otp')
    .json({ user_id: userId, code: '111111' })
  const { onboardingToken } = verify.body()

  return { userId, onboardingToken }
}

// ===========================================================================
// Unit-style tests for EmailService (using mail.fake())
// ===========================================================================

test.group('EmailService — sendWelcomeEmail success', (group) => {
  group.each.setup(() => mail.fake())
  group.each.teardown(async () => {
    mail.restore()
    await cleanup(userFixture.email)
  })

  test('sends email and writes email_logs row with status=sent', async ({ client, assert }) => {
    const { userId } = await registerAndVerify(client, userFixture)
    const user = await User.findOrFail(userId)

    await emailService.sendWelcomeEmail(user)

    // Primary assertion: the email_logs DB row is the source of truth.
    // (mail.fake() message count is intentionally not asserted here because
    // the fire-and-forget welcome email from registerAndVerify creates a
    // non-deterministic total that varies by timing.)

    // Verify the DB log row
    const log = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'welcome')
      .first()

    assert.isNotNull(log)
    assert.equal(log!.status, 'sent')
    assert.isNotNull(log!.sentAt)
    assert.isNull(log!.errorMessage)
  })
})

test.group('EmailService — sendWelcomeEmail failure (SMTP error does not throw)', (group) => {
  // No mail.fake() here — the test environment uses a real (unreachable) SMTP
  // host (smtp.example.com). This causes a genuine ENOTFOUND error from
  // nodemailer, which exercises the emailService error-handling path without
  // any monkey-patching.
  group.each.teardown(async () => {
    await cleanup(userFixture.email)
  })

  test('writes failed email_log and does NOT throw when SMTP fails', async ({
    client,
    assert,
  }) => {
    const { userId } = await registerAndVerify(client, userFixture)
    const user = await User.findOrFail(userId)

    // Must NOT throw — emailService swallows delivery errors
    let threw = false
    try {
      await emailService.sendWelcomeEmail(user)
    } catch {
      threw = true
    }

    assert.isFalse(threw, 'emailService must not rethrow SMTP errors')

    // A failed email_logs row must exist (the real SMTP failure is ENOTFOUND)
    const log = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'welcome')
      .where('status', 'failed')
      .orderBy('created_at', 'desc')
      .first()

    assert.isNotNull(log, 'expected a failed email_logs row')
    assert.isString(log!.errorMessage, 'expected an error message in the log')
  })
})

test.group('EmailService — sendKycVerifiedEmail', (group) => {
  group.each.setup(() => mail.fake())
  group.each.teardown(async () => {
    mail.restore()
    await cleanup(userFixture.email)
  })

  test('sends email and writes email_logs row with status=sent', async ({ client, assert }) => {
    const { userId } = await registerAndVerify(client, userFixture)
    const user = await User.findOrFail(userId)

    await emailService.sendKycVerifiedEmail(user)

    const log = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'kyc_verified')
      .first()

    assert.isNotNull(log)
    assert.equal(log!.status, 'sent')
  })
})

test.group('EmailService — sendKycRejectedEmail', (group) => {
  group.each.setup(() => mail.fake())
  group.each.teardown(async () => {
    mail.restore()
    await cleanup(userFixture.email)
  })

  test('sends email and writes email_logs row with status=sent', async ({ client, assert }) => {
    const { userId } = await registerAndVerify(client, userFixture)
    const user = await User.findOrFail(userId)

    await emailService.sendKycRejectedEmail(user, 'ID number could not be matched')

    const log = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'kyc_rejected')
      .first()

    assert.isNotNull(log)
    assert.equal(log!.status, 'sent')
  })
})

// ===========================================================================
// Integration: POST /auth/verify-otp fires welcome email
// ===========================================================================

test.group('POST /auth/verify-otp — welcome email integration', (group) => {
  group.each.setup(() => mail.fake())
  group.each.teardown(async () => {
    mail.restore()
    await cleanup(userFixture.email)
  })

  test('welcome email_logs row is created after successful OTP verification', async ({
    client,
    assert,
  }) => {
    const { userId } = await registerAndVerify(client, userFixture)

    // The email is fire-and-forget — give the promise a moment to settle
    await new Promise((r) => setTimeout(r, 500))

    const log = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'welcome')
      .first()

    assert.isNotNull(log)
    assert.equal(log!.status, 'sent')
  })

  test('welcome email_logs row is NOT duplicated (exactly one row per verification)', async ({
    client,
    assert,
  }) => {
    const { userId } = await registerAndVerify(client, userFixture)
    await new Promise((r) => setTimeout(r, 500))

    const count = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'welcome')
      .count('* as total')

    assert.equal(Number(count[0].$extras.total), 1)
  })
})

// ===========================================================================
// Integration: KYC status transition fires exactly one email per transition
// ===========================================================================

test.group('GET /onboarding/kyc/status — KYC email integration', (group) => {
  group.each.setup(() => mail.fake())
  group.each.teardown(async () => {
    mail.restore()
    await cleanup(userFixture.email, rejectedUserFixture.email)
  })

  test('kyc_verified email_logs row created exactly once even on repeated polls', async ({
    client,
    assert,
  }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, userFixture)
    await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    // Backdate providerRef to simulate 5s elapsed
    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })

    // First poll — transitions to verified, email fires
    await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    // Second poll — already settled, no second email
    await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    await new Promise((r) => setTimeout(r, 500))

    const count = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'kyc_verified')
      .count('* as total')

    assert.equal(Number(count[0].$extras.total), 1, 'Expected exactly 1 kyc_verified email log')
  })

  test('kyc_rejected email_logs row created exactly once even on repeated polls', async ({
    client,
    assert,
  }) => {
    const { userId, onboardingToken } = await registerAndVerify(client, rejectedUserFixture)
    await client
      .post('/api/v1/onboarding/kyc')
      .header('Authorization', `Bearer ${onboardingToken}`)
      .json({})

    const record = await KycRecord.query().where('user_id', userId).firstOrFail()
    const pastTs = Math.floor(Date.now() / 1000) - 10
    const updatedRef = record.providerRef!.replace(/_t\d+$/, `_t${pastTs}`)
    await db.from('kyc_records').where('id', record.id).update({ provider_ref: updatedRef })

    // First poll — transitions to rejected, email fires
    await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    // Second poll — no second email
    await client
      .get('/api/v1/onboarding/kyc/status')
      .header('Authorization', `Bearer ${onboardingToken}`)

    await new Promise((r) => setTimeout(r, 500))

    const count = await EmailLog.query()
      .where('user_id', userId)
      .where('type', 'kyc_rejected')
      .count('* as total')

    assert.equal(Number(count[0].$extras.total), 1, 'Expected exactly 1 kyc_rejected email log')
  })
})
