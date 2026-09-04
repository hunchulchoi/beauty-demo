import { z } from 'zod'
import { surveySteps } from '../data/content.js'
import { treatments } from '../data/treatments.js'
import type { SurveyStep, Treatment } from '../types.js'
import { parseTreatmentVideoUrl } from './video-url.js'

const localizedTextSchema = z.object({
  ko: z.string().trim().min(1),
  en: z.string().trim().min(1),
  ja: z.string().trim().min(1),
  zh: z.string().trim().min(1),
})

const localizedDraftTextSchema = z.object({
  ko: z.string(),
  en: z.string(),
  ja: z.string(),
  zh: z.string(),
})

function isAllowedImageUrl(value: string): boolean {
  if (/[\u0000-\u001F\u007F]/.test(value)) return false
  if (value.includes('\\')) return false
  if (/^\/(?!\/)/.test(value)) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname.length > 0
  } catch {
    return false
  }
}

const imageUrlSchema = z.string().trim().refine(isAllowedImageUrl, { message: 'Image must be a site-relative path or HTTPS URL' })
const draftImageUrlSchema = z.string().trim().refine(value => value === '' || isAllowedImageUrl(value), { message: 'Image must be empty, a site-relative path, or an HTTPS URL' })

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

const galleryImageSchema = z.object({
  id: z.string().trim().min(1),
  image: imageUrlSchema,
  alt: localizedTextSchema,
})

const videoSchema = z.object({
  id: z.string().trim().min(1),
  provider: z.enum(['youtube', 'vimeo']),
  url: z.string().trim().min(1),
  title: localizedTextSchema,
}).superRefine((video, context) => {
  try {
    const parsed = parseTreatmentVideoUrl(video.url)
    if (parsed.provider !== video.provider) {
      context.addIssue({ code: 'custom', path: ['provider'], message: 'Video provider must match URL' })
    }
  } catch {
    context.addIssue({ code: 'custom', path: ['url'], message: 'unsupported_video_url' })
  }
}).transform(video => ({
  ...video,
  url: parseTreatmentVideoUrl(video.url).canonicalUrl,
}))

const beforeAfterDraftSchema = z.object({
  id: z.string().trim().min(1),
  beforeImage: draftImageUrlSchema,
  afterImage: draftImageUrlSchema,
  caption: localizedDraftTextSchema,
  disclaimer: localizedDraftTextSchema,
  consentConfirmed: z.boolean().default(false),
})

const beforeAfterPublishedSchema = beforeAfterDraftSchema.extend({
  beforeImage: imageUrlSchema,
  afterImage: imageUrlSchema,
  caption: localizedTextSchema,
  disclaimer: localizedTextSchema,
  consentConfirmed: z.literal(true),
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
  image: imageUrlSchema,
  gallery: z.array(galleryImageSchema).max(10).default([]),
  videos: z.array(videoSchema).max(5).default([]),
  beforeAfter: z.array(beforeAfterDraftSchema).max(10).default([]),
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
  for (const [index, treatment] of config.treatments.entries()) {
    for (const [field, items] of [['gallery', treatment.gallery], ['videos', treatment.videos], ['beforeAfter', treatment.beforeAfter]] as const) {
      const ids = items.map(item => item.id)
      if (new Set(ids).size !== ids.length) {
        context.addIssue({ code: 'custom', path: ['treatments', index, field], message: `${field} IDs must be unique` })
      }
    }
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

export function parsePublishedAppConfig(value: unknown): AppConfig {
  const config = parseAppConfig(value)
  config.treatments.forEach((treatment, treatmentIndex) => {
    treatment.beforeAfter.forEach((set, setIndex) => {
      const result = beforeAfterPublishedSchema.safeParse(set)
      if (!result.success) {
        throw new z.ZodError(result.error.issues.map(issue => ({
          ...issue,
          path: ['treatments', treatmentIndex, 'beforeAfter', setIndex, ...issue.path],
        })))
      }
    })
  })
  return config
}
