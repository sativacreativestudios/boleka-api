import env from '#start/env'
import { defineConfig } from '@adonisjs/lucid'

const dbConfig = defineConfig({
  /*
  |--------------------------------------------------------------------------
  | Default connection
  |--------------------------------------------------------------------------
  |
  | The primary connection used by Lucid for all queries.
  | Reads DATABASE_URL from env — set this to your Neon pooled connection string.
  |
  */
  connection: 'pg',

  connections: {
    /*
    |--------------------------------------------------------------------------
    | PostgreSQL (Neon) connection
    |--------------------------------------------------------------------------
    |
    | Neon is a serverless Postgres provider. It requires SSL — we disable
    | certificate verification because Neon uses a self-signed cert in the
    | pooled connection path.
    |
    */
    pg: {
      client: 'pg',

      connection: {
        connectionString: env.get('DATABASE_URL'),
        ssl: {
          rejectUnauthorized: false,
        },
      },

      migrations: {
        naturalSort: true,
        paths: ['database/migrations'],
      },

      debug: env.get('NODE_ENV') === 'development',
    },
  },
})

export default dbConfig
