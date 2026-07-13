import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import LenderProfile from '#models/lender_profile'

export default class KybRecord extends BaseModel {
  @beforeCreate()
  static assignUuid(record: KybRecord) {
    record.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare lenderProfileId: string

  @column()
  declare ncrNumber: string

  @column()
  declare provider: string

  @column()
  declare status: 'pending' | 'verified' | 'rejected'

  @column.dateTime()
  declare verifiedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  // Relationships

  @belongsTo(() => LenderProfile)
  declare lenderProfile: BelongsTo<typeof LenderProfile>
}
