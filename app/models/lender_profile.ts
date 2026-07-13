import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, hasMany, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import KybRecord from '#models/kyb_record'

export default class LenderProfile extends BaseModel {
  @beforeCreate()
  static assignUuid(profile: LenderProfile) {
    profile.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare operatesAs: 'individual' | 'business'

  @column()
  declare businessName: string | null

  @column()
  declare ncrNumber: string | null

  @column()
  declare kybStatus: 'not_applicable' | 'pending' | 'verified' | 'rejected'

  @column()
  declare minInterestRate: number | null

  @column()
  declare maxInterestRate: number | null

  @column()
  declare bio: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  // Relationships

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @hasMany(() => KybRecord)
  declare kybRecords: HasMany<typeof KybRecord>
}
