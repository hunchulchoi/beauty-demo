import type { AppConfig } from '../shared/app-config'
import type { LocalizedText, PricePackage, Treatment } from '../types'

const localized = (ko: string): LocalizedText => ({ ko, en: ko, ja: ko, zh: ko })

function uniqueId(config: AppConfig, stem: string): string {
  const ids = new Set(config.treatments.map(item => item.id))
  if (!ids.has(stem)) return stem
  let suffix = 2
  while (ids.has(`${stem}-${suffix}`)) suffix += 1
  return `${stem}-${suffix}`
}

function appendTreatment(config: AppConfig, treatment: Treatment): AppConfig {
  return {
    ...config,
    treatments: [...config.treatments, treatment],
    globalOrder: [...config.globalOrder, treatment.id],
    recommendations: Object.fromEntries(Object.entries(config.recommendations).map(([choiceId, ids]) => [choiceId, [...ids, treatment.id]])),
  }
}

export function createTreatment(config: AppConfig): { config: AppConfig; treatmentId: string } {
  const treatmentId = uniqueId(config, 'treatment-new')
  const treatment: Treatment = {
    id: treatmentId,
    visible: true,
    category: 'skin',
    name: localized('새 시술'),
    subtitle: localized('한 줄 설명을 입력해 주세요'),
    description: localized('시술 설명을 입력해 주세요.'),
    benefits: [localized('기대 효과를 입력해 주세요')],
    candidate: localized('추천 대상을 입력해 주세요'),
    duration: localized('상담 후 안내'),
    downtime: localized('상담 후 안내'),
    pain: localized('상담 후 안내'),
    prices: [{ label: localized('기본 패키지'), price: '₩0' }],
    tags: [],
    order: Math.max(-1, ...config.treatments.map(item => item.order)) + 1,
    image: config.treatments[0]?.image ?? '/assets/treatments/campaign/ultherapy-prime.webp',
    gallery: [],
    videos: [],
    beforeAfter: [],
  }
  return { config: appendTreatment(config, treatment), treatmentId }
}

export function duplicateTreatment(config: AppConfig, treatmentId: string): { config: AppConfig; treatmentId: string } {
  const source = config.treatments.find(item => item.id === treatmentId)
  if (!source) throw new Error('treatment_not_found')
  const copyId = uniqueId(config, `${source.id}-copy`)
  const copy = structuredClone(source)
  copy.id = copyId
  copy.name.ko = `${source.name.ko} 복사본`
  copy.order = Math.max(-1, ...config.treatments.map(item => item.order)) + 1
  copy.gallery = []
  copy.videos = []
  copy.beforeAfter = []
  return { config: appendTreatment(config, copy), treatmentId: copyId }
}

export function moveMediaItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const destination = index + delta
  if (index < 0 || index >= items.length || destination < 0 || destination >= items.length) return items
  const moved = [...items]
  ;[moved[index], moved[destination]] = [moved[destination], moved[index]]
  return moved
}

export function removeMediaItem<T>(items: T[], id: string): T[] {
  return items.filter(item => (item as { id: string }).id !== id)
}

export function createMediaItemId(items: Array<{ id: string }>, prefix: 'gallery' | 'video' | 'before-after'): string {
  const ids = new Set(items.map(item => item.id))
  const randomId = globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)
  const stem = `${prefix}-${randomId}`
  if (!ids.has(stem)) return stem
  let suffix = 2
  while (ids.has(`${stem}-${suffix}`)) suffix += 1
  return `${stem}-${suffix}`
}

function updatePrices(config: AppConfig, treatmentId: string, change: (prices: PricePackage[]) => PricePackage[]): AppConfig {
  return { ...config, treatments: config.treatments.map(item => item.id === treatmentId ? { ...item, prices: change(item.prices) } : item) }
}

export function addPackage(config: AppConfig, treatmentId: string): AppConfig {
  return updatePrices(config, treatmentId, prices => [...prices, { label: localized('새 패키지'), price: '₩0' }])
}

export function removePackage(config: AppConfig, treatmentId: string, index: number): AppConfig {
  return updatePrices(config, treatmentId, prices => prices.length === 1 ? prices : prices.filter((_, itemIndex) => itemIndex !== index))
}

export function movePackage(config: AppConfig, treatmentId: string, index: number, delta: -1 | 1): AppConfig {
  return updatePrices(config, treatmentId, prices => {
    const destination = index + delta
    if (destination < 0 || destination >= prices.length) return prices
    const moved = [...prices]
    ;[moved[index], moved[destination]] = [moved[destination], moved[index]]
    return moved
  })
}
