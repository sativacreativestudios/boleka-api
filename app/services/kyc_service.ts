import { randomUUID } from 'node:crypto'

/**
 * KYC Service
 *
 * Abstraction layer for identity verification.
 * Controllers resolve KycService through the interface — never by concrete
 * class name — so swapping in Smile ID later requires only changing the
 * binding in the provider, not any controller code.
 *
 * Mock behaviour (for this milestone):
 *   - submit():      always returns status 'pending' with a fake providerRef
 *   - checkStatus(): if called within 5 seconds of submission (epoch encoded
 *                    in the ref itself) → 'pending'
 *                    after 5 seconds, id_number NOT ending in '0' → 'verified'
 *                    id_number ending in '0'                       → 'rejected'
 *
 *   The id_number pattern gives QA two deterministic test paths without a
 *   real provider. Swap the class binding when Smile ID approval comes
 *   through — zero controller changes needed.
 */

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

export interface KycService {
  /**
   * Submit a KYC check for the given user.
   * Returns a providerRef (opaque string used to poll status later) and the
   * initial status (always 'pending' — providers are async).
   */
  submit(
    userId: string,
    idNumber: string
  ): Promise<{ providerRef: string; status: 'pending' | 'verified' | 'rejected' }>

  /**
   * Poll the status of a previously submitted KYC check.
   * Returns the current status and an optional rejection reason.
   */
  checkStatus(
    providerRef: string,
    idNumber: string
  ): Promise<{ status: 'pending' | 'verified' | 'rejected'; reason?: string }>
}

// ---------------------------------------------------------------------------
// Mock Implementation
// ---------------------------------------------------------------------------

export class MockKycService implements KycService {
  async submit(
    _userId: string,
    _idNumber: string
  ): Promise<{ providerRef: string; status: 'pending' | 'verified' | 'rejected' }> {
    // Encode submission timestamp (unix seconds) in the ref so checkStatus
    // can simulate the 5-second async verification delay without any DB read.
    const submittedAt = Math.floor(Date.now() / 1000)
    const providerRef = `mock_kyc_${randomUUID()}_t${submittedAt}`
    return { providerRef, status: 'pending' }
  }

  async checkStatus(
    providerRef: string,
    idNumber: string
  ): Promise<{ status: 'pending' | 'verified' | 'rejected'; reason?: string }> {
    // Extract submission timestamp from the ref
    const match = providerRef.match(/_t(\d+)$/)
    if (match) {
      const submittedAt = Number(match[1])
      const elapsedSeconds = Math.floor(Date.now() / 1000) - submittedAt
      if (elapsedSeconds < 5) {
        return { status: 'pending' }
      }
    }

    // After 5 seconds: id_number ending in '0' → rejected, anything else → verified
    if (idNumber.endsWith('0')) {
      return {
        status: 'rejected',
        reason: 'ID number could not be matched in the national registry',
      }
    }

    return { status: 'verified' }
  }
}

// ---------------------------------------------------------------------------
// Singleton — swap MockKycService for a real SmileIdKycService here
// ---------------------------------------------------------------------------

/**
 * The active KycService implementation.
 * Replace `new MockKycService()` with `new SmileIdKycService()` (and its
 * required config) when the Smile ID integration is ready. No other file
 * needs to change.
 */
export const kycService: KycService = new MockKycService()
