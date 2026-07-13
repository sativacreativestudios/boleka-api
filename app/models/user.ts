import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import { BaseModel, column, hasOne, hasMany, beforeCreate } from '@adonisjs/lucid/orm'
import type { HasOne, HasMany } from '@adonisjs/lucid/types/relations'
import hash from '@adonisjs/core/services/hash'
import { compose } from '@adonisjs/core/helpers'
import { withAuthFinder } from '@adonisjs/auth/mixins/lucid'
import { type AccessToken, DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import LenderProfile from '#models/lender_profile'
import BorrowerProfile from '#models/borrower_profile'
import KycRecord from '#models/kyc_record'
import OnboardingToken from '#models/onboarding_token'

const AuthFinder = withAuthFinder(() => hash.use('scrypt'), {
  uids: ['email', 'phone'],
  passwordColumnName: 'passwordHash',
})

export default class User extends compose(BaseModel, AuthFinder) {
  static accessTokens = DbAccessTokensProvider.forModel(User, {
    foreignKey: 'tokenable_id',
    type: 'auth_token',
    table: 'auth_access_tokens',
  })

  declare currentAccessToken?: AccessToken

  @beforeCreate()
  static assignUuid(user: User) {
    user.id = randomUUID()
  }

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare firstName: string

  @column()
  declare lastName: string

  @column()
  declare email: string

  @column()
  declare phone: string

  @column()
  declare idNumber: string

  @column({ serializeAs: null })
  declare passwordHash: string

  @column()
  declare role: 'lender' | 'borrower'

  @column()
  declare status: 'pending_onboarding' | 'active' | 'suspended' | 'deactivated'

  @column()
  declare kycStatus: 'not_started' | 'pending' | 'verified' | 'rejected'

  @column()
  declare township: string | null

  @column()
  declare town: string | null

  // OTP challenge — transient; cleared on successful verification
  @column({ serializeAs: null })
  declare otpCodeHash: string | null

  @column.dateTime({ serializeAs: null })
  declare otpExpiresAt: DateTime | null

  @column({ serializeAs: null })
  declare otpAttemptCount: number

  @column.dateTime()
  declare phoneVerifiedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  // Relationships

  @hasOne(() => LenderProfile)
  declare lenderProfile: HasOne<typeof LenderProfile>

  @hasOne(() => BorrowerProfile)
  declare borrowerProfile: HasOne<typeof BorrowerProfile>

  @hasMany(() => KycRecord)
  declare kycRecords: HasMany<typeof KycRecord>

  @hasMany(() => OnboardingToken)
  declare onboardingTokens: HasMany<typeof OnboardingToken>
}
