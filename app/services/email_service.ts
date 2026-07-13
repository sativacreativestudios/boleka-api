/**
 * Email Service
 *
 * A thin wrapper around @adonisjs/mail that:
 *   1. Sends a transactional email via the configured SMTP mailer
 *   2. Writes an email_logs row on every attempt (success or failure)
 *   3. NEVER re-throws — a failed email must not break the calling request
 *
 * Switching to a different mail provider (Resend, SES, Postmark) requires
 * only adding a new mailer block to config/mail.ts and changing MAIL_MAILER
 * in the environment. No changes to this file or any controller are needed.
 *
 * Template strategy: inline HTML strings — avoids adding Edge/view to an
 * API-only project while still producing readable, styled emails.
 */

import { DateTime } from 'luxon'
import mail from '@adonisjs/mail/services/main'
import logger from '@adonisjs/core/services/logger'
import EmailLog from '#models/email_log'
import type User from '#models/user'

// ---------------------------------------------------------------------------
// HTML template helpers
// ---------------------------------------------------------------------------

function baseLayout(subject: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${subject}</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f4f4f4; margin: 0; padding: 0; }
    .wrapper { max-width: 600px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .header { background: #1a1a2e; padding: 28px 32px; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; letter-spacing: 0.5px; }
    .header span { color: #e94560; }
    .body { padding: 32px; color: #333333; line-height: 1.6; }
    .body p { margin: 0 0 16px; }
    .footer { padding: 20px 32px; background: #f9f9f9; color: #888888; font-size: 12px; border-top: 1px solid #eeeeee; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>Bole<span>kaa</span></h1>
    </div>
    <div class="body">${bodyHtml}</div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Bolekaa. All rights reserved.</p>
      <p>This is an automated message — please do not reply directly to this email.</p>
    </div>
  </div>
</body>
</html>`
}

function welcomeHtml(user: User): { subject: string; html: string } {
  const subject = 'Welcome to Bolekaa'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Welcome to <strong>Bolekaa</strong> — the micro-lending platform built for South Africa's informal economy.</p>
     <p>Your registration has been received successfully. Your phone number has been verified and your onboarding is now in progress.</p>
     <p>The next step is to complete your identity verification. Please open the Bolekaa app to continue.</p>
     <p>If you did not create this account, please contact our support team immediately.</p>`
  )
  return { subject, html }
}

function kycVerifiedHtml(user: User): { subject: string; html: string } {
  const subject = 'Your identity has been verified'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Great news — your identity verification has been <strong>approved</strong>.</p>
     <p>You can now continue setting up your Bolekaa account. Please open the app to complete the remaining onboarding steps.</p>
     <p>Thank you for your patience during the verification process.</p>`
  )
  return { subject, html }
}

function kycRejectedHtml(user: User, reason: string): { subject: string; html: string } {
  const subject = 'We could not verify your identity'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Unfortunately, we were unable to verify your identity at this time.</p>
     <p><strong>Reason:</strong> ${reason}</p>
     <p>You can resubmit your identity information directly through the Bolekaa app. If you believe this is an error or need assistance, please contact our support team.</p>
     <p>We apologise for any inconvenience and appreciate your understanding.</p>`
  )
  return { subject, html }
}

function kybVerifiedHtml(user: User): { subject: string; html: string } {
  const subject = 'Your business has been verified'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Your business verification has been <strong>approved</strong>.</p>
     <p>You can now complete your lender account setup. Please open the Bolekaa app to continue.</p>`
  )
  return { subject, html }
}

function kybRejectedHtml(user: User, reason: string): { subject: string; html: string } {
  const subject = 'We could not verify your business'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Unfortunately, we were unable to verify your business registration at this time.</p>
     <p><strong>Reason:</strong> ${reason}</p>
     <p>You may resubmit your business information through the Bolekaa app. Please contact support if you need further assistance.</p>`
  )
  return { subject, html }
}

function onboardingCompleteHtml(user: User): { subject: string; html: string } {
  const subject = 'Your Bolekaa account is now active'
  const html = baseLayout(
    subject,
    `<p>Hi ${user.firstName},</p>
     <p>Your Bolekaa account is fully set up and <strong>active</strong>.</p>
     <p>You can now log in to the app and start using the platform.</p>
     <p>Welcome to Bolekaa — we're glad to have you on board.</p>`
  )
  return { subject, html }
}

// ---------------------------------------------------------------------------
// Core send helper
// ---------------------------------------------------------------------------

type EmailType = EmailLog['type']

async function sendAndLog(
  user: User,
  type: EmailType,
  subject: string,
  html: string
): Promise<void> {
  const recipient = user.email

  try {
    await mail.use('smtp').send((message) => {
      message.to(recipient).subject(subject).html(html)
    })

    try {
      await EmailLog.create({
        userId: user.id,
        type,
        recipient,
        subject,
        status: 'sent',
        sentAt: DateTime.now(),
      })
    } catch (logErr) {
      // Log write failure must never propagate — the send itself succeeded.
      logger.warn({ userId: user.id, type, err: logErr }, '[EmailService] Failed to write sent log')
    }
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err)

    logger.error({ userId: user.id, type, recipient, err }, '[EmailService] Send failed')

    try {
      await EmailLog.create({
        userId: user.id,
        type,
        recipient,
        subject,
        status: 'failed',
        errorMessage,
      })
    } catch (logErr) {
      // Log write failure (e.g. FK violation after user deletion in tests) —
      // must never surface as an unhandled rejection.
      logger.warn({ userId: user.id, type, err: logErr }, '[EmailService] Failed to write failed log')
    }
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const emailService = {
  async sendWelcomeEmail(user: User): Promise<void> {
    const { subject, html } = welcomeHtml(user)
    await sendAndLog(user, 'welcome', subject, html)
  },

  async sendKycVerifiedEmail(user: User): Promise<void> {
    const { subject, html } = kycVerifiedHtml(user)
    await sendAndLog(user, 'kyc_verified', subject, html)
  },

  async sendKycRejectedEmail(user: User, reason: string): Promise<void> {
    const { subject, html } = kycRejectedHtml(user, reason)
    await sendAndLog(user, 'kyc_rejected', subject, html)
  },

  async sendKybVerifiedEmail(user: User): Promise<void> {
    const { subject, html } = kybVerifiedHtml(user)
    await sendAndLog(user, 'kyb_verified', subject, html)
  },

  async sendKybRejectedEmail(user: User, reason: string): Promise<void> {
    const { subject, html } = kybRejectedHtml(user, reason)
    await sendAndLog(user, 'kyb_rejected', subject, html)
  },

  async sendOnboardingCompleteEmail(user: User): Promise<void> {
    const { subject, html } = onboardingCompleteHtml(user)
    await sendAndLog(user, 'onboarding_complete', subject, html)
  },
}
