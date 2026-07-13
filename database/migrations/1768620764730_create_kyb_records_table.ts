import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'kyb_records'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()

      table
        .uuid('lender_profile_id')
        .notNullable()
        .references('id')
        .inTable('lender_profiles')
        .onDelete('CASCADE')

      table.string('ncr_number').notNullable()
      table.string('provider').notNullable().defaultTo('mock')

      table
        .enum('status', ['pending', 'verified', 'rejected'], {
          useNative: true,
          enumName: 'kyb_record_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('pending')

      table.timestamp('verified_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    await this.db.rawQuery('DROP TYPE IF EXISTS kyb_record_status')
  }
}
