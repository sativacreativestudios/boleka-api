import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, belongsTo, beforeCreate } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class OnboardingToken extends BaseModel {
  @beforeCreate()
  static assignUuid(token: OnboardingToken) {
    token.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  /** Stored as sha256 hash — the raw token is returned to the client only once */
  @column({ serializeAs: null })
  declare tokenHash: string

  @column()
  declare role: 'lender' | 'borrower'

  /**
   * Tracks the onboarding resume point for the mobile app.
   * Values: 'phone_verified' | 'kyc_submitted' | 'business_info_submitted' |
   *         'preferences_submitted' | 'profile_submitted'
   */
  @column()
  declare currentStep: string

  @column.dateTime()
  declare expiresAt: DateTime

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  // Relationships

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>
}
