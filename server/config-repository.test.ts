import { describe, expect, it } from 'vitest'
import { defaultAppConfig } from '../src/shared/app-config'
import { ConfigConflictError, ConfigRepository, type QueryAdapter } from './config-repository'

class FakeDb implements QueryAdapter {
  statements: string[] = []
  constructor(private readonly results: { rows: unknown[]; rowCount?: number }[]) {}
  async query<T>(text: string): Promise<{ rows: T[]; rowCount: number }> {
    this.statements.push(text)
    const result = this.results.shift() ?? { rows: [], rowCount: 0 }
    return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
  }
}

describe('ConfigRepository', () => {
  it('returns the newest published configuration', async () => {
    const db = new FakeDb([{ rows: [{ version: 3, status: 'published', config: defaultAppConfig }] }])
    const stored = await new ConfigRepository(db).getPublished()
    expect(stored?.version).toBe(3)
    expect(db.statements[0]).toContain("status = 'published'")
  })

  it('rejects saving over a newer version', async () => {
    const db = new FakeDb([
      { rows: [] },
      { rows: [] },
      { rows: [{ version: 4 }] },
      { rows: [] },
    ])
    await expect(new ConfigRepository(db).saveDraft(defaultAppConfig, 3)).rejects.toBeInstanceOf(ConfigConflictError)
    expect(db.statements.at(-1)).toContain('ROLLBACK')
  })

  it('stores only the session hash', async () => {
    const db = new FakeDb([{ rows: [], rowCount: 1 }])
    await new ConfigRepository(db).createSession('hashed-token', new Date('2030-01-01T00:00:00Z'))
    expect(db.statements[0]).toContain('token_hash')
  })

  it('rolls back publishing when a before-after set is not ready', async () => {
    const invalid = structuredClone(defaultAppConfig) as any
    invalid.treatments[0].beforeAfter = [{
      id: 'draft-set', beforeImage: '', afterImage: '',
      caption: { ko: '', en: '', ja: '', zh: '' }, disclaimer: { ko: '', en: '', ja: '', zh: '' }, consentConfirmed: false,
    }]
    const db = new FakeDb([
      { rows: [] },
      { rows: [{ version: 7, status: 'draft', config: invalid }] },
    ])

    await expect(new ConfigRepository(db).publish(7)).rejects.toHaveProperty('name', 'ZodError')
    expect(db.statements.at(-1)).toBe('ROLLBACK')
  })
})
