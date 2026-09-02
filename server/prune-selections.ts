import { createPool } from './db.js'
import { loadServerEnv } from './env.js'
import { SelectionRepository } from './selection-repository.js'

const env = loadServerEnv()
const pool = createPool(env.DATABASE_URL)
const repository = new SelectionRepository(pool)

repository.deleteExpired(new Date())
  .then(count => console.log(`Deleted ${count} expired anonymous selection rows`))
  .finally(() => pool.end())
