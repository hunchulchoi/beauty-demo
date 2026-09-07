import { parseTreatmentVideoUrl } from './video-url.js'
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

const draftTextSchema = z.object({ ko: z.string(), en: z.string(), ja: z.string(), zh: z.string() })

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
  label: draftTextSchema,
  caption: draftTextSchema,
  tags: z.array(z.string()),
  tone: z.enum(['stone', 'rose', 'sage', 'bronze']),
})

const surveyStepSchema = z.object({
  id: z.string().trim().min(1),
  condition: z.object({ stepId: z.string(), choiceIds: z.array(z.string()) }).optional(),
  eyebrow: draftTextSchema,
  title: draftTextSchema,
  description: draftTextSchema,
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
  caption: draftTextSchema,
  disclaimer: draftTextSchema,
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
  schemaVersion: z.literal(2),
  surveySteps: z.array(surveyStepSchema).min(1),
  treatments: z.array(treatmentSchema).min(3),
  recommendations: z.record(z.string(), z.array(z.string())),
  recommendationGroups: z.record(z.string(), z.object({ name: z.string() })),
  choiceGroups: z.record(z.string(), z.string()),
  layout: z.record(z.string(), z.object({ x: z.number().finite(), y: z.number().finite() })).default({}),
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
  if (new Set(config.surveySteps.map(s => s.id)).size !== config.surveySteps.length) {
    context.addIssue({ code: 'custom', path: ['surveySteps'], message: 'Question IDs must be unique' })
  }
  for (const [choice, group] of Object.entries(config.choiceGroups)) {
    if (!choiceIds.includes(choice) || !Object.hasOwn(config.recommendationGroups, group)) context.addIssue({ code: 'custom', path: ['choiceGroups', choice], message: 'Invalid group connection' })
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
    if (!Object.hasOwn(config.recommendationGroups, choiceId) || new Set(rankedIds).size !== rankedIds.length || rankedIds.some(id => !treatmentIdSet.has(id))) {
      context.addIssue({ code: 'custom', path: ['recommendations', choiceId], message: 'Recommendation contains invalid references' })
    }
  }
})

export type RecommendationMap = Record<string, string[]>
export type AppConfig = {
  schemaVersion: 2
  surveySteps: SurveyStep[]
  treatments: Treatment[]
  recommendations: RecommendationMap
  recommendationGroups: Record<string, { name: string }>
  choiceGroups: Record<string, string>
  layout: Record<string, { x: number; y: number }>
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
  schemaVersion: 2,
  surveySteps,
  treatments: treatments.map(item => ({ ...item, visible: true })),
  recommendations: initialRecommendations(),
  recommendationGroups: Object.fromEntries(surveySteps.flatMap(s => s.choices.map(c => [c.id, { name: `${c.label.ko} 추천` }]))),
  choiceGroups: Object.fromEntries(surveySteps.flatMap(s => s.choices.map(c => [c.id, c.id]))),
  layout: {},
  globalOrder: [...treatments].sort((a, b) => a.order - b.order).map(item => item.id),
}

export function publishIssues(config: AppConfig): string[] {
  const issues: string[] = []
  if (!config.treatments.some(t => t.visible)) issues.push('고객에게 표시할 시술을 최소 1개 유지해 주세요.')
  for (const treatment of config.treatments) {
    if (treatment.beforeAfter.some(set => !beforeAfterPublishedSchema.safeParse(set).success)) issues.push(`${treatment.name.ko}: Before & After 이미지·다국어 설명·사용 동의를 확인해 주세요.`)
  }
  const complete = (text: Record<string, string>) => Object.values(text).every(v => v.trim())
  config.surveySteps.forEach((step, index) => {
    const name = step.title.ko || `${index + 1}번째 질문`
    if (![step.title, step.description, step.eyebrow].every(complete) || step.choices.some(c => !complete(c.label) || !complete(c.caption))) issues.push(`${name}: 모든 언어의 질문과 선택지를 입력해 주세요.`)
    if (step.condition) {
      const parent = config.surveySteps.slice(0, index).find(s => s.id === step.condition!.stepId)
      if (!parent || !step.condition.choiceIds.length || new Set(step.condition.choiceIds).size !== step.condition.choiceIds.length || step.condition.choiceIds.some(id => !parent.choices.some(c => c.id === id))) issues.push(`${name}: 앞선 질문의 표시 조건을 연결해 주세요.`)
    }
  })
  if (Object.values(config.recommendationGroups).some(g => !g.name.trim())) issues.push('추천 그룹 이름을 입력해 주세요.')
  return issues
}

export function parseAppConfig(value: unknown, options: { draft?: boolean } = {}): AppConfig {
  let input = value
  if (input && typeof input === 'object' && 'schemaVersion' in input && input.schemaVersion === 1) {
    const old = input as unknown as { surveySteps: SurveyStep[]; recommendations: RecommendationMap }
    input = { ...old, schemaVersion: 2,
      recommendationGroups: Object.fromEntries(Object.keys(old.recommendations).map(id => [id, { name: `${old.surveySteps.flatMap(s => s.choices).find(c => c.id === id)?.label.ko ?? id} 추천` }])),
      choiceGroups: Object.fromEntries(Object.keys(old.recommendations).map(id => [id, id])), layout: {} }
  }
  const config = appConfigSchema.parse(input) as AppConfig
  if (!options.draft) {
    const issues = publishIssues(config)
    if (issues.length) throw new Error(issues.join('\n'))
  }
  return config
}

export const parsePublishedAppConfig = (value: unknown): AppConfig => parseAppConfig(value)
