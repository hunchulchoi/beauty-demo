import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { defaultAppConfig, parsePublishedAppConfig, type AppConfig } from '../src/shared/app-config'
import type { SelectionStatistics, SelectionSubmission, StatisticsRange } from '../src/shared/selection-analytics'
import { ConfigConflictError } from './config-repository'
import { createApi, type ApiRepository } from './app'
import type { ConsultationSummaryInput, SummaryGenerationResult } from './consultation-summary'
import type { AdminSession, StoredConfig } from './types'
import type { TreatmentTranslationInput, TreatmentTranslation } from '../src/shared/treatment-translation'

class FakeRepository implements ApiRepository {
  published: StoredConfig | null = null
  draft: StoredConfig | null = null
  session: AdminSession | null = null

  async getPublished() { return this.published }
  async getVersion(version: number) { return this.published?.version === version ? this.published : null }
  async getLatestDraft() { return this.draft }
  async saveDraft(config: AppConfig, expectedVersion: number | null) {
    const current = this.draft?.version ?? this.published?.version ?? null
    if (current !== expectedVersion) throw new ConfigConflictError()
    this.draft = { version: (current ?? 0) + 1, status: 'draft', config }
    return this.draft
  }
  async publish(version: number) {
    if (!this.draft || this.draft.version !== version) throw new ConfigConflictError()
    parsePublishedAppConfig(this.draft.config)
    this.published = { ...this.draft, status: 'published' }
    return this.published
  }
  async createSession(tokenHash: string, expiresAt: Date) { this.session = { tokenHash, expiresAt } }
  async getSession(tokenHash: string) { return this.session?.tokenHash === tokenHash ? this.session : null }
  async deleteSession() { this.session = null }
}

const statistics: SelectionStatistics = {
  total: 1,
  topTreatment: { id: 'ultherapy-prime', count: 1, percentage: 100 },
  treatments: [{ id: 'ultherapy-prime', count: 1, percentage: 100 }],
  choices: { concern: [{ id: 'lifting', count: 1, percentage: 100 }], goal: [{ id: 'firm', count: 1, percentage: 100 }] },
  combinations: [{ choiceId: 'lifting', treatmentId: 'ultherapy-prime', count: 1 }],
  timeline: [{ date: '2030-01-01', count: 1 }],
}

class FakeSelectionRepository {
  submissions: SelectionSubmission[] = []
  async upsert(submission: SelectionSubmission) {
    const created = !this.submissions.some(item => item.submissionKey === submission.submissionKey)
    const index = this.submissions.findIndex(item => item.submissionKey === submission.submissionKey)
    if (index < 0) this.submissions.push(submission); else this.submissions[index] = submission
    return { id: 'selection-1', created }
  }
  async getStatistics(_range: StatisticsRange) { return statistics }
}

class FakeSummaryProvider {
  inputs: ConsultationSummaryInput[] = []
  async generate(input: ConsultationSummaryInput): Promise<SummaryGenerationResult> {
    this.inputs.push(input)
    return { source: 'remote', summary: { headline: '상담 준비 완료', body: `${input.treatment.name} 상담 요약`, staffNote: '의료진과 확인해 주세요.' } }
  }
}

class FakeTranslationProvider {
  inputs: TreatmentTranslationInput[] = []
  async translate(input: TreatmentTranslationInput): Promise<TreatmentTranslation> {
    this.inputs.push(input)
    const translated = { name: 'Translated', subtitle: 'Subtitle', description: 'Description', benefits: ['Benefit'], candidate: 'Candidate', packageLabels: ['Package'] }
    return { en: translated, ja: translated, zh: translated }
  }
}

function setup(repository = new FakeRepository(), uploadAsset?: Parameters<typeof createApi>[0]['uploadAsset'], selectionRepository = new FakeSelectionRepository(), summaryProvider = new FakeSummaryProvider(), translationProvider = new FakeTranslationProvider()) {
  return {
    repository,
    app: createApi({
      repository,
      adminPassword: 'correct-password',
      sessionSecret: 'a-session-secret-at-least-32-characters',
      allowedOrigin: 'https://eclat-demo.devfor.link',
      selectionRepository,
      summaryProvider,
      translationProvider,
      consultationNumberSecret: 'c'.repeat(32),
      now: () => new Date('2030-01-01T00:00:00Z'),
      uploadAsset,
    }),
    selectionRepository,
    summaryProvider,
    translationProvider,
  }
}

describe('configuration API', () => {
  it('reports health and serves bundled config when nothing is published', async () => {
    const { app } = setup()
    expect((await request(app).get('/api/health')).status).toBe(200)
    const response = await request(app).get('/api/public/config')
    expect(response.status).toBe(200)
    expect(response.body.source).toBe('default')
    expect(response.body.config.schemaVersion).toBe(1)
  })

  it('rejects unauthenticated admin access and invalid login', async () => {
    const { app } = setup()
    expect((await request(app).get('/api/admin/config')).status).toBe(401)
    expect((await request(app).post('/api/admin/session').send({ password: 'wrong' })).status).toBe(401)
  })

  it('does not return an older draft as active when a newer version is published', async () => {
    const { app, repository } = setup()
    repository.draft = { version: 2, status: 'draft', config: defaultAppConfig }
    repository.published = { version: 3, status: 'published', config: defaultAppConfig }
    const agent = request.agent(app)
    const login = await agent.post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const response = await agent.get('/api/admin/config').set('Cookie', cookie)

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ draft: null, published: expect.objectContaining({ version: 3, status: 'published' }) })
  })

  it('logs in with a secure cookie, saves, publishes, and logs out', async () => {
    const { app, repository } = setup()
    const agent = request.agent(app)
    const login = await agent.post('/api/admin/session').send({ password: 'correct-password' })
    expect(login.status).toBe(204)
    expect(login.headers['set-cookie'][0]).toContain('HttpOnly')
    expect(login.headers['set-cookie'][0]).toContain('SameSite=Strict')
    expect(login.headers['set-cookie'][0]).toContain('Secure')

    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const saved = await agent.put('/api/admin/config').set('Cookie', cookie).send({ config: defaultAppConfig, expectedVersion: null })
    expect(saved.status).toBe(200)
    expect(saved.body.version).toBe(1)
    const published = await agent.post('/api/admin/config/publish').set('Cookie', cookie).send({ version: 1 })
    expect(published.status).toBe(200)
    expect(repository.published?.status).toBe('published')
    expect((await agent.delete('/api/admin/session').set('Cookie', cookie)).status).toBe(204)
  })

  it('rejects publishing an incomplete or unconsented before-after draft', async () => {
    const { app, repository } = setup()
    const draft = structuredClone(defaultAppConfig) as any
    draft.treatments[0].beforeAfter = [{
      id: 'draft-set', beforeImage: '/before.jpg', afterImage: '/after.jpg',
      caption: { ko: '전', en: '', ja: '前', zh: '前' },
      disclaimer: { ko: '조건', en: 'Conditions', ja: '条件', zh: '条件' }, consentConfirmed: false,
    }]
    repository.draft = { version: 1, status: 'draft', config: draft }
    const agent = request.agent(app)
    const login = await agent.post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const response = await agent.post('/api/admin/config/publish').set('Cookie', cookie).send({ version: 1 })

    expect(response.status).toBe(400)
    expect(response.body).toEqual(expect.objectContaining({ error: 'invalid_config' }))
    expect(response.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: expect.arrayContaining(['beforeAfter', 0, 'consentConfirmed']) })]))
    expect(repository.published).toBeNull()
  })

  it('returns 409 for stale saves and rejects cross-origin mutations', async () => {
    const { app, repository } = setup()
    repository.draft = { version: 2, status: 'draft', config: defaultAppConfig }
    const agent = request.agent(app)
    const login = await agent.post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    expect((await agent.put('/api/admin/config').set('Cookie', cookie).send({ config: defaultAppConfig, expectedVersion: 1 })).status).toBe(409)
    expect((await agent.put('/api/admin/config').set('Cookie', cookie).set('Origin', 'https://evil.example').send({ config: defaultAppConfig, expectedVersion: 2 })).status).toBe(403)
  })

  it.each(['cover', 'gallery', 'before', 'after'] as const)('protects %s image uploads and returns persisted asset metadata', async purpose => {
    const uploadAsset = vi.fn().mockResolvedValue({ id: 'asset-1', publicUrl: 'https://s3.example/image.webp' })
    const { app } = setup(new FakeRepository(), uploadAsset)
    expect((await request(app).post('/api/admin/assets').attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })).status).toBe(401)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const response = await request(app).post('/api/admin/assets').set('Cookie', cookie).field('purpose', purpose).attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })
    expect(response.status).toBe(201)
    expect(response.body.publicUrl).toBe('https://s3.example/image.webp')
    expect(uploadAsset).toHaveBeenCalledWith(expect.objectContaining({ mimetype: 'image/webp' }), purpose)
  })

  it.each([undefined, 'avatar'])('rejects a missing or unknown image upload purpose', async purpose => {
    const uploadAsset = vi.fn()
    const { app } = setup(new FakeRepository(), uploadAsset)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const requestBuilder = request(app).post('/api/admin/assets').set('Cookie', cookie)
    if (purpose) requestBuilder.field('purpose', purpose)

    const response = await requestBuilder.attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_asset_purpose' })
    expect(uploadAsset).not.toHaveBeenCalled()
  })

  it('validates the image purpose before reporting unavailable storage', async () => {
    const { app } = setup()
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const response = await request(app).post('/api/admin/assets').set('Cookie', cookie).field('purpose', 'avatar').attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'invalid_asset_purpose' })
  })

  it('rejects an oversized multipart image with the API upload error shape', async () => {
    const uploadAsset = vi.fn()
    const { app } = setup(new FakeRepository(), uploadAsset)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const response = await request(app)
      .post('/api/admin/assets')
      .set('Cookie', cookie)
      .field('purpose', 'gallery')
      .attach('image', Buffer.alloc(10 * 1024 * 1024 + 1), { filename: 'too-large.webp', contentType: 'image/webp' })

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: 'image_too_large' })
    expect(uploadAsset).not.toHaveBeenCalled()
  })

  it('returns an upload failure without a false success response when asset metadata persistence fails', async () => {
    const uploadAsset = vi.fn().mockRejectedValue(new Error('database_unavailable'))
    const { app } = setup(new FakeRepository(), uploadAsset)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]

    const response = await request(app).post('/api/admin/assets').set('Cookie', cookie).field('purpose', 'before').attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })

    expect(response.status).toBe(500)
    expect(response.body).toEqual({ error: 'upload_failed' })
  })

  it('stores a valid anonymous choice and updates duplicate submissions', async () => {
    const { app, selectionRepository, summaryProvider } = setup()
    const body = {
      submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 0, locale: 'ko',
      answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime',
    }
    const created = await request(app).post('/api/public/selections').set('Origin', 'https://eclat-demo.devfor.link').send(body)
    const updated = await request(app).post('/api/public/selections').set('Origin', 'https://eclat-demo.devfor.link').send({ ...body, treatmentId: 'thermage-flx' })
    expect(created.status).toBe(201)
    expect(updated.status).toBe(200)
    expect(selectionRepository.submissions).toHaveLength(1)
    expect(created.body).toEqual(expect.objectContaining({
      id: 'selection-1', consultationNumber: expect.stringMatching(/^EC-/), summarySource: 'remote',
      summary: expect.objectContaining({ body: expect.stringContaining('Ultherapy Prime') }),
    }))
    expect(updated.body.consultationNumber).toBe(created.body.consultationNumber)
    expect(summaryProvider.inputs[0]).toEqual(expect.objectContaining({
      locale: 'ko', concerns: ['리프팅'], goals: ['탄력 개선'], treatment: expect.objectContaining({ name: 'Ultherapy Prime' }),
    }))
    expect(JSON.stringify(summaryProvider.inputs)).not.toMatch(/submissionKey|phone|birthDate/)
  })

  it.each([{ name: '홍길동' }, { phone: '01012345678' }, { birthDate: '1990-01-01' }])('rejects personal-information fields', async extra => {
    const response = await request(setup().app).post('/api/public/selections').send({
      submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 0, locale: 'ko',
      answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime', ...extra,
    })
    expect(response.status).toBe(400)
  })

  it.each([
    { configVersion: 999 },
    { treatmentId: 'missing-treatment' },
    { answers: { concern: ['missing-choice'], goal: ['firm'] } },
  ])('rejects references absent from the matching configuration', async override => {
    const body = {
      submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 0, locale: 'ko',
      answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime', ...override,
    }
    expect((await request(setup().app).post('/api/public/selections').set('Origin', 'https://eclat-demo.devfor.link').send(body)).status).toBe(400)
  })

  it('protects aggregate statistics with the admin session', async () => {
    const { app } = setup()
    expect((await request(app).get('/api/admin/statistics?range=30d')).status).toBe(401)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const response = await request(app).get('/api/admin/statistics?range=30d').set('Cookie', cookie)
    expect(response.status).toBe(200)
    expect(response.body).toEqual(statistics)
    expect((await request(app).get('/api/admin/statistics?range=year').set('Cookie', cookie)).status).toBe(400)
  })

  it('protects treatment translation and returns provider suggestions without storing them', async () => {
    const { app, translationProvider } = setup()
    const body = { name: '울쎄라', subtitle: '탄력', description: '설명', benefits: ['효과'], candidate: '추천 대상', packageLabels: ['300샷'] }
    expect((await request(app).post('/api/admin/translations').send(body)).status).toBe(401)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const response = await request(app).post('/api/admin/translations').set('Cookie', cookie).send(body)

    expect(response.status).toBe(200)
    expect(response.body.en.name).toBe('Translated')
    expect(translationProvider.inputs).toEqual([body])
  })
})
