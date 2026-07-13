import { createRequire } from 'node:module'

/**
 * OTP Service
 *
 * Abstraction layer for one-time password delivery.
 * Controllers only ever call `otpSender.send()` — switching providers
 * requires only changing `OTP_PROVIDER` in your .env file; no controller
 * or business logic code changes.
 *
 * Providers:
 *   console          — logs the OTP to stdout (development / CI)
 *   africastalking   — sends a real SMS via Africa's Talking API
 *
 * How to switch:
 *   Set OTP_PROVIDER=africastalking and fill in AT_USERNAME + AT_API_KEY.
 *   For the sandbox, set AT_USERNAME=sandbox.
 */

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

export interface OtpSender {
  /**
   * Deliver a 6-digit OTP code to the given phone number.
   * Implementations should NOT throw on delivery failure — log internally
   * and resolve so the caller can handle retry logic independently.
   */
  send(phone: string, code: string): Promise<void>
}

// ---------------------------------------------------------------------------
// Implementation: DevConsoleOtpSender (development / CI)
// ---------------------------------------------------------------------------

export class DevConsoleOtpSender implements OtpSender {
  async send(phone: string, code: string): Promise<void> {
    // eslint-disable-next-line no-console
    console.log(`[OTP] Sending code ${code} to ${phone}`)
  }
}

// ---------------------------------------------------------------------------
// Implementation: AfricasTalkingOtpSender
// ---------------------------------------------------------------------------

interface AtRecipient {
  status: string
  number: string
  cost: string
}

interface AtSmsResult {
  SMSMessageData?: {
    Message: string
    Recipients?: AtRecipient[]
  }
}

export class AfricasTalkingOtpSender implements OtpSender {
  private readonly username: string
  private readonly apiKey: string
  private readonly senderId: string | undefined

  constructor(username: string, apiKey: string, senderId?: string) {
    this.username = username
    this.apiKey = apiKey
    // Sandbox does not support custom sender IDs — treat empty string as absent
    this.senderId = senderId?.trim() || undefined
  }

  async send(phone: string, code: string): Promise<void> {
    const message =
      `Your Bolekaa verification code is: ${code}. ` +
      `It expires in 10 minutes. Do not share this code with anyone.`

    const params: { to: string; message: string; from?: string } = { to: phone, message }

    if (this.senderId) {
      params.from = this.senderId
    }

    try {
      // africastalking is a CommonJS module — use createRequire to load it
      // from an ESM context (AdonisJS v6 is fully ESM).
      const require = createRequire(import.meta.url)
      const AfricasTalking = require('africastalking')
      const client = AfricasTalking({ username: this.username, apiKey: this.apiKey })
      const sms = client.SMS as {
        send(p: typeof params): Promise<AtSmsResult>
      }

      const result = await sms.send(params)
      const recipients = result?.SMSMessageData?.Recipients ?? []

      for (const recipient of recipients) {
        if (recipient.status !== 'Success') {
          console.error(
            `[OTP] Africa's Talking delivery failed for ${recipient.number}: ${recipient.status}`
          )
        }
      }
    } catch (err) {
      // Log but don't re-throw — the controller should not hard-fail on an SMS error
      console.error(`[OTP] Africa's Talking send error:`, err)
    }
  }
}

// ---------------------------------------------------------------------------
// Provider factory — reads OTP_PROVIDER from process.env at module load time
// ---------------------------------------------------------------------------

function buildOtpSender(): OtpSender {
  const provider = process.env.OTP_PROVIDER ?? 'console'

  if (provider === 'africastalking') {
    const username = process.env.AT_USERNAME ?? ''
    const apiKey = process.env.AT_API_KEY ?? ''
    const senderId = process.env.AT_SENDER_ID

    if (!username || !apiKey) {
      // Fail loud at startup so the misconfiguration is obvious, not silently
      // swallowed until someone actually tries to register.
      throw new Error(
        '[OTP] OTP_PROVIDER=africastalking requires AT_USERNAME and AT_API_KEY to be set. ' +
          'Add them to your .env file before starting the server.'
      )
    }

    return new AfricasTalkingOtpSender(username, apiKey, senderId)
  }

  // Default: console (dev/CI)
  return new DevConsoleOtpSender()
}

/**
 * Singleton OTP sender — built once at startup based on OTP_PROVIDER.
 * Import this anywhere you need to send OTPs.
 */
export const otpSender: OtpSender = buildOtpSender()
