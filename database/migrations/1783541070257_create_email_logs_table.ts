import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'email_logs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary().defaultTo(this.raw('gen_random_uuid()'))

      // Nullable FK — some system emails may fire before a user row exists,
      // and we don't want a FK constraint to block logging a send failure.
      table
        .uuid('user_id')
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')

      table
        .enum('type', [
          'welcome',
          'kyc_verified',
          'kyc_rejected',
          'kyb_verified',
          'kyb_rejected',
          'onboarding_complete',
        ])
        .notNullable()

      table.string('recipient').notNullable()
      table.string('subject').notNullable()

      table.enum('status', ['sent', 'failed']).notNullable()
      table.text('error_message').nullable()

      table.timestamp('sent_at').nullable()
      table.timestamp('created_at').notNullable().defaultTo(this.now())
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}