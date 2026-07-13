import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'lender_profiles'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.uuid('id').primary()

      table
        .uuid('user_id')
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('CASCADE')

      table
        .enum('operates_as', ['individual', 'business'], {
          useNative: true,
          enumName: 'lender_operates_as',
          existingType: false,
        })
        .notNullable()

      table.string('business_name').nullable()
      table.string('ncr_number').nullable()

      table
        .enum(
          'kyb_status',
          ['not_applicable', 'pending', 'verified', 'rejected'],
          {
            useNative: true,
            enumName: 'kyb_status',
            existingType: false,
          }
        )
        .notNullable()
        .defaultTo('not_applicable')

      table.decimal('min_interest_rate', 5, 2).nullable()
      table.decimal('max_interest_rate', 5, 2).nullable()
      table.text('bio').nullable()

      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    await this.db.rawQuery('DROP TYPE IF EXISTS lender_operates_as')
    await this.db.rawQuery('DROP TYPE IF EXISTS kyb_status')
  }
}
