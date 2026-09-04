import type { Answers, AppProgress, Locale, Screen } from '../types'
import { parseConsultationReceipt } from '../shared/consultation-receipt'

export const STORAGE_KEY = 'eclat-consultation-v1'
const locales: Locale[] = ['ko', 'en', 'ja', 'zh']
const screens: Screen[] = ['welcome', 'language', 'survey', 'results', 'catalog', 'handoff']

function validAnswers(value: unknown): value is Answers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([key, ids]) =>
    (key === 'concern' || key === 'goal') && Array.isArray(ids) && ids.every(id => typeof id === 'string'),
  )
}

function isProgress(value: unknown): value is AppProgress {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  const receiptValid = (() => { try { return data.receipt === undefined ? true : Boolean(parseConsultationReceipt(data.receipt)) } catch { return false } })()
  return data.version === 2
    && locales.includes(data.locale as Locale)
    && screens.includes(data.screen as Screen)
    && Number.isInteger(data.stepIndex) && Number(data.stepIndex) >= 0 && Number(data.stepIndex) <= 1
    && validAnswers(data.answers)
    && receiptValid
    && (data.selectedTreatmentId === undefined || typeof data.selectedTreatmentId === 'string')
    && (data.screen !== 'handoff' || (data.receipt !== undefined && typeof data.selectedTreatmentId === 'string'))
}

function parseStored(raw: string | null): AppProgress | null {
  try {
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (isProgress(parsed)) return parsed
    if (parsed && typeof parsed === 'object' && (parsed as { version?: unknown }).version === 1) {
      const legacy = { ...(parsed as Record<string, unknown>), version: 2 }
      if (isProgress(legacy)) return legacy
    }
  } catch {
    return null
  }
  return null
}

export function loadProgress(storage: Storage, legacyStorage?: Storage): AppProgress | null {
  const current = parseStored(storage.getItem(STORAGE_KEY))
  if (current) return current
  storage.removeItem(STORAGE_KEY)
  if (legacyStorage && legacyStorage !== storage) {
    const legacy = parseStored(legacyStorage.getItem(STORAGE_KEY))
    legacyStorage.removeItem(STORAGE_KEY)
    if (legacy) { saveProgress(storage, legacy); return legacy }
  }
  return null
}

export function saveProgress(storage: Storage, progress: AppProgress): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

export function clearProgress(storage: Storage, legacyStorage?: Storage): void {
  storage.removeItem(STORAGE_KEY)
  legacyStorage?.removeItem(STORAGE_KEY)
}
