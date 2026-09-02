import { randomUUID } from 'node:crypto'
import type { SelectionStatistics, SelectionSubmission, StatisticsRange } from '../src/shared/selection-analytics.js'
import type { QueryResult } from './config-repository.js'

export type SelectionQueryAdapter = { query<T = unknown>(text: string, params?: unknown[]): Promise<QueryResult<T>> }
type CountRow = { count: string | number }
type RankedRow = CountRow & { id: string }
type ChoiceRow = RankedRow & { step: 'concern' | 'goal' }
type CombinationRow = CountRow & { choice_id: string; treatment_id: string }
type TimelineRow = CountRow & { date: string | Date }

const number = (value: string | number) => Number(value)
const percentage = (count: number, total: number) => total ? Math.round(count / total * 10_000) / 100 : 0

function rangeStart(range: StatisticsRange, now: Date): Date | null {
  if (range === 'all') return null
  return new Date(now.getTime() - (range === '7d' ? 7 : 30) * 24 * 60 * 60_000)
}

export class SelectionRepository {
  constructor(private readonly db: SelectionQueryAdapter) {}

  async upsert(submission: SelectionSubmission, now: Date): Promise<{ id: string; created: boolean }> {
    const result = await this.db.query<{ id: string; created: boolean }>(`
      INSERT INTO eclat.consultation_selections
        (id, submission_key, config_version, locale, answers, treatment_id, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $7)
      ON CONFLICT (submission_key) DO UPDATE SET
        config_version = EXCLUDED.config_version,
        locale = EXCLUDED.locale,
        answers = EXCLUDED.answers,
        treatment_id = EXCLUDED.treatment_id,
        updated_at = EXCLUDED.updated_at
      RETURNING id, (xmax = 0) AS created
    `, [randomUUID(), submission.submissionKey, submission.configVersion, submission.locale, JSON.stringify(submission.answers), submission.treatmentId, now])
    const row = result.rows[0]
    if (!row) throw new Error('selection_not_saved')
    return { id: row.id, created: Boolean(row.created) }
  }

  async getStatistics(range: StatisticsRange, now: Date): Promise<SelectionStatistics> {
    const start = rangeStart(range, now)
    const where = start ? 'WHERE created_at >= $1' : ''
    const params = start ? [start] : []
    const [totalResult, treatmentResult, choiceResult, combinationResult, timelineResult] = await Promise.all([
      this.db.query<CountRow>(`SELECT count(*) AS count FROM eclat.consultation_selections ${where}`, params),
      this.db.query<RankedRow>(`SELECT treatment_id AS id, count(*) AS count FROM eclat.consultation_selections ${where} GROUP BY treatment_id ORDER BY count(*) DESC, treatment_id`, params),
      this.db.query<ChoiceRow>(`
        SELECT answer.step, choice.id, count(*) AS count
        FROM eclat.consultation_selections selection
        CROSS JOIN LATERAL jsonb_each(selection.answers) AS answer(step, ids)
        CROSS JOIN LATERAL jsonb_array_elements_text(answer.ids) AS choice(id)
        ${start ? 'WHERE selection.created_at >= $1' : ''}
        GROUP BY answer.step, choice.id ORDER BY answer.step, count(*) DESC, choice.id
      `, params),
      this.db.query<CombinationRow>(`
        SELECT choice.id AS choice_id, selection.treatment_id, count(*) AS count
        FROM eclat.consultation_selections selection
        CROSS JOIN LATERAL jsonb_each(selection.answers) AS answer(step, ids)
        CROSS JOIN LATERAL jsonb_array_elements_text(answer.ids) AS choice(id)
        ${start ? 'WHERE selection.created_at >= $1' : ''}
        GROUP BY choice.id, selection.treatment_id ORDER BY count(*) DESC, choice.id, selection.treatment_id
      `, params),
      this.db.query<TimelineRow>(`SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, count(*) AS count FROM eclat.consultation_selections ${where} GROUP BY 1 ORDER BY 1`, params),
    ])
    const total = number(totalResult.rows[0]?.count ?? 0)
    const counted = (row: RankedRow) => ({ id: row.id, count: number(row.count), percentage: percentage(number(row.count), total) })
    const treatments = treatmentResult.rows.map(counted)
    return {
      total,
      topTreatment: treatments[0] ?? null,
      treatments,
      choices: {
        concern: choiceResult.rows.filter(row => row.step === 'concern').map(counted),
        goal: choiceResult.rows.filter(row => row.step === 'goal').map(counted),
      },
      combinations: combinationResult.rows.map(row => ({ choiceId: row.choice_id, treatmentId: row.treatment_id, count: number(row.count) })),
      timeline: timelineResult.rows.map(row => ({ date: row.date instanceof Date ? row.date.toISOString().slice(0, 10) : row.date, count: number(row.count) })),
    }
  }

  async deleteExpired(now: Date): Promise<number> {
    const cutoff = new Date(now)
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1)
    const result = await this.db.query('DELETE FROM eclat.consultation_selections WHERE created_at < $1', [cutoff])
    return result.rowCount ?? 0
  }
}
