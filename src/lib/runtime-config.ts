import { defaultAppConfig, parseAppConfig, type AppConfig } from '../shared/app-config'

export async function loadRuntimeConfig(fetcher: typeof fetch = fetch): Promise<AppConfig> {
  try {
    const response = await fetcher('/api/public/config')
    if (!response.ok) return defaultAppConfig
    const body = await response.json()
    return parseAppConfig(body.config)
  } catch {
    return defaultAppConfig
  }
}
