import { randomUUID } from 'node:crypto'

/**
 * KYB Service
 *
 * Abstraction layer for business verification (NCR Verify API).
 * Controllers resolve KybService through this interface — never by class name —
 * so swapping in the real NCR Verify API later requires only changing the
 * singleton binding at the bottom of this file.
 *
 * Mock behaviour (for this milestone):
 *   - submit():      always returns status 'pending' with a fake providerRef
 *                    (timestamp-encoded, same trick as MockKycService)
 *   - checkStatus(): within 5 seconds → 'pending'
 *                    after 5 seconds, ncr_number NOT ending in '0' → 'verified'
 *                    ncr_number ending in '0'                       → 'rejected'
 *
 * Individual operators (operates_as = 'individual') NEVER call this service —
 * they receive kyb_status = 'not_applicable' directly in the controller.
 */

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

export interface KybService {
  submit(
    lenderProfileId: string,
    ncrNumber: string
  ): Promise<{ providerRef: string; status: 'pending' | 'verified' | 'rejected' }>

  checkStatus(
    providerRef: string,
    ncrNumber: string
  ): Promise<{ status: 'pending' | 'verified' | 'rejected'; reason?: string }>
}

// ---------------------------------------------------------------------------
// Mock Implementation
// ---------------------------------------------------------------------------

export class MockKybService implements KybService {
  async submit(
    _lenderProfileId: string,
    _ncrNumber: string
  ): Promise<{ providerRef: string; status: 'pending' | 'verified' | 'rejected' }> {
    const submittedAt = Math.floor(Date.now() / 1000)
    const providerRef = `mock_kyb_${randomUUID()}_t${submittedAt}`
    return { providerRef, status: 'pending' }
  }

  async checkStatus(
    providerRef: string,
    ncrNumber: string
  ): Promise<{ status: 'pending' | 'verified' | 'rejected'; reason?: string }> {
    const match = providerRef.match(/_t(\d+)$/)
    if (match) {
      const submittedAt = Number(match[1])
      const elapsedSeconds = Math.floor(Date.now() / 1000) - submittedAt
      if (elapsedSeconds < 5) {
        return { status: 'pending' }
      }
    }

    if (ncrNumber.endsWith('0')) {
      return {
        status: 'rejected',
        reason: 'NCR number could not be matched in the National Credit Register',
      }
    }

    return { status: 'verified' }
  }
}

// ---------------------------------------------------------------------------
// Singleton — swap MockKybService for a real NcrVerifyKybService here
// ---------------------------------------------------------------------------

export const kybService: KybService = new MockKybService()
