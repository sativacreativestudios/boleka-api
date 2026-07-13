import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'users'

  async up() {
    // Enable pgcrypto for gen_random_uuid() — idempotent, safe to run multiple times
    await this.db.rawQuery('CREATE EXTENSION IF NOT EXISTS "pgcrypto"')

    this.schema.createTable(this.tableName, (table) => {
      // UUID generated at the application layer via Lucid's beforeCreate hook
      table.uuid('id').primary()

      table.string('first_name').notNullable()
      table.string('last_name').notNullable()
      table.string('email', 254).notNullable().unique()
      table.string('phone').notNullable().unique()
      table.string('id_number', 13).notNullable().unique()
      table.string('password_hash').notNullable()

      table
        .enum('role', ['lender', 'borrower'], {
          useNative: true,
          enumName: 'user_role',
          existingType: false,
        })
        .notNullable()

      table
        .enum(
          'status',
          ['pending_onboarding', 'active', 'suspended', 'deactivated'],
          {
            useNative: true,
            enumName: 'user_status',
            existingType: false,
          }
        )
        .notNullable()
        .defaultTo('pending_onboarding')

      table
        .enum(
          'kyc_status',
          ['not_started', 'pending', 'verified', 'rejected'],
          {
            useNative: true,
            enumName: 'kyc_status',
            existingType: false,
          }
        )
        .notNullable()
        .defaultTo('not_started')

      table.string('township').nullable()
      table.string('town').nullable()

      // OTP challenge fields — added here to avoid a follow-up migration in Phase 2
      table.string('otp_code_hash').nullable()
      table.timestamp('otp_expires_at', { useTz: true }).nullable()
      table.integer('otp_attempt_count').notNullable().defaultTo(0)

      table.timestamp('phone_verified_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    await this.db.rawQuery('DROP TYPE IF EXISTS user_role')
    await this.db.rawQuery('DROP TYPE IF EXISTS user_status')
    await this.db.rawQuery('DROP TYPE IF EXISTS kyc_status')
  }
}
