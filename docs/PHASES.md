# PHASES.md — Bolekaa API: Authentication & Onboarding Build

Read AGENTS.md in full before starting Phase 1. Each phase below is a
self-contained prompt — paste one phase at a time into a fresh agent session.
Do not skip ahead. Update PROGRESS.md after each phase completes.

---

## Phase 1 — Project Setup & Database (Neon Postgres)

### Goal
Scaffold the AdonisJS v6 project, connect it to Neon Postgres, and create all
five migrations from the User Model Reference in AGENTS.md.

### Prompt

```
You are building the Bolekaa API — an AdonisJS v6 backend for a dual-role
micro-lending platform. Read AGENTS.md in this repository in full before
proceeding; it contains the authoritative schema and conventions.

This is Phase 1 of the Authentication & Onboarding milestone.

TASK: Scaffold the project and database layer.

1. Initialize a new AdonisJS v6 project (API starter kit, not the web starter
   — no views/Edge needed).

2. Configure the database connection for Neon Postgres in config/database.ts:
   - Use the `pg` dialect
   - Read connection string from DATABASE_URL env var
   - Neon requires SSL — set ssl: { rejectUnauthorized: false } in the
     connection config, or use Neon's pooled connection string format if
     simpler
   - Add DATABASE_URL to .env.example with a placeholder Neon connection
     string format: postgresql://user:password@ep-xxx.neon.tech/dbname?sslmode=require

3. Install and configure @adonisjs/auth with the access_tokens guard
   (opaque tokens) — this will be used for full sessions post-onboarding
   in a later phase. Do not implement login yet, just get the package
   configured.

4. Create migrations for all 6 tables listed in AGENTS.md's User Model
   Reference, in this order (respecting foreign key dependencies):
   1. users
   2. lender_profiles
   3. borrower_profiles
   4. kyc_records
   5. kyb_records
   6. onboarding_tokens

   Use `node ace make:migration <table_name>` to scaffold each file, then
   fill in the schema exactly as specified in AGENTS.md. Use uuid primary
   keys (gen_random_uuid() default — enable the pgcrypto extension if
   needed via a raw statement in the first migration). Use Postgres enum
   types for the enum columns, matching the values listed in AGENTS.md.

5. Create Lucid models for all 6 tables using `node ace make:model`, with
   correct relationships:
   - User hasOne LenderProfile
   - User hasOne BorrowerProfile
   - User hasMany KycRecord
   - LenderProfile hasMany KybRecord
   - User hasMany OnboardingToken

6. Run node ace migration:run against the Neon database and confirm all
   6 tables are created successfully. Report the output.

7. Add a GET /health endpoint that runs a trivial query (SELECT 1) against
   the Neon database and returns { status: 'ok', db: 'connected' } on
   success, or a 503 with { status: 'error' } on failure.

8. Create .env.example with all variables that will be needed across this
   entire milestone (not just this phase) so later phases don't require
   repeated .env edits:
   DATABASE_URL, PORT, HOST, APP_KEY, NODE_ENV,
   ONBOARDING_TOKEN_EXPIRY_MINUTES, OTP_EXPIRY_MINUTES, OTP_MAX_ATTEMPTS,
   ACCESS_TOKEN_EXPIRY, SMTP_HOST, SMTP_PORT, SMTP_USERNAME, SMTP_PASSWORD,
   SMTP_FROM_ADDRESS, SMTP_FROM_NAME

Do not write any controller logic in this phase — setup and schema only.
Confirm the health endpoint works against the live Neon connection before
reporting this phase complete.
```

### Definition of Done
- [ ] AdonisJS v6 project scaffolded (API starter kit)
- [ ] Neon Postgres connection configured and verified
- [ ] All 6 migrations written and run successfully
- [ ] All 6 Lucid models created with correct relationships
- [ ] `GET /health` returns `{ status: 'ok', db: 'connected' }`
- [ ] `.env.example` complete for the full milestone

---

## Phase 2 — Registration, OTP & Onboarding Token Infrastructure

### Goal
Build the shared registration flow (identical for both roles), OTP
verification, and the custom onboarding token system that gates
in-progress registrations.

### Prompt

```
You are continuing the Bolekaa API build. Phase 1 is complete: project
scaffolded, database connected to Neon, all 6 tables migrated, models
created. Read AGENTS.md again — pay particular attention to the
"Registration Flow — Design Decision" section: there is ONE registration
endpoint for both roles, not two.

This is Phase 2 of the Authentication & Onboarding milestone.

TASK: Build shared registration, OTP verification, and the onboarding
token system.

FILES TO CREATE:
  app/controllers/auth_controller.ts
  app/validators/auth.ts
  app/services/otp_service.ts
  app/middleware/onboarding_auth_middleware.ts
  tests/functional/auth.test.ts

ONBOARDING TOKEN DESIGN:
  This is NOT the same as the @adonisjs/auth access token. It is a
  separate, narrowly-scoped token that only unlocks onboarding endpoints
  for a user who has not yet completed registration.
  - Generate a random 32-byte token, hash it (sha256) before storing in
    onboarding_tokens.token_hash — never store the raw token
  - Store role and current_step alongside it
  - Set expires_at using ONBOARDING_TOKEN_EXPIRY_MINUTES from env
    (suggest 60 minutes)
  - Return the raw (unhashed) token to the client — this is what the
    mobile app stores and sends as a Bearer token on subsequent
    onboarding calls
  - onboarding_auth_middleware.ts: extracts the Bearer token, hashes it,
    looks up a matching non-expired row in onboarding_tokens, attaches
    { userId, role, currentStep } to the request context. Returns 401 on
    any failure (not found, expired).

ENDPOINT: POST /auth/register
  Body: role ('lender' | 'borrower'), first_name, last_name, email, phone,
        id_number, password, confirm_password, township, town
  Validator (VineJS):
    - role: enum, required
    - phone: must match South African mobile format (+27 followed by
      6/7/8 then 8 digits)
    - id_number: exactly 13 digits
    - email: valid email format
    - password: min 8 chars, at least 1 uppercase, 1 number, 1 special char
    - confirm_password: must match password
  Logic:
    1. Check email, phone, id_number for existing uniqueness — return 409
       with a clear field-level message if any conflict
    2. Hash password using Hash.make()
    3. Create users row: status = 'pending_onboarding',
       kyc_status = 'not_started', role = <from body>
    4. Generate a 6-digit numeric OTP via otp_service, hash it (sha256),
       store hash + expiry (not in onboarding_tokens — this can live in a
       simple in-memory or a lightweight otp_challenges concept; for
       simplicity in this phase, store it directly on a new nullable
       otp_code_hash + otp_expires_at + otp_attempt_count column set added
       to the users table via a follow-up migration in this same phase)
    5. Call otp_service.send(phone, code) — in development mode this logs
       to console rather than calling a real SMS provider
    6. Return 201: { userId, message: 'Verification code sent' }

  otp_service.ts: export an interface OtpSender with a send(phone, code)
  method, and a DevConsoleOtpSender implementation that logs
  "[OTP] Sending code {code} to {phone}" to console. This is the seam
  where Clickatell/Twilio drops in later without touching the controller.

ENDPOINT: POST /auth/verify-otp
  Body: userId, code
  Logic:
    1. Load user by userId
    2. If otp_attempt_count >= OTP_MAX_ATTEMPTS (env), return 429
    3. Increment otp_attempt_count regardless of outcome
    4. Hash provided code, compare to stored otp_code_hash. Check
       otp_expires_at has not passed. On mismatch or expiry: 400
    5. On success: set phone_verified_at = now(), clear otp fields
    6. Generate an onboarding_tokens row: role = users.role,
       current_step = 'personal_details_complete', expires_at per env
    7. Return 200: { onboardingToken, currentStep: 'personal_details_complete' }

ENDPOINT: POST /auth/resend-otp
  Body: userId
  Logic: invalidate any existing OTP state (reset attempt count), generate
  a fresh code, call otp_service.send again. Return 200.

TESTS — tests/functional/auth.test.ts must cover:
  - Register: success for both role values, duplicate email (409),
    duplicate phone (409), invalid phone format (400), password mismatch
    (400)
  - Verify OTP: success returns onboardingToken, wrong code (400), exceeding
    max attempts (429), expired code (400)
  - Resend OTP: success resets attempt count

IMPORTANT:
  - Never log the raw password or the raw OTP code outside of the
    DevConsoleOtpSender's explicit dev-only console output
  - The onboarding token must never be confused with or stored alongside
    the future access token — they are structurally separate systems
  - Use AdonisJS's built-in exception handling — return consistent JSON
    error shapes: { error: string, message: string, fields?: object }
```

### Definition of Done
- [ ] `POST /auth/register` works identically for both roles (one endpoint)
- [ ] OTP verification issues a scoped onboarding token, not a full session
- [ ] `onboarding_auth_middleware` correctly rejects expired/invalid tokens
- [ ] All functional tests passing

---

## Phase 3 — KYC Flow (Mocked) & Onboarding Resume

### Goal
Build the shared KYC submission flow behind a swappable service interface,
plus the resume endpoint that lets the mobile app recover onboarding state
after an app close.

### Prompt

```
You are continuing the Bolekaa API build. Phases 1-2 are complete: schema,
registration, OTP verification, and onboarding tokens are all working.
Read AGENTS.md — Smile ID has NOT yet been approved, so KYC in this phase
is fully mocked, but must be built behind an interface so swapping in the
real provider later requires zero controller changes.

This is Phase 3 of the Authentication & Onboarding milestone.

TASK: Build the shared KYC submission flow and onboarding resume endpoint.

FILES TO CREATE:
  app/controllers/onboarding_controller.ts
  app/validators/onboarding.ts
  app/services/kyc_service.ts
  tests/functional/onboarding_kyc.test.ts

KYC SERVICE DESIGN — app/services/kyc_service.ts:
  Export an interface:
    interface KycService {
      submit(userId: string, idNumber: string): Promise<{ providerRef: string, status: 'pending' | 'verified' | 'rejected' }>
      checkStatus(providerRef: string): Promise<{ status: 'pending' | 'verified' | 'rejected', reason?: string }>
    }
  Export a MockKycService implementing it:
    - submit(): creates a fake providerRef (e.g. `mock_kyc_${randomUUID()}`),
      returns status: 'pending' immediately
    - checkStatus(): simulate async verification — if called within the
      first 5 seconds of submission, return 'pending'. After that, return
      'verified' for any id_number NOT ending in the digit '0', and
      'rejected' (with a mock reason "ID number could not be matched") for
      any id_number ending in '0'. This gives you both success and failure
      paths to test against without a real provider.
    - Bind KycService to MockKycService in the service container
      (config/services or a provider file) so swapping to a real Smile ID
      implementation later is a one-line change.

ENDPOINT: POST /onboarding/kyc  (protected by onboarding_auth_middleware)
  Body: (id_number is already on the user record from registration —
         this endpoint may just need to trigger submission, but include
         an optional selfie_placeholder: string field to represent where
         a real selfie upload would go)
  Logic:
    1. Get userId from onboarding token context
    2. Call kyc_service.submit(userId, user.id_number)
    3. Create kyc_records row: provider = 'mock', provider_ref, status = 'pending'
    4. Update users.kyc_status = 'pending'
    5. Update onboarding_tokens.current_step = 'kyc_submitted'
    6. Return 202: { kycRecordId, status: 'pending' }

ENDPOINT: GET /onboarding/kyc/status  (protected by onboarding_auth_middleware)
  Logic:
    1. Find the latest kyc_records row for this user
    2. Call kyc_service.checkStatus(providerRef)
    3. If status changed from 'pending' to 'verified' or 'rejected':
       update both kyc_records.status and users.kyc_status accordingly,
       set verified_at if verified, set rejection_reason if rejected
    4. Return 200: { status, reason? }
  This endpoint is designed to be polled by the mobile app every few
  seconds while status is 'pending'.

ENDPOINT: POST /onboarding/kyc/resubmit  (protected by onboarding_auth_middleware)
  Logic: only allowed if current kyc_status = 'rejected'. Resets and
  re-triggers the same flow as POST /onboarding/kyc.

ENDPOINT: GET /onboarding/status  (protected by onboarding_auth_middleware)
  Logic:
    Returns a single object describing exactly where this user is in
    onboarding, so the Expo app can resume correctly after being closed:
    {
      role: 'lender' | 'borrower',
      currentStep: string,
      kycStatus: string,
      phoneVerified: boolean,
      nextEndpoint: string   -- a hint like '/onboarding/lender/business-info'
                                 or '/onboarding/borrower/profile', computed
                                 based on role + currentStep + kycStatus
    }

TESTS — tests/functional/onboarding_kyc.test.ts:
  - Submit KYC: success, returns pending status
  - Check status: pending immediately after submit, verified after mock
    delay for a valid-looking id_number, rejected for an id_number ending
    in '0'
  - Resubmit: only allowed after rejection, blocked otherwise (400)
  - Onboarding status: returns correct nextEndpoint hint at each stage

IMPORTANT:
  - Do not let controller code call MockKycService directly by class name
    — resolve it through the KycService interface binding so this phase's
    work requires zero changes when Smile ID is swapped in later
  - The 5-second mock delay is a simulation convenience only — do not
    build any real polling/webhook infrastructure yet, that's deferred
    until the real provider integration
```

### Definition of Done
- [ ] KYC flow fully mocked but built behind a swappable interface
- [ ] Both approval and rejection paths are testable via id_number pattern
- [ ] `GET /onboarding/status` correctly reflects current step for resume
- [ ] All functional tests passing

---

## Phase 4 — Email Notifications (SMTP)

### Goal
Wire up transactional email for the onboarding journey using AdonisJS's
native `@adonisjs/mail` package with an SMTP mailer. Build the swap point
for a future provider (Resend/SES/Postmark) into the config layer, not the
code layer, and log every send attempt for audit purposes.

### Prompt

```
You are continuing the Bolekaa API build. Phases 1-3 are complete: schema,
registration, OTP, onboarding tokens, and mocked KYC are all working.
Read AGENTS.md again — email is SMTP-only for this milestone, using
@adonisjs/mail's native mailer system, not a hand-rolled provider interface.

This is Phase 4 of the Authentication & Onboarding milestone.

TASK: Wire up transactional email for the onboarding journey.

FILES TO CREATE:
  database/migrations/xxxx_create_email_logs_table.ts
  app/models/email_log.ts
  app/services/email_service.ts
  resources/views/emails/welcome.edge
  resources/views/emails/kyc_verified.edge
  resources/views/emails/kyc_rejected.edge
  resources/views/emails/onboarding_complete.edge
  tests/functional/email_service.test.ts

MIGRATION — email_logs table (exact schema in AGENTS.md):
  id, user_id (FK, nullable), type (enum: welcome, kyc_verified,
  kyc_rejected, kyb_verified, kyb_rejected, onboarding_complete),
  recipient, subject, status (enum: sent, failed), error_message
  (nullable), sent_at (nullable), created_at.
  Run node ace migration:run and confirm it applies to Neon.

MAIL CONFIGURATION:
  Install and configure @adonisjs/mail if not already present. In
  config/mail.ts, register a `smtp` mailer as the default, reading host,
  port, username, password, and from-address from the SMTP_* env vars
  already present in .env.example (added in Phase 1). Do not hardcode
  credentials anywhere. Confirm the mailer can be resolved via
  mail.use('smtp') before writing any templates.

EMAIL TEMPLATES (Edge, in resources/views/emails/):
  Keep every template plain-text-friendly (also render a text version via
  Edge's built-in text alternative, or keep HTML minimal enough to be
  readable as-is). Each template receives a `user` object and any
  template-specific data.

  welcome.edge:
    Subject: "Welcome to Bolekaa"
    Body: greet by first_name, confirm registration received, mention that
    phone verification (OTP) is the next step. Do not mention KYC yet —
    that hasn't happened at this point in the flow.

  kyc_verified.edge:
    Subject: "Your identity has been verified"
    Body: confirm KYC passed, mention the next onboarding step depends on
    role (business info for lenders, profile details for borrowers) without
    hardcoding role-specific copy — keep it generic enough to serve both.

  kyc_rejected.edge:
    Subject: "We could not verify your identity"
    Body: state the rejection reason (passed in as template data), explain
    that they can resubmit via the app, and avoid alarming or accusatory
    language — this is a compliance-sensitive message.

  onboarding_complete.edge:
    Subject: "Your Bolekaa account is now active"
    Body: confirm account is fully active and they can now log in. Keep
    this identical in structure for both roles; role-specific detail is
    not necessary here.

EMAIL SERVICE — app/services/email_service.ts:
  A thin wrapper around AdonisJS's mail.send(), with one method per email
  type:
    sendWelcomeEmail(user)
    sendKycVerifiedEmail(user)
    sendKycRejectedEmail(user, reason)
    sendKybVerifiedEmail(user)      -- lender only, used in Phase 5
    sendKybRejectedEmail(user, reason) -- lender only, used in Phase 5
    sendOnboardingCompleteEmail(user)

  Every method must:
    1. Attempt to send via mail.use('smtp').send(...)
    2. On success: write an email_logs row with status: 'sent',
       sent_at: now()
    3. On failure: catch the error, write an email_logs row with
       status: 'failed', error_message: the caught error's message —
       and do NOT rethrow. A failed email must never break the onboarding
       flow it's attached to. Log the failure via AdonisJS's logger for
       visibility, but the calling controller's request should still
       succeed.

WIRE UP EXISTING ENDPOINTS — extend these controllers to call
email_service at the correct points (fire-and-forget is acceptable; do not
make the HTTP response wait on email delivery if it can be avoided —
use a simple async call without awaiting inside a try/catch, or await it
if your team prefers stricter consistency, but never let an email failure
produce a non-2xx response for an otherwise-successful onboarding action):

  auth_controller.ts — POST /auth/verify-otp:
    After successful OTP verification (phone_verified_at is set), call
    emailService.sendWelcomeEmail(user).

  onboarding_controller.ts — GET /onboarding/kyc/status:
    When this endpoint detects a transition from 'pending' to 'verified',
    call emailService.sendKycVerifiedEmail(user).
    When it detects a transition from 'pending' to 'rejected', call
    emailService.sendKycRejectedEmail(user, reason).
    Only send once per transition — do not resend on every subsequent poll
    if status has already been 'verified' or 'rejected' from a prior call.

TESTS — tests/functional/email_service.test.ts:
  - sendWelcomeEmail: success writes an email_logs row with status 'sent'
  - Simulate an SMTP failure (mock the mail driver to throw): confirm
    email_logs row is written with status 'failed' and the calling code
    does not throw
  - Verify-OTP integration: confirm a welcome email_logs row is created
    after successful OTP verification
  - KYC status transition: confirm exactly one kyc_verified email_logs row
    is created, even if the status endpoint is polled multiple times after
    verification

IMPORTANT:
  - Do not build a custom EmailProvider interface the way OtpService and
    KycService were built. @adonisjs/mail already provides this
    abstraction via named mailers in config/mail.ts — adding a second
    abstraction layer on top would be redundant. The service file
    (email_service.ts) exists only to hold application-specific template
    logic and logging, not provider-switching logic.
  - When a real transactional provider (Resend/SES/Postmark) is added in a
    future milestone, the change is: add a new mailer block to
    config/mail.ts, switch MAIL_MAILER default env var. No changes to
    email_service.ts, no changes to any controller.
```

### Definition of Done
- [ ] `email_logs` table migrated
- [ ] SMTP mailer configured via `@adonisjs/mail`, credentials from env only
- [ ] All 4 email templates render correctly
- [ ] `EmailService` never lets a send failure break the calling request
- [ ] Welcome email fires exactly once, on successful OTP verification
- [ ] KYC verified/rejected emails fire exactly once per status transition
- [ ] Functional tests passing, including simulated SMTP failure

---

## Phase 5 — Lender Onboarding Continuation (Business Info, Mock KYB, Preferences)

### Goal
Build the lender-specific onboarding steps: operates_as decision, optional
KYB (mocked), and lending preferences, ending in full account activation.

### Prompt

```
You are continuing the Bolekaa API build. Phases 1-4 are complete: schema,
registration, OTP, onboarding tokens, mocked KYC, and SMTP email
notifications are all working. Read AGENTS.md again for the exact
lender_profiles and kyb_records schema.

This is Phase 5 of the Authentication & Onboarding milestone — the
lender-specific path only. Borrowers are handled in Phase 6.

TASK: Build the lender onboarding continuation and account activation.

FILES TO CREATE:
  app/controllers/lender_onboarding_controller.ts
  app/services/kyb_service.ts
  app/middleware/require_role_middleware.ts
  tests/functional/onboarding_lender.test.ts

MIDDLEWARE: require_role_middleware.ts
  A factory: requireRole('lender') or requireRole('borrower'). Reads role
  from the onboarding token context (set by onboarding_auth_middleware in
  Phase 2) and returns 403 if it doesn't match. Apply this to all
  lender-specific and borrower-specific routes so a borrower's token can
  never call a lender endpoint and vice versa.

KYB SERVICE DESIGN — app/services/kyb_service.ts:
  Same interface pattern as KycService from Phase 3:
    interface KybService {
      submit(lenderProfileId: string, ncrNumber: string): Promise<{ providerRef: string, status: 'pending' | 'verified' | 'rejected' }>
      checkStatus(providerRef: string): Promise<{ status: 'pending' | 'verified' | 'rejected' }>
    }
  MockKybService: same simulated-delay pattern as MockKycService. Use a
  simple rule: an ncr_number NOT ending in '0' verifies successfully after
  the mock delay; one ending in '0' gets rejected. This is the exact seam
  where your real NCR Verify API license will be plugged in later — do
  not hardcode any NCR-specific logic here beyond this mock behavior.

ENDPOINT: POST /onboarding/lender/business-info
  (protected by onboarding_auth_middleware + requireRole('lender'))
  Body: operates_as ('individual' | 'business'), business_name (required
        if operates_as = 'business'), ncr_number (required if operates_as
        = 'business')
  Logic:
    1. Create lender_profiles row linked to user_id
    2. If operates_as = 'individual': set kyb_status = 'not_applicable'.
       This is the priority path per the product decision — most lenders
       in this market operate personally, and KYB must not block them.
    3. If operates_as = 'business':
       - set kyb_status = 'pending'
       - call kyb_service.submit(lenderProfile.id, ncr_number)
       - create kyb_records row
    4. Update onboarding_tokens.current_step = 'business_info_submitted'
    5. Return 201 with the created lender_profiles row

ENDPOINT: GET /onboarding/lender/kyb/status
  (protected by onboarding_auth_middleware + requireRole('lender'))
  Logic: same polling pattern as KYC status in Phase 3. If
  kyb_status = 'not_applicable', return that immediately without calling
  the service at all. When this endpoint detects a transition from
  'pending' to 'verified', call emailService.sendKybVerifiedEmail(user).
  When it detects a transition to 'rejected', call
  emailService.sendKybRejectedEmail(user, reason). Send exactly once per
  transition, same rule as the KYC status endpoint in Phase 4 — do not
  resend on repeated polls after the status has already settled.

ENDPOINT: POST /onboarding/lender/preferences
  (protected by onboarding_auth_middleware + requireRole('lender'))
  Body: min_interest_rate, max_interest_rate, bio (optional), 
        area_served (optional — maps to township/town already on users,
        just confirm or allow override)
  Logic:
    1. Validate min_interest_rate <= max_interest_rate
    2. Update lender_profiles with these fields
    3. Update onboarding_tokens.current_step = 'preferences_submitted'
    4. Return 200 with updated lender_profiles row

ENDPOINT: POST /onboarding/lender/complete
  (protected by onboarding_auth_middleware + requireRole('lender'))
  Logic:
    1. Reload user, lender_profile fresh from DB
    2. Validate: kyc_status = 'verified'
    3. Validate: kyb_status is 'not_applicable' OR 'verified'
       (if 'pending' or 'rejected', return 400 with a clear message about
        which gate is blocking completion)
    4. If both gates pass:
       - set users.status = 'active'
       - delete the onboarding_tokens row (it's now single-use spent)
       - issue a full access token via @adonisjs/auth's token guard
       - call emailService.sendOnboardingCompleteEmail(user)
    5. Return 200: { accessToken, user: { id, role, status, ... } }

TESTS — tests/functional/onboarding_lender.test.ts:
  - Business info: individual path sets kyb_status not_applicable
    immediately; business path creates a pending kyb_records row
  - KYB status: reflects mock verify/reject based on ncr_number pattern
  - Preferences: validates min <= max interest rate
  - Complete: blocked if KYC not verified (400), blocked if KYB pending
    for business lenders (400), succeeds and returns access token when
    both gates clear
  - Role isolation: a borrower's onboarding token gets 403 on every
    lender-specific endpoint in this phase

IMPORTANT:
  - The individual-operator path must never touch kyb_records or call
    kyb_service at all — it's a pure database update to
    kyb_status = 'not_applicable'. Do not send it through the mock service
    for the sake of consistency; that would misrepresent what "not
    applicable" means
```

### Definition of Done
- [ ] Individual lenders skip KYB entirely (not_applicable, no service call)
- [ ] Business lenders go through mocked KYB with pending/verified/rejected paths
- [ ] `POST /onboarding/lender/complete` correctly gates on both KYC and KYB
- [ ] Full access token issued only after all gates clear
- [ ] Role isolation confirmed via tests

---

## Phase 6 — Borrower Onboarding Continuation & Login

### Goal
Build the shorter borrower-specific onboarding path, plus the login
endpoint that serves both roles once `status = 'active'`.

### Prompt

```
You are continuing the Bolekaa API build. Phases 1-5 are complete: schema,
registration, OTP, onboarding tokens, mocked KYC, SMTP email
notifications, and the full lender onboarding path including mocked KYB.
This is the final phase of the Authentication & Onboarding milestone.

Read AGENTS.md again — note the borrower path has no business step, no
KYB, and no interest-rate configuration, matching the shorter borrower
lane in the product's activity diagram.

TASK: Build borrower onboarding continuation and shared login.

FILES TO CREATE:
  app/controllers/borrower_onboarding_controller.ts
  tests/functional/onboarding_borrower.test.ts
  tests/functional/login.test.ts
  (extend) app/controllers/auth_controller.ts — add login method

ENDPOINT: POST /onboarding/borrower/profile
  (protected by onboarding_auth_middleware + requireRole('borrower'))
  Body: employment_status (optional string), monthly_income_est (optional
        decimal) — both nullable, since this data may not be available
        or necessary until an actual loan request happens later
  Logic:
    1. Create borrower_profiles row linked to user_id
    2. Update onboarding_tokens.current_step = 'profile_submitted'
    3. Return 201 with the created borrower_profiles row

ENDPOINT: POST /onboarding/borrower/complete
  (protected by onboarding_auth_middleware + requireRole('borrower'))
  Logic:
    1. Reload user fresh from DB
    2. Validate: kyc_status = 'verified' (no KYB gate for borrowers at all)
    3. If verified:
       - set users.status = 'active'
       - delete the onboarding_tokens row
       - issue a full access token via @adonisjs/auth's token guard
       - call emailService.sendOnboardingCompleteEmail(user)
    4. If not verified, return 400 with a clear message
    5. Return 200: { accessToken, user: { id, role, status, ... } }

ENDPOINT: POST /auth/login  (add to auth_controller.ts)
  Body: email (or phone), password
  Logic:
    1. Find user by email OR phone
    2. If not found, or status != 'active': return 401 with a generic
       message ("Invalid credentials") — never reveal which check failed,
       and never reveal that an account exists but is still onboarding
    3. Verify password with Hash.verify()
    4. Issue full access token via @adonisjs/auth
    5. Return 200: { accessToken, user: { id, role, status, kycStatus } }

  Note: a user with status = 'pending_onboarding' who attempts to log in
  gets the same generic 401 as a wrong password — do not leak onboarding
  state through the login endpoint. If you want to support "resume
  onboarding via login" as a future enhancement, that requires a
  deliberate design decision — do not build it silently in this phase.

ENDPOINT: GET /auth/me  (add to auth_controller.ts, protected by the full
  access token guard, not onboarding_auth_middleware)
  Logic: return the authenticated user's profile, joined with their
  lender_profile or borrower_profile depending on role. Exclude
  password_hash from the response.

TESTS:
  tests/functional/onboarding_borrower.test.ts:
    - Profile submission with and without optional fields
    - Complete: blocked if KYC not verified (400), succeeds and returns
      access token when verified
    - Role isolation: a lender's onboarding token gets 403 on borrower
      endpoints

  tests/functional/login.test.ts:
    - Success for both roles once active
    - Wrong password returns generic 401
    - Non-existent email/phone returns the same generic 401 (timing and
      response shape must not differ — write a test asserting identical
      response bodies for both cases)
    - A user still in pending_onboarding status gets 401, not a different
      error — confirm no state is leaked
    - GET /auth/me returns correct joined profile for both roles

FINAL PHASE TASK — after all of the above is complete:
  Write a single end-to-end functional test,
  tests/functional/full_onboarding_flow.test.ts, that walks a complete
  journey for each role:
    Lender: register -> verify OTP -> submit KYC -> poll until verified ->
    submit business-info (individual path) -> submit preferences ->
    complete -> receive access token -> GET /auth/me confirms active status
    Borrower: register -> verify OTP -> submit KYC -> poll until verified ->
    submit profile -> complete -> receive access token -> GET /auth/me
    confirms active status
  Both journeys must pass end to end against the real Neon test database
  connection (use a separate test database or a transaction-rollback
  strategy — do not run tests against the same database used for manual
  development testing).
```

### Definition of Done
- [ ] Borrower onboarding completes without any KYB gate
- [ ] `POST /auth/login` works identically for both roles once active
- [ ] Login never leaks onboarding state through response differences
- [ ] `GET /auth/me` returns correctly joined profile per role
- [ ] End-to-end tests pass for both complete role journeys

---

## What Comes After This Milestone

Once Phase 6 is signed off, the Authentication & Onboarding milestone is
complete. The next milestone (not yet phased) will cover:
- Lender search/discovery (borrower searches by name, location, interest rate)
- Loan request and approval flow
- Contract generation and signing
- Payment initiation (Stitch Pay By Bank / DebiCheck — deferred pending
  provider access)

Do not begin work on any of the above until a new PHASES.md section is
written for that milestone.
