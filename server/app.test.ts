import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'
import { defaultAppConfig, type AppConfig } from '../src/shared/app-config'
import { ConfigConflictError } from './config-repository'
import { createApi, type ApiRepository } from './app'
import type { AdminSession, StoredConfig } from './types'

class FakeRepository implements ApiRepository {
  published: StoredConfig | null = null
  draft: StoredConfig | null = null
  session: AdminSession | null = null

  async getPublished() { return this.published }
  async getLatestDraft() { return this.draft }
  async saveDraft(config: AppConfig, expectedVersion: number | null) {
    const current = this.draft?.version ?? this.published?.version ?? null
    if (current !== expectedVersion) throw new ConfigConflictError()
    this.draft = { version: (current ?? 0) + 1, status: 'draft', config }
    return this.draft
  }
  async publish(version: number) {
    if (!this.draft || this.draft.version !== version) throw new ConfigConflictError()
    this.published = { ...this.draft, status: 'published' }
    return this.published
  }
  async createSession(tokenHash: string, expiresAt: Date) { this.session = { tokenHash, expiresAt } }
  async getSession(tokenHash: string) { return this.session?.tokenHash === tokenHash ? this.session : null }
  async deleteSession() { this.session = null }
}

function setup(repository = new FakeRepository(), uploadAsset?: Parameters<typeof createApi>[0]['uploadAsset']) {
  return {
    repository,
    app: createApi({
      repository,
      adminPassword: 'correct-password',
      sessionSecret: 'a-session-secret-at-least-32-characters',
      allowedOrigin: 'https://eclat-demo.devfor.link',
      now: () => new Date('2030-01-01T00:00:00Z'),
      uploadAsset,
    }),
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

  it('returns 409 for stale saves and rejects cross-origin mutations', async () => {
    const { app, repository } = setup()
    repository.draft = { version: 2, status: 'draft', config: defaultAppConfig }
    const agent = request.agent(app)
    const login = await agent.post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    expect((await agent.put('/api/admin/config').set('Cookie', cookie).send({ config: defaultAppConfig, expectedVersion: 1 })).status).toBe(409)
    expect((await agent.put('/api/admin/config').set('Cookie', cookie).set('Origin', 'https://evil.example').send({ config: defaultAppConfig, expectedVersion: 2 })).status).toBe(403)
  })

  it('protects image uploads and returns persisted asset metadata', async () => {
    const uploadAsset = vi.fn().mockResolvedValue({ id: 'asset-1', publicUrl: 'https://s3.example/image.webp' })
    const { app } = setup(new FakeRepository(), uploadAsset)
    expect((await request(app).post('/api/admin/assets').attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })).status).toBe(401)
    const login = await request(app).post('/api/admin/session').send({ password: 'correct-password' })
    const cookie = login.headers['set-cookie'][0].split(';')[0]
    const response = await request(app).post('/api/admin/assets').set('Cookie', cookie).attach('image', Buffer.from('image'), { filename: 'image.webp', contentType: 'image/webp' })
    expect(response.status).toBe(201)
    expect(response.body.publicUrl).toBe('https://s3.example/image.webp')
  })
})
