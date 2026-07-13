import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'onboarding_tokens'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()

      table
        .uuid('user_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')

      table.string('token_hash').notNullable()

      table
        .enum('role', ['lender', 'borrower'], {
          useNative: true,
          enumName: 'onboarding_token_role',
          existingType: false,
        })
        .notNullable()

      // Tracks where the user is mid-onboarding so the mobile app can resume
      table.string('current_step').notNullable().defaultTo('phone_verified')

      table.timestamp('expires_at', { useTz: true }).notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    await this.db.rawQuery('DROP TYPE IF EXISTS onboarding_token_role')
  }
}
