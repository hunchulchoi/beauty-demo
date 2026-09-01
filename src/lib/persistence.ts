import type { Answers, AppProgress, Locale, Screen } from '../types'

export const STORAGE_KEY = 'eclat-consultation-v1'
const locales: Locale[] = ['ko', 'en', 'ja', 'zh']
const screens: Screen[] = ['welcome', 'language', 'survey', 'results', 'catalog']

function validAnswers(value: unknown): value is Answers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return Object.entries(value).every(([key, ids]) =>
    (key === 'concern' || key === 'goal') && Array.isArray(ids) && ids.every(id => typeof id === 'string'),
  )
}

function isProgress(value: unknown): value is AppProgress {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return data.version === 1
    && locales.includes(data.locale as Locale)
    && screens.includes(data.screen as Screen)
    && Number.isInteger(data.stepIndex) && Number(data.stepIndex) >= 0 && Number(data.stepIndex) <= 1
    && validAnswers(data.answers)
}

export function loadProgress(storage: Storage): AppProgress | null {
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (isProgress(parsed)) return parsed
  } catch {
    // Corrupt kiosk state is discarded below.
  }
  storage.removeItem(STORAGE_KEY)
  return null
}

export function saveProgress(storage: Storage, progress: AppProgress): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(progress))
}

export function clearProgress(storage: Storage): void {
  storage.removeItem(STORAGE_KEY)
}
