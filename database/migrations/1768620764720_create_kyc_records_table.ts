import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'kyc_records'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()

      table
        .uuid('user_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')

      table.string('provider').notNullable().defaultTo('mock')
      table.string('provider_ref').nullable()

      table
        .enum('status', ['pending', 'verified', 'rejected'], {
          useNative: true,
          enumName: 'kyc_record_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('pending')

      table.text('rejection_reason').nullable()
      table.timestamp('verified_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    await this.db.rawQuery('DROP TYPE IF EXISTS kyc_record_status')
  }
}
