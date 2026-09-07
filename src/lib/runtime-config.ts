import { defaultAppConfig, parseAppConfig, type AppConfig } from '../shared/app-config'

export type RuntimeConfig = { config: AppConfig; version: number }

export async function loadRuntimeConfig(fetcher: typeof fetch = fetch): Promise<RuntimeConfig> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetcher('/api/public/config', { signal: controller.signal })
    if (!response.ok) return { config: defaultAppConfig, version: 0 }
    const body = await response.json()
    const version = Number(body.version)
    if (!Number.isInteger(version) || version < 0) throw new Error('invalid_config_version')
    return { config: parseAppConfig(body.config), version }
  } catch {
    return { config: defaultAppConfig, version: 0 }
  } finally {
    clearTimeout(timeout)
  }
}
