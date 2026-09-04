import { createApi } from './app.js'
import { ConfigRepository } from './config-repository.js'
import { createPool } from './db.js'
import { loadServerEnv } from './env.js'
import { migrate } from './migrate.js'
import { createS3Client, S3ObjectStore, uploadImage } from './assets.js'
import { SelectionRepository } from './selection-repository.js'
import { FallbackSummaryProvider, OpenAICompatibleSummaryProvider, ResilientSummaryProvider } from './consultation-summary.js'
import { resolveOpenAiEndpoint } from './openai-endpoint.js'
import { OpenAICompatibleTranslationProvider } from './treatment-translation.js'

const env = loadServerEnv()
const containerEndpoint = (value: string) => {
  if (process.env.CONTAINERIZED !== 'true') return value
  const url = new URL(value)
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') url.hostname = 'host.docker.internal'
  return url.toString()
}
const pool = createPool(containerEndpoint(env.DATABASE_URL))
await migrate(pool)
const repository = new ConfigRepository(pool)
const selectionRepository = new SelectionRepository(pool)
const summaryProvider = new ResilientSummaryProvider(
  new OpenAICompatibleSummaryProvider({ baseUrl: resolveOpenAiEndpoint(env.OPENAI_BASE_URL, process.env.CONTAINERIZED === 'true'), apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL }),
  new FallbackSummaryProvider(),
  { timeoutMs: env.OPENAI_TIMEOUT_MS, diagnostics: event => console.warn('consultation_summary_provider', event) },
)
const translationProvider = new OpenAICompatibleTranslationProvider({ baseUrl: resolveOpenAiEndpoint(env.OPENAI_BASE_URL, process.env.CONTAINERIZED === 'true'), apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL, timeoutMs: env.OPENAI_TIMEOUT_MS })
const store = new S3ObjectStore(createS3Client({ endpoint: containerEndpoint(env.S3_ENDPOINT), region: env.S3_REGION, accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, forcePathStyle: env.S3_FORCE_PATH_STYLE }), env.S3_BUCKET)
const app = createApi({
  repository,
  selectionRepository,
  summaryProvider,
  translationProvider,
  consultationNumberSecret: env.CONSULTATION_NUMBER_SECRET ?? env.ADMIN_SESSION_SECRET,
  adminPassword: env.ADMIN_PASSWORD,
  sessionSecret: env.ADMIN_SESSION_SECRET,
  allowedOrigin: process.env.PUBLIC_ORIGIN ?? 'https://eclat-demo.devfor.link',
  uploadAsset: (file, purpose) => uploadImage(file, { store, repository, bucket: env.S3_BUCKET, publicUrl: env.S3_PUBLIC_URL, purpose }),
})

const server = app.listen(env.PORT, '0.0.0.0')

const shutdown = () => server.close(() => pool.end().finally(() => process.exit(0)))
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
