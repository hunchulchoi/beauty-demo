import { z } from 'zod'

const boundedText = (maximum: number) => z.string().min(1).refine(value => [...value].length <= maximum)

export const consultationSummarySchema = z.object({
  headline: boundedText(80),
  body: boundedText(320),
  staffNote: boundedText(200),
}).strict()

const consultationReceiptSchema = z.object({
  id: z.string().min(1),
  consultationNumber: z.string().regex(/^EC-[0-9A-HJKMNP-TV-Z]{6}$/),
  summary: consultationSummarySchema,
  summarySource: z.enum(['remote', 'fallback']),
}).strict()

export type ConsultationSummary = z.infer<typeof consultationSummarySchema>
export type ConsultationReceipt = z.infer<typeof consultationReceiptSchema>

export const parseConsultationReceipt = (value: unknown): ConsultationReceipt => consultationReceiptSchema.parse(value)
