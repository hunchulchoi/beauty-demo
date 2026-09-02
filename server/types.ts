import type { AppConfig } from '../src/shared/app-config.js'
import type { SelectionSubmission } from '../src/shared/selection-analytics.js'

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

export type StoredSelection = SelectionSubmission & {
  id: string
  createdAt: Date
  updatedAt: Date
}
