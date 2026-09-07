import type { ConsultationReceipt } from './shared/consultation-receipt.js'

export type Locale = 'ko' | 'en' | 'ja' | 'zh'

export type LocalizedText = Record<Locale, string>

export type Screen = 'welcome' | 'language' | 'survey' | 'results' | 'catalog' | 'handoff'

export type SurveyChoice = {
  id: string
  label: LocalizedText
  caption: LocalizedText
  tags: string[]
  tone: 'stone' | 'rose' | 'sage' | 'bronze'
}

export type SurveyStep = {
  id: string
  condition?: { stepId: string; choiceIds: string[] }
  eyebrow: LocalizedText
  title: LocalizedText
  description: LocalizedText
  choices: SurveyChoice[]
}

export type TreatmentCategory = 'lifting' | 'skin' | 'contour' | 'body'

export type PricePackage = {
  label: LocalizedText
  price: string
}

export type TreatmentGalleryImage = {
  id: string
  image: string
  alt: LocalizedText
}

export type TreatmentVideo = {
  id: string
  provider: 'youtube' | 'vimeo'
  url: string
  title: LocalizedText
}

export type BeforeAfterSet = {
  id: string
  beforeImage: string
  afterImage: string
  caption: LocalizedText
  disclaimer: LocalizedText
  consentConfirmed: boolean
}

export type Treatment = {
  id: string
  visible: boolean
  category: TreatmentCategory
  name: LocalizedText
  subtitle: LocalizedText
  description: LocalizedText
  benefits: LocalizedText[]
  candidate: LocalizedText
  duration: LocalizedText
  downtime: LocalizedText
  pain: LocalizedText
  prices: PricePackage[]
  tags: string[]
  order: number
  image: string
  gallery: TreatmentGalleryImage[]
  videos: TreatmentVideo[]
  beforeAfter: BeforeAfterSet[]
}

export type Answers = Partial<Record<SurveyStep['id'], string[]>>

export type AppProgress = {
  version: 2
  locale: Locale
  screen: Screen
  stepIndex: number
  answers: Answers
  receipt?: ConsultationReceipt
  selectedTreatmentId?: string
}
