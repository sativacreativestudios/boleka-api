import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'

export default class HealthController {
  /**
   * GET /health
   *
   * Runs a trivial SELECT 1 against the Neon database to confirm connectivity.
   * Returns 200 { status: 'ok', db: 'connected' } on success,
   * or 503 { status: 'error', message: '...' } on any database failure.
   */
  async show({ response }: HttpContext) {
    try {
      await db.rawQuery('SELECT 1')
      return response.ok({ status: 'ok', db: 'connected' })
    } catch (error) {
      return response.serviceUnavailable({
        status: 'error',
        db: 'disconnected',
        message: 'Database connection failed',
      })
    }
  }
}
