import { createApi } from './app.js'
import { ConfigRepository } from './config-repository.js'
import { createPool } from './db.js'
import { loadServerEnv } from './env.js'
import { migrate } from './migrate.js'

const env = loadServerEnv()
const pool = createPool(env.DATABASE_URL)
await migrate(pool)
const repository = new ConfigRepository(pool)
const app = createApi({
  repository,
  adminPassword: env.ADMIN_PASSWORD,
  sessionSecret: env.ADMIN_SESSION_SECRET,
  allowedOrigin: process.env.PUBLIC_ORIGIN ?? 'https://eclat-demo.devfor.link',
})

const server = app.listen(env.PORT, '0.0.0.0')

const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)))
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
