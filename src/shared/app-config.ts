import { z } from 'zod'
import { surveySteps } from '../data/content.js'
import { treatments } from '../data/treatments.js'
import type { SurveyStep, Treatment } from '../types.js'

const localizedTextSchema = z.object({
  ko: z.string().trim().min(1),
  en: z.string().trim().min(1),
  ja: z.string().trim().min(1),
  zh: z.string().trim().min(1),
})

const surveyChoiceSchema = z.object({
  id: z.string().trim().min(1),
  label: localizedTextSchema,
  caption: localizedTextSchema,
  tags: z.array(z.string()),
  tone: z.enum(['stone', 'rose', 'sage', 'bronze']),
})

const surveyStepSchema = z.object({
  id: z.enum(['concern', 'goal']),
  eyebrow: localizedTextSchema,
  title: localizedTextSchema,
  description: localizedTextSchema,
  choices: z.array(surveyChoiceSchema).min(1),
})

const treatmentSchema = z.object({
  id: z.string().trim().min(1),
  visible: z.boolean().default(true),
  category: z.enum(['lifting', 'skin', 'contour', 'body']),
  name: localizedTextSchema,
  subtitle: localizedTextSchema,
  description: localizedTextSchema,
  benefits: z.array(localizedTextSchema).min(1),
  candidate: localizedTextSchema,
  duration: localizedTextSchema,
  downtime: localizedTextSchema,
  pain: localizedTextSchema,
  prices: z.array(z.object({ label: localizedTextSchema, price: z.string().trim().min(1) })).min(1),
  tags: z.array(z.string()),
  order: z.number().int(),
  image: z.string().trim().min(1),
})

const appConfigSchema = z.object({
  schemaVersion: z.literal(1),
  surveySteps: z.array(surveyStepSchema).length(2),
  treatments: z.array(treatmentSchema).min(3),
  recommendations: z.record(z.string(), z.array(z.string())),
  globalOrder: z.array(z.string()).min(3),
}).superRefine((config, context) => {
  const treatmentIds = config.treatments.map(item => item.id)
  const treatmentIdSet = new Set(treatmentIds)
  const choiceIds = config.surveySteps.flatMap(step => step.choices.map(choice => choice.id))

  if (treatmentIdSet.size !== treatmentIds.length) {
    context.addIssue({ code: 'custom', path: ['treatments'], message: 'Treatment IDs must be unique' })
  }
  if (new Set(choiceIds).size !== choiceIds.length) {
    context.addIssue({ code: 'custom', path: ['surveySteps'], message: 'Choice IDs must be unique' })
  }
  if (new Set(config.globalOrder).size !== config.globalOrder.length || config.globalOrder.some(id => !treatmentIdSet.has(id))) {
    context.addIssue({ code: 'custom', path: ['globalOrder'], message: 'Global order contains invalid treatment IDs' })
  }
  for (const [choiceId, rankedIds] of Object.entries(config.recommendations)) {
    if (!choiceIds.includes(choiceId) || new Set(rankedIds).size !== rankedIds.length || rankedIds.some(id => !treatmentIdSet.has(id))) {
      context.addIssue({ code: 'custom', path: ['recommendations', choiceId], message: 'Recommendation contains invalid references' })
    }
  }
})

export type RecommendationMap = Record<string, string[]>
export type AppConfig = {
  schemaVersion: 1
  surveySteps: SurveyStep[]
  treatments: Treatment[]
  recommendations: RecommendationMap
  globalOrder: string[]
}

function initialRecommendations(): RecommendationMap {
  return Object.fromEntries(surveySteps.flatMap(step => step.choices.map(choice => [
    choice.id,
    [...treatments]
      .sort((a, b) => b.tags.filter(tag => choice.tags.includes(tag)).length - a.tags.filter(tag => choice.tags.includes(tag)).length || a.order - b.order)
      .map(item => item.id),
  ])))
}

export const defaultAppConfig: AppConfig = {
  schemaVersion: 1,
  surveySteps,
  treatments: treatments.map(item => ({ ...item, visible: true })),
  recommendations: initialRecommendations(),
  globalOrder: [...treatments].sort((a, b) => a.order - b.order).map(item => item.id),
}

export function parseAppConfig(value: unknown): AppConfig {
  return appConfigSchema.parse(value) as AppConfig
}
