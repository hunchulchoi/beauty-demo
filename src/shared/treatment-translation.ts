import { z } from 'zod'

const inputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().min(1).max(240),
  description: z.string().trim().min(1).max(2000),
  benefits: z.array(z.string().trim().min(1).max(240)).min(1).max(12),
  candidate: z.string().trim().min(1).max(1000),
  packageLabels: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
}).strict()

const translatedContentSchema = z.object({
  name: z.string().trim().min(1).max(240),
  subtitle: z.string().trim().min(1).max(480),
  description: z.string().trim().min(1).max(4000),
  benefits: z.array(z.string().trim().min(1).max(480)).min(1).max(12),
  candidate: z.string().trim().min(1).max(2000),
  packageLabels: z.array(z.string().trim().min(1).max(240)).min(1).max(20),
}).strict()

const translationSchema = z.object({ en: translatedContentSchema, ja: translatedContentSchema, zh: translatedContentSchema }).strict()

export type TreatmentTranslationInput = z.infer<typeof inputSchema>
export type TranslatedTreatmentContent = z.infer<typeof translatedContentSchema>
export type TreatmentTranslation = z.infer<typeof translationSchema>

export const parseTreatmentTranslationInput = (value: unknown): TreatmentTranslationInput => inputSchema.parse(value)
export const parseTreatmentTranslation = (value: unknown): TreatmentTranslation => translationSchema.parse(value)
