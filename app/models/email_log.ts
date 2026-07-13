import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class EmailLog extends BaseModel {
  static table = 'email_logs'

  @beforeCreate()
  static assignUuid(log: EmailLog) {
    log.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string | null

  @column()
  declare type:
    | 'welcome'
    | 'kyc_verified'
    | 'kyc_rejected'
    | 'kyb_verified'
    | 'kyb_rejected'
    | 'onboarding_complete'

  @column()
  declare recipient: string

  @column()
  declare subject: string

  @column()
  declare status: 'sent' | 'failed'

  @column()
  declare errorMessage: string | null

  @column.dateTime()
  declare sentAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  // Relationships

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
