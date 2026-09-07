import { z } from 'zod'
import type { Answers, Locale } from '../types.js'

const uniqueNonEmptyIds = z.array(z.string().min(1)).min(1).refine(ids => new Set(ids).size === ids.length)
const submissionSchema = z.object({
  submissionKey: z.uuid(),
  configVersion: z.number().int().nonnegative(),
  locale: z.enum(['ko', 'en', 'ja', 'zh']),
  answers: z.record(z.string().min(1), uniqueNonEmptyIds).refine(value => Object.keys(value).length > 0),
  treatmentId: z.string().min(1),
}).strict()

export type SelectionSubmission = {
  submissionKey: string
  configVersion: number
  locale: Locale
  answers: Answers
  treatmentId: string
}

export type StatisticsRange = '7d' | '30d' | 'all'
export type CountedStat = { id: string; count: number; percentage: number }
export type SelectionStatistics = {
  total: number
  topTreatment: CountedStat | null
  treatments: CountedStat[]
  choices: Record<string, CountedStat[]>
  combinations: Array<{ choiceId: string; treatmentId: string; count: number }>
  timeline: Array<{ date: string; count: number }>
}

export const parseSelectionSubmission = (value: unknown): SelectionSubmission => submissionSchema.parse(value) as SelectionSubmission
