import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class KycRecord extends BaseModel {
  @beforeCreate()
  static assignUuid(record: KycRecord) {
    record.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare provider: string

  @column()
  declare providerRef: string | null

  @column()
  declare status: 'pending' | 'verified' | 'rejected'

  @column()
  declare rejectionReason: string | null

  @column.dateTime()
  declare verifiedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  // Relationships

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
