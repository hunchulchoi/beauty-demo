import { describe, expect, it, vi } from 'vitest'
import type { SelectionSubmission } from '../src/shared/selection-analytics'
import { migrate } from './migrate'
import { SelectionRepository, type SelectionQueryAdapter } from './selection-repository'

const submission: SelectionSubmission = {
  submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 3, locale: 'ko',
  answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime',
}

class FakeDb implements SelectionQueryAdapter {
  statements: Array<{ text: string; params?: unknown[] }> = []
  constructor(private readonly results: Array<{ rows: unknown[]; rowCount?: number }>) {}
  async query<T>(text: string, params?: unknown[]) {
    this.statements.push({ text, params })
    const result = this.results.shift() ?? { rows: [], rowCount: 0 }
    return { rows: result.rows as T[], rowCount: result.rowCount ?? result.rows.length }
  }
}

describe('SelectionRepository', () => {
  it('migrates an indexed table without personal information columns', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [], rowCount: 0 })
    await migrate({ query })
    const sql = query.mock.calls.map(([text]) => text).join('\n')
    expect(sql).toContain('eclat.consultation_selections')
    expect(sql).toContain('submission_key UUID NOT NULL UNIQUE')
    expect(sql).not.toMatch(/phone|ip_address/i)
  })

  it('upserts one row for the same consultation key', async () => {
    const db = new FakeDb([{ rows: [{ id: 'event-1', created: false }] }])
    const result = await new SelectionRepository(db).upsert(submission, new Date('2026-09-02T00:00:00Z'))
    expect(result).toEqual({ id: 'event-1', created: false })
    expect(db.statements[0].text).toContain('ON CONFLICT (submission_key) DO UPDATE')
    expect(db.statements[0].params).not.toContain(expect.stringMatching(/name|phone/i))
  })

  it('returns aggregate statistics without raw submission keys', async () => {
    const db = new FakeDb([
      { rows: [{ count: '4' }] },
      { rows: [{ id: 'ultherapy-prime', count: '3' }, { id: 'thermage-flx', count: '1' }] },
      { rows: [{ step: 'concern', id: 'lifting', count: '4' }, { step: 'goal', id: 'firm', count: '3' }] },
      { rows: [{ choice_id: 'lifting', treatment_id: 'ultherapy-prime', count: '3' }] },
      { rows: [{ date: '2026-09-02', count: '4' }] },
    ])
    const statistics = await new SelectionRepository(db).getStatistics('30d', new Date('2026-09-02T12:00:00Z'))
    expect(statistics.total).toBe(4)
    expect(statistics.topTreatment).toEqual({ id: 'ultherapy-prime', count: 3, percentage: 75 })
    expect(statistics.choices.goal[0]).toEqual({ id: 'firm', count: 3, percentage: 75 })
    expect(JSON.stringify(statistics)).not.toContain('submissionKey')
    expect(db.statements[0].params).toEqual([new Date('2026-08-03T12:00:00Z')])
  })

  it('deletes rows older than twelve months', async () => {
    const db = new FakeDb([{ rows: [], rowCount: 2 }])
    expect(await new SelectionRepository(db).deleteExpired(new Date('2026-09-02T00:00:00Z'))).toBe(2)
    expect(db.statements[0].params).toEqual([new Date('2025-09-02T00:00:00Z')])
  })
})
