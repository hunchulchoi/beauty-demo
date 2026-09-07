import { parseAppConfig, type AppConfig } from '../shared/app-config'
import type { SelectionStatistics, StatisticsRange } from '../shared/selection-analytics'
import { parseTreatmentTranslation, type TreatmentTranslation, type TreatmentTranslationInput } from '../shared/treatment-translation'

export type StoredAdminConfig = { version: number; status: 'draft' | 'published'; config: AppConfig }
export type AssetPurpose = 'cover' | 'gallery' | 'before' | 'after'
export type AdminConfigResponse = { draft: StoredAdminConfig | null; published: StoredAdminConfig | null }

async function json(response: Response) {
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error ?? `request_${response.status}`)
  }
  return response.status === 204 ? null : response.json()
}

export async function login(password: string): Promise<void> {
  await json(await fetch('/api/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }))
}

export async function logout(): Promise<void> {
  await json(await fetch('/api/admin/session', { method: 'DELETE' }))
}

export async function loadAdminConfig(): Promise<AdminConfigResponse> {
  const loaded: AdminConfigResponse = await json(await fetch('/api/admin/config'))
  for (const item of [loaded.draft, loaded.published]) if (item) item.config = parseAppConfig(item.config, { draft: item.status === 'draft' })
  return loaded
}

export async function saveAdminConfig(config: AppConfig, expectedVersion: number | null): Promise<StoredAdminConfig> {
  const result = await json(await fetch('/api/admin/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ config, expectedVersion }) }))
  return { ...result, config: parseAppConfig(result.config, { draft: true }) }
}

export async function publishAdminConfig(version: number): Promise<StoredAdminConfig> {
  return json(await fetch('/api/admin/config/publish', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version }) }))
}

export async function uploadTreatmentImage(file: File, purpose: AssetPurpose = 'cover'): Promise<{ publicUrl: string }> {
  const body = new FormData()
  body.append('purpose', purpose)
  body.append('image', file)
  return json(await fetch('/api/admin/assets', { method: 'POST', body }))
}

export async function loadStatistics(range: StatisticsRange): Promise<SelectionStatistics> {
  return json(await fetch(`/api/admin/statistics?range=${range}`))
}

export async function requestTreatmentTranslation(input: TreatmentTranslationInput): Promise<TreatmentTranslation> {
  return parseTreatmentTranslation(await json(await fetch('/api/admin/translations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })))
}
