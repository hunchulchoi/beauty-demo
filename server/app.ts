import express, { type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import { defaultAppConfig, parseAppConfig, parsePublishedAppConfig, type AppConfig } from '../src/shared/app-config.js'
import { parseSelectionSubmission, type SelectionStatistics, type SelectionSubmission, type StatisticsRange } from '../src/shared/selection-analytics.js'
import { createSessionToken, hashSessionToken, verifyAdminPassword } from './auth.js'
import { ConfigConflictError } from './config-repository.js'
import { deriveConsultationNumber } from './consultation-number.js'
import type { ResilientSummaryProvider } from './consultation-summary.js'
import type { AdminSession, StoredConfig } from './types.js'
import { parseTreatmentTranslationInput } from '../src/shared/treatment-translation.js'
import type { TreatmentTranslationProvider } from './treatment-translation.js'
import { isAssetPurpose, type AssetPurpose } from './assets.js'

export type ApiRepository = {
  getPublished(): Promise<StoredConfig | null>
  getVersion(version: number): Promise<StoredConfig | null>
  getLatestDraft(): Promise<StoredConfig | null>
  saveDraft(config: AppConfig, expectedVersion: number | null): Promise<StoredConfig>
  publish(version: number): Promise<StoredConfig>
  createSession(tokenHash: string, expiresAt: Date): Promise<void>
  getSession(tokenHash: string): Promise<AdminSession | null>
  deleteSession(tokenHash: string): Promise<void>
}

export type ApiSelectionRepository = {
  upsert(submission: SelectionSubmission, now: Date): Promise<{ id: string; created: boolean }>
  getStatistics(range: StatisticsRange, now: Date): Promise<SelectionStatistics>
}

type ApiDependencies = {
  repository: ApiRepository
  adminPassword: string
  sessionSecret: string
  allowedOrigin: string
  now?: () => Date
  uploadAsset?: (file: Express.Multer.File, purpose: AssetPurpose) => Promise<unknown>
  selectionRepository: ApiSelectionRepository
  summaryProvider: Pick<ResilientSummaryProvider, 'generate'>
  translationProvider: TreatmentTranslationProvider
  consultationNumberSecret: string
}

const COOKIE_NAME = 'eclat_admin'

function readCookie(request: Request, name: string): string | null {
  const match = request.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`))
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null
}

export function createApi({ repository, selectionRepository, summaryProvider, translationProvider, consultationNumberSecret, adminPassword, sessionSecret, allowedOrigin, now = () => new Date(), uploadAsset }: ApiDependencies) {
  const app = express()
  const failures = new Map<string, { count: number; resetAt: number }>()
  const selectionRequests = new Map<string, { count: number; resetAt: number }>()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '2mb' }))

  const originAllowed = (request: Request, response: Response, next: NextFunction) => {
    const origin = request.headers.origin
    if (origin && origin !== allowedOrigin) return response.status(403).json({ error: 'origin_rejected' })
    next()
  }
  const sameOrigin = (request: Request, response: Response, next: NextFunction) => {
    const origin = request.headers.origin
    if (origin && origin !== allowedOrigin) return response.status(403).json({ error: 'origin_rejected' })
    if (!request.is('application/json') && request.method !== 'DELETE') return response.status(415).json({ error: 'json_required' })
    next()
  }

  const authenticated = async (request: Request, response: Response, next: NextFunction) => {
    const token = readCookie(request, COOKIE_NAME)
    if (!token) return response.status(401).json({ error: 'unauthorized' })
    const session = await repository.getSession(hashSessionToken(token, sessionSecret))
    if (!session) return response.status(401).json({ error: 'unauthorized' })
    response.locals.tokenHash = session.tokenHash
    next()
  }

  app.get('/api/health', (_request, response) => response.json({ ok: true }))
  app.get('/api/public/config', async (_request, response) => {
    const published = await repository.getPublished()
    response.json(published
      ? { source: 'database', version: published.version, config: published.config }
      : { source: 'default', version: 0, config: defaultAppConfig })
  })

  app.post('/api/public/selections', sameOrigin, async (request, response) => {
    const key = request.ip ?? 'unknown'
    const timestamp = now().getTime()
    const current = selectionRequests.get(key)
    if (current && current.resetAt > timestamp && current.count >= 60) return response.status(429).json({ error: 'rate_limited' })
    selectionRequests.set(key, current && current.resetAt > timestamp ? { ...current, count: current.count + 1 } : { count: 1, resetAt: timestamp + 15 * 60_000 })
    try {
      const submission = parseSelectionSubmission(request.body)
      const config = submission.configVersion === 0 ? defaultAppConfig : (await repository.getVersion(submission.configVersion))?.config
      if (!config) return response.status(400).json({ error: 'invalid_config_version' })
      const choices = new Map(config.surveySteps.map(step => [step.id, new Set(step.choices.map(choice => choice.id))]))
      const validAnswers = (['concern', 'goal'] as const).every(step => submission.answers[step].every(id => choices.get(step)?.has(id)))
      const treatment = config.treatments.find(item => item.id === submission.treatmentId)
      if (!validAnswers || !treatment) return response.status(400).json({ error: 'invalid_selection_reference' })
      const stored = await selectionRepository.upsert(submission, now())
      const labels = (stepId: 'concern' | 'goal') => {
        const step = config.surveySteps.find(item => item.id === stepId)!
        return submission.answers[stepId].map(id => step.choices.find(choice => choice.id === id)!.label[submission.locale])
      }
      const consultationNumber = deriveConsultationNumber(submission.submissionKey, consultationNumberSecret)
      const generated = await summaryProvider.generate({
        consultationNumber,
        locale: submission.locale,
        concerns: labels('concern'),
        goals: labels('goal'),
        treatment: {
          name: treatment.name[submission.locale], subtitle: treatment.subtitle[submission.locale],
          duration: treatment.duration[submission.locale], downtime: treatment.downtime[submission.locale], pain: treatment.pain[submission.locale],
        },
      })
      return response.status(stored.created ? 201 : 200).json({ id: stored.id, consultationNumber, summary: generated.summary, summarySource: generated.source })
    } catch {
      return response.status(400).json({ error: 'invalid_selection' })
    }
  })

  app.post('/api/admin/session', sameOrigin, async (request, response) => {
    const key = request.ip ?? 'unknown'
    const current = failures.get(key)
    const timestamp = now().getTime()
    if (current && current.resetAt > timestamp && current.count >= 5) return response.status(429).json({ error: 'rate_limited' })
    if (typeof request.body?.password !== 'string' || !verifyAdminPassword(request.body.password, adminPassword)) {
      failures.set(key, current && current.resetAt > timestamp ? { ...current, count: current.count + 1 } : { count: 1, resetAt: timestamp + 15 * 60_000 })
      return response.status(401).json({ error: 'invalid_credentials' })
    }
    failures.delete(key)
    const token = createSessionToken()
    const expiresAt = new Date(timestamp + 8 * 60 * 60_000)
    await repository.createSession(hashSessionToken(token, sessionSecret), expiresAt)
    response.cookie(COOKIE_NAME, token, { httpOnly: true, secure: true, sameSite: 'strict', expires: expiresAt, path: '/' }).status(204).end()
  })

  app.get('/api/admin/config', authenticated, async (_request, response) => {
    const [draft, published] = await Promise.all([repository.getLatestDraft(), repository.getPublished()])
    response.json({ draft, published })
  })

  app.get('/api/admin/statistics', authenticated, async (request, response) => {
    const range = request.query.range ?? '30d'
    if (range !== '7d' && range !== '30d' && range !== 'all') return response.status(400).json({ error: 'invalid_range' })
    response.json(await selectionRepository.getStatistics(range, now()))
  })

  app.put('/api/admin/config', sameOrigin, authenticated, async (request, response) => {
    try {
      const config = parseAppConfig(request.body?.config)
      const expectedVersion = request.body?.expectedVersion
      if (expectedVersion !== null && !Number.isInteger(expectedVersion)) return response.status(400).json({ error: 'invalid_version' })
      response.json(await repository.saveDraft(config, expectedVersion))
    } catch (error) {
      if (error instanceof ConfigConflictError) return response.status(409).json({ error: 'version_conflict' })
      response.status(400).json({ error: 'invalid_config' })
    }
  })

  app.post('/api/admin/config/publish', sameOrigin, authenticated, async (request, response) => {
    try {
      if (!Number.isInteger(request.body?.version)) return response.status(400).json({ error: 'invalid_version' })
      const draft = await repository.getLatestDraft()
      if (!draft || draft.version !== request.body.version) return response.status(409).json({ error: 'version_conflict' })
      parsePublishedAppConfig(draft.config)
      response.json(await repository.publish(request.body.version))
    } catch (error) {
      if (error instanceof ConfigConflictError) return response.status(409).json({ error: 'version_conflict' })
      if (error && typeof error === 'object' && 'name' in error && error.name === 'ZodError') {
        return response.status(400).json({ error: 'invalid_config', details: (error as { issues?: unknown }).issues })
      }
      throw error
    }
  })

  app.post('/api/admin/translations', sameOrigin, authenticated, async (request, response) => {
    try {
      const input = parseTreatmentTranslationInput(request.body)
      response.json(await translationProvider.translate(input))
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') return response.status(400).json({ error: 'invalid_translation_input' })
      response.status(502).json({ error: 'translation_unavailable' })
    }
  })

  app.delete('/api/admin/session', sameOrigin, authenticated, async (_request, response) => {
    await repository.deleteSession(response.locals.tokenHash)
    response.clearCookie(COOKIE_NAME, { path: '/' }).status(204).end()
  })

  const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } })
  const imageUploadSingle = (request: Request, response: Response, next: NextFunction) => {
    imageUpload.single('image')(request, response, error => {
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return response.status(400).json({ error: 'image_too_large' })
      }
      next(error)
    })
  }
  app.post('/api/admin/assets', originAllowed, authenticated, imageUploadSingle, async (request, response) => {
    if (!request.file) return response.status(400).json({ error: 'image_required' })
    if (!isAssetPurpose(request.body?.purpose)) return response.status(400).json({ error: 'invalid_asset_purpose' })
    if (!uploadAsset) return response.status(503).json({ error: 'storage_unavailable' })
    try {
      response.status(201).json(await uploadAsset(request.file, request.body.purpose))
    } catch (error) {
      const message = error instanceof Error ? error.message : 'upload_failed'
      if (message === 'unsupported_image_type' || message === 'image_too_large' || message === 'invalid_asset_purpose') {
        return response.status(400).json({ error: message })
      }
      response.status(500).json({ error: 'upload_failed' })
    }
  })

  return app
}
