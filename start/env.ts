/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Database (Neon Postgres)
  DATABASE_URL: Env.schema.string(),

  // Onboarding token TTL (minutes)
  ONBOARDING_TOKEN_EXPIRY_MINUTES: Env.schema.number.optional(),

  // OTP settings
  OTP_EXPIRY_MINUTES: Env.schema.number.optional(),
  OTP_MAX_ATTEMPTS: Env.schema.number.optional(),

  // OTP delivery provider: 'console' (dev, logs to stdout) | 'africastalking' (real SMS)
  // Validated at runtime in app/services/otp_service.ts
  OTP_PROVIDER: Env.schema.string.optional(),

  // Africa's Talking credentials (required when OTP_PROVIDER=africastalking)
  AT_USERNAME: Env.schema.string.optional(),
  AT_API_KEY: Env.schema.string.optional(),
  // Optional alphanumeric sender ID (leave blank on sandbox — not supported there)
  AT_SENDER_ID: Env.schema.string.optional(),

  // Access token TTL (e.g. "30d", "24h")
  ACCESS_TOKEN_EXPIRY: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Variables for configuring the mail package
  |----------------------------------------------------------
  */
  MAIL_MAILER: Env.schema.enum(['smtp'] as const),
  MAIL_FROM_NAME: Env.schema.string(),
  MAIL_FROM_ADDRESS: Env.schema.string(),
  SMTP_HOST: Env.schema.string(),
  SMTP_PORT: Env.schema.number(),
  // true for port 465 (SSL), false for 587 (STARTTLS)
  SMTP_SECURE: Env.schema.boolean.optional(),
  SMTP_USERNAME: Env.schema.string.optional(),
  SMTP_PASSWORD: Env.schema.string.optional(),
})
