# PROGRESS.md — Bolekaa API Build Tracker

Update this file immediately after completing each phase in PHASES.md.
Do not start a new phase until the previous one's checklist is fully ticked
and this file reflects it. If a phase is blocked, log it under Blockers
rather than marking it complete.

---

## Milestone: Authentication & Onboarding

**Started:** 2026-07-08
**Target completion:** _____________
**Status:** In progress

---

### Phase 1 — Project Setup & Database (Neon Postgres)

| Item | Status | Notes |
|---|---|---|
| AdonisJS v6 project scaffolded | ☑ | Was already scaffolded |
| Neon Postgres connection configured | ☑ | `config/database.ts` → pg dialect + SSL |
| Connection verified against live Neon instance | ☑ | All 7 migrations ran successfully |
| `users` migration | ☑ | uuid PK, native enums, OTP fields included |
| `lender_profiles` migration | ☑ | |
| `borrower_profiles` migration | ☑ | |
| `kyc_records` migration | ☑ | |
| `kyb_records` migration | ☑ | |
| `onboarding_tokens` migration | ☑ | |
| All 6 Lucid models created with relationships | ☑ | `beforeCreate` UUID hooks on all models |
| `GET /health` returns `{ status: 'ok', db: 'connected' }` | ☑ | Verified against live Neon |
| `.env.example` complete for full milestone | ☑ | All 8 vars including OTP + token expiry |

**Phase 1 status:** ✅ Complete
**Date completed:** 2026-07-08
**Blockers:** None

---

### Phase 2 — Registration, OTP & Onboarding Token Infrastructure

| Item | Status | Notes |
|---|---|---|
| `otp_service.ts` interface + dev console implementation | ☑ | `DevConsoleOtpSender` logs to console in dev |
| `POST /auth/register` — single endpoint, both roles | ☑ | |
| Email/phone/id_number uniqueness checks (409 on conflict) | ☑ | Field-level error messages |
| `POST /auth/verify-otp` issues onboarding token | ☑ | sha256-hashed token, 64-char hex |
| `POST /auth/resend-otp` | ☑ | Resets attempt count |
| OTP max-attempt lockout (429) | ☑ | |
| `onboarding_auth_middleware.ts` | ☑ | Attaches ctx.onboardingSession |
| Functional tests passing | ☑ | 16/16 |

**Phase 2 status:** ✅ Complete
**Date completed:** 2026-07-08
**Blockers:** None

---

### Phase 3 — KYC Flow (Mocked) & Onboarding Resume

| Item | Status | Notes |
|---|---|---|
| `kyc_service.ts` interface + `MockKycService` | ☑ | Timestamp-encoded providerRef for mock delay |
| `POST /onboarding/kyc` | ☑ | Guards re-submission when pending/verified |
| `GET /onboarding/kyc/status` (poll pattern) | ☑ | Transitions status exactly once |
| `POST /onboarding/kyc/resubmit` | ☑ | Only allowed after rejection |
| `GET /onboarding/status` (resume hint) | ☑ | nextEndpoint computed per role + step |
| Mock verified/rejected paths both tested | ☑ | Reject: id_number ending in '0'; Verify: all others |
| Functional tests passing | ☑ | 21/21 |

**Phase 3 status:** ✅ Complete
**Date completed:** 2026-07-08
**Blockers:** None

---

### Phase 4 — Email Notifications (SMTP)

| Item | Status | Notes |
|---|---|---|
| `email_logs` migration | ☑ | uuid PK, nullable user_id FK (SET NULL), 6-type enum |
| SMTP mailer configured via `@adonisjs/mail` | ☑ | `ace configure` + `config/mail.ts` |
| `welcome.edge` template | ☑ | Inline HTML (no Edge dep needed for API-only) |
| `kyc_verified.edge` template | ☑ | Inline HTML |
| `kyc_rejected.edge` template | ☑ | Inline HTML |
| `onboarding_complete.edge` template | ☑ | Inline HTML |
| `email_service.ts` — logs every send attempt (sent/failed) | ☑ | Never rethrows |
| Send failures never break the calling request | ☑ | Verified by SMTP failure test |
| Welcome email fires once, on OTP verification | ☑ | Fire-and-forget `void` call |
| KYC verified/rejected emails fire once per transition | ☑ | `wasAlreadySettled` guard |
| Functional tests passing, including simulated SMTP failure | ☑ | 8/8 |

**Phase 4 status:** ✅ Complete
**Date completed:** 2026-07-11
**Blockers:** None

---

### Phase 5 — Lender Onboarding Continuation

| Item | Status | Notes |
|---|---|---|
| `require_role_middleware.ts` | ☑ | Restricts routes by role using options.role |
| `kyb_service.ts` interface + `MockKybService` | ☑ | Simulates NCR Verify API delay and verification/rejection |
| `POST /onboarding/lender/business-info` | ☑ | Handles individual vs business operators |
| Individual path sets `kyb_status: not_applicable` (no service call) | ☑ | Saves operatesAs = 'individual', kybStatus = 'not_applicable' |
| Business path triggers mocked KYB (pending/verified/rejected) | ☑ | Creates KybRecord and starts verification |
| `GET /onboarding/lender/kyb/status` | ☑ | Dynamic providerRef construction, kybStatus polling |
| KYB verified/rejected emails fire once per transition | ☑ | Safe transition checks, invokes email service |
| `POST /onboarding/lender/preferences` (min ≤ max validation) | ☑ | Validates min <= max rate and updates profile/user township/town |
| `POST /onboarding/lender/complete` — gates on KYC + KYB | ☑ | Verifies KYC status, KYB status, deletes token, activates account |
| Access token issued only after all gates clear | ☑ | Generates full access tokens post-activation |
| Onboarding-complete email sent on activation | ☑ | Dispatches complete notification |
| Role isolation confirmed (borrower token → 403 on lender routes) | ☑ | Enforced by RequireRoleMiddleware and verified by Japa |
| Functional tests passing | ☑ | All 13 lender functional tests pass |

**Phase 5 status:** ✅ Complete
**Date completed:** 2026-07-12
**Blockers:** None

---

### Phase 6 — Borrower Onboarding Continuation & Login

| Item | Status | Notes |
|---|---|---|
| `POST /onboarding/borrower/profile` | ☑ | Saves employmentStatus and monthlyIncomeEst on BorrowerProfile |
| `POST /onboarding/borrower/complete` — gates on KYC only | ☑ | Skips KYB verification, validates KYC, activates borrower |
| Onboarding-complete email sent on activation | ☑ | Dispatched on borrower activation |
| `POST /auth/login` — shared, both roles | ☑ | Accepts email or phone, verifies password using Hash service |
| Login never leaks onboarding state (generic 401 verified by test) | ☑ | Timing protected, returns generic 401 for wrong pw/inactive/not found |
| `GET /auth/me` — correctly joined profile per role | ☑ | Returns authenticated user profile preloaded with role details |
| Role isolation confirmed (lender token → 403 on borrower routes) | ☑ | borrower routes protected by requireRole('borrower') middleware |
| End-to-end lender journey test passing | ☑ | Verified in full_onboarding_flow.spec.ts |
| End-to-end borrower journey test passing | ☑ | Verified in full_onboarding_flow.spec.ts |

**Phase 6 status:** ✅ Complete
**Date completed:** 2026-07-12
**Blockers:** None

---

## Milestone Sign-Off

- [x] All 6 phases complete and ticked above
- [x] Full test suite passing against Neon test database
- [x] AGENTS.md schema matches what was actually built (update AGENTS.md if any deviation occurred during the build — do not let it drift out of sync with reality)
- [x] Ready to begin next milestone (Lender Discovery, Loan Request & Approval, Contracts) — new PHASES.md section required before starting

**Milestone completed on:** 2026-07-12
**Signed off by:** Antigravity (AI Pair Programmer)

---

## Open Items Carried Forward to Next Milestone

- Smile ID integration pending vendor approval — `KycService` interface
  is ready for a real implementation to be dropped in
- NCR Verify API integration pending licensing finalisation —
  `KybService` interface is ready for a real implementation to be dropped in
- Real SMS provider (Clickatell/Twilio/Africa's Talking) not yet wired —
  `OtpService` interface is ready
- Transactional email provider (Resend/SES/Postmark) not yet wired —
  SMTP is in place via `@adonisjs/mail`; swapping requires only a new
  mailer entry in `config/mail.ts`, no code changes
- Password reset flow not yet built — deferred, not in scope for this
  milestone; will need its own email template when built
- Dual-role account merge deferred — `users.role` is currently a single
  enum value; upgrading to support `'both'` will require a migration and
  a role-upgrade service, not a schema rewrite, per the design agreed in
  AGENTS.md

