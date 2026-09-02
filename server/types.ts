import type { AppConfig } from '../src/shared/app-config.js'

export type ConfigStatus = 'draft' | 'published'

export type StoredConfig = {
  version: number
  status: ConfigStatus
  config: AppConfig
  createdAt?: Date
  publishedAt?: Date | null
}

export type AdminSession = {
  tokenHash: string
  expiresAt: Date
}
