import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class BorrowerProfile extends BaseModel {
  @beforeCreate()
  static assignUuid(profile: BorrowerProfile) {
    profile.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare employmentStatus: string | null

  @column()
  declare monthlyIncomeEst: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  // Relationships

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
