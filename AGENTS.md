# AGENTS.md — Bolekaa API Build Context

This file is the persistent context for any AI agent (Claude Code or otherwise)
working on the Bolekaa micro-lending API. Read this in full before starting any
phase in PHASES.md. Update PROGRESS.md after completing each phase.

---

## Project Overview

Bolekaa is a dual-role micro-lending platform for the South African informal
lending market. This repository is the **API only** — one of three applications
in the full system:

| App | Stack | Status |
|---|---|---|
| **API** (this repo) | AdonisJS v6, Lucid ORM, PostgreSQL (Neon) | **Active build** |
| Mobile client | Expo SDK 57, React Native | Separate repo, not built yet |
| Admin dashboard | Next.js | Separate repo, not built yet |

**Current milestone scope: Authentication & Onboarding only.** Do not build
loan, repayment, or payment features in this milestone — those come later.
Stay strictly within the phases defined in PHASES.md.

---

## Tech Stack & Conventions

- **Framework:** AdonisJS v6 (use `node ace` for all scaffolding — controllers,
  migrations, models, validators — never hand-write boilerplate that ace
  generates)
- **ORM:** Lucid — all database access goes through Lucid models, no raw SQL
  except where Lucid's query builder genuinely cannot express the query
- **Database:** PostgreSQL, hosted on Neon (serverless Postgres). Connection
  string comes from `DATABASE_URL` env var. Neon requires SSL — ensure
  `ssl: { rejectUnauthorized: false }` or Neon's recommended pooled connection
  string is used in `config/database.ts`
- **Validation:** VineJS (AdonisJS v6 default) — every request body gets a
  validator, no manual `if` checks on `request.body()`
- **Auth:** `@adonisjs/auth` with the **access tokens guard** (opaque tokens,
  not JWT) for full sessions post-onboarding. A separate lightweight
  **onboarding token** (custom, not part of the auth package) gates
  in-progress registrations — see Phase 2 for the exact design
- **Password hashing:** AdonisJS's built-in `Hash` service (scrypt by default)
- **OTP delivery:** Abstracted behind an `OtpService` interface. For this
  milestone, OTP codes are logged to console in development — no real SMS
  provider is wired in yet
- **KYC/KYB:** Abstracted behind `KycService` and `KybService` interfaces.
  **Both are mocked in this milestone** — Smile ID and the NCR Verify API
  integrations are deferred until provider approval comes through. Mocks must
  be swappable without touching controller code.

---

## User Model Reference (agreed schema)

This is the source of truth. Do not deviate from these table names, column
names, or relationships without updating this file first.

### `users` (core identity — shared by all roles)
```
id                  uuid PK
first_name          string
last_name           string
email               string, unique
phone               string, unique
id_number           string, unique
password_hash       string
role                enum('lender', 'borrower')   -- single-role for this milestone
status              enum('pending_onboarding', 'active', 'suspended', 'deactivated')
kyc_status          enum('not_started', 'pending', 'verified', 'rejected')
township            string, nullable
town                string, nullable
phone_verified_at   timestamp, nullable
created_at          timestamp
updated_at          timestamp
```

### `lender_profiles` (1:1 with users where role = lender)
```
id                  uuid PK
user_id             uuid FK -> users.id
operates_as         enum('individual', 'business')
business_name       string, nullable
ncr_number          string, nullable
kyb_status          enum('not_applicable', 'pending', 'verified', 'rejected')
min_interest_rate   decimal, nullable
max_interest_rate   decimal, nullable
bio                 text, nullable
created_at          timestamp
updated_at          timestamp
```

### `borrower_profiles` (1:1 with users where role = borrower)
```
id                    uuid PK
user_id               uuid FK -> users.id
employment_status     string, nullable
monthly_income_est    decimal, nullable
created_at            timestamp
updated_at            timestamp
```

### `kyc_records` (shared — one identity check regardless of role)
```
id                  uuid PK
user_id             uuid FK -> users.id
provider            string           -- 'mock' for this milestone
provider_ref        string, nullable
status              enum('pending', 'verified', 'rejected')
rejection_reason    text, nullable
verified_at         timestamp, nullable
created_at          timestamp
```

### `kyb_records` (lender only, optional — only created if operates_as = business)
```
id                  uuid PK
lender_profile_id   uuid FK -> lender_profiles.id
ncr_number          string
provider            string           -- 'mock' for this milestone
status              enum('pending', 'verified', 'rejected')
verified_at         timestamp, nullable
created_at          timestamp
```

### `onboarding_tokens` (custom — not an AdonisJS auth guard)
```
id                  uuid PK
user_id             uuid FK -> users.id
token_hash          string
role                enum('lender', 'borrower')
current_step        string           -- tracks resume position
expires_at          timestamp
created_at          timestamp
```

---

## The Registration Flow — Design Decision (do not change)

The mobile app presents two buttons: "Become a Lender" and "Become a Borrower".
The button tapped sets a `role` field sent in the `POST /auth/register` body.
**There is exactly one registration endpoint, not two.** The role field
determines which onboarding token scope and which downstream onboarding routes
(`/onboarding/lender/*` vs `/onboarding/borrower/*`) the user is permitted to
call. Do not create `registerLender` / `registerBorrower` as separate
endpoints — this belongs in one shared `AuthController.register` method.

---

## Folder Structure to Enforce

```
bolekaa-api/
├── app/
│   ├── controllers/
│   │   ├── auth_controller.ts
│   │   ├── onboarding_controller.ts
│   │   ├── lender_onboarding_controller.ts
│   │   └── borrower_onboarding_controller.ts
│   ├── models/
│   │   ├── user.ts
│   │   ├── lender_profile.ts
│   │   ├── borrower_profile.ts
│   │   ├── kyc_record.ts
│   │   ├── kyb_record.ts
│   │   └── onboarding_token.ts
│   ├── validators/
│   │   ├── auth.ts
│   │   └── onboarding.ts
│   ├── services/
│   │   ├── otp_service.ts
│   │   ├── kyc_service.ts       -- interface + mock implementation
│   │   └── kyb_service.ts       -- interface + mock implementation
│   └── middleware/
│       ├── onboarding_auth_middleware.ts
│       ├── require_role_middleware.ts
│       └── require_onboarding_step_middleware.ts
├── database/
│   └── migrations/
├── start/
│   └── routes.ts
├── tests/
│   ├── unit/
│   └── functional/
└── .env.example
```

---

## Rules for Every Phase

1. Run `node ace migration:run` after writing each migration — verify it
   applies cleanly to the Neon database before moving to the next phase
2. Every controller method must have a corresponding VineJS validator — no
   exceptions
3. Every endpoint that changes state must be covered by a functional test in
   `tests/functional/`
4. Do not write mock KYC/KYB logic directly in controllers — it belongs in
   `app/services/`, behind an interface, so swapping in Smile ID or the NCR
   Verify API later touches only the service file
5. After completing a phase, update `PROGRESS.md` before starting the next one
6. If a phase's instructions conflict with this file, this file wins — flag
   the conflict to the human rather than silently choosing one
