import { parseAppConfig, parsePublishedAppConfig, type AppConfig } from '../src/shared/app-config.js'
import type { AdminSession, StoredConfig } from './types.js'
import type { AssetRecord } from './assets.js'

export type QueryResult<T> = { rows: T[]; rowCount: number | null }
export type QueryAdapter = { query<T = unknown>(text: string, params?: unknown[]): Promise<QueryResult<T>> }

type ConfigRow = {
  version: number | string
  status: 'draft' | 'published'
  config: unknown
  created_at?: Date
  published_at?: Date | null
}

export class ConfigConflictError extends Error {
  constructor() { super('Configuration version conflict') }
}

function stored(row: ConfigRow): StoredConfig {
  return {
    version: Number(row.version),
    status: row.status,
    config: parseAppConfig(row.config),
    createdAt: row.created_at,
    publishedAt: row.published_at,
  }
}

export class ConfigRepository {
  constructor(private readonly db: QueryAdapter) {}

  async getPublished(): Promise<StoredConfig | null> {
    const result = await this.db.query<ConfigRow>(`SELECT * FROM eclat.app_config_versions WHERE status = 'published' ORDER BY version DESC LIMIT 1`)
    return result.rows[0] ? stored(result.rows[0]) : null
  }

  async getVersion(version: number): Promise<StoredConfig | null> {
    const result = await this.db.query<ConfigRow>(`SELECT * FROM eclat.app_config_versions WHERE version = $1 AND status = 'published' LIMIT 1`, [version])
    return result.rows[0] ? stored(result.rows[0]) : null
  }

  async getLatestDraft(): Promise<StoredConfig | null> {
    const result = await this.db.query<ConfigRow>(`SELECT * FROM eclat.app_config_versions WHERE status = 'draft' ORDER BY version DESC LIMIT 1`)
    return result.rows[0] ? stored(result.rows[0]) : null
  }

  async saveDraft(config: AppConfig, expectedVersion: number | null): Promise<StoredConfig> {
    parseAppConfig(config)
    await this.db.query('BEGIN')
    try {
      await this.db.query('SELECT pg_advisory_xact_lock(740051)')
      const latest = await this.db.query<{ version: number | string }>('SELECT version FROM eclat.app_config_versions ORDER BY version DESC LIMIT 1')
      const currentVersion = latest.rows[0] ? Number(latest.rows[0].version) : null
      if (currentVersion !== expectedVersion) throw new ConfigConflictError()
      const nextVersion = (currentVersion ?? 0) + 1
      const result = await this.db.query<ConfigRow>(
        `INSERT INTO eclat.app_config_versions (version, status, config) VALUES ($1, 'draft', $2::jsonb) RETURNING *`,
        [nextVersion, JSON.stringify(config)],
      )
      await this.db.query('COMMIT')
      return stored(result.rows[0])
    } catch (error) {
      await this.db.query('ROLLBACK')
      throw error
    }
  }

  async publish(draftVersion: number): Promise<StoredConfig> {
    await this.db.query('BEGIN')
    try {
      await this.db.query('SELECT pg_advisory_xact_lock(740051)')
      const latest = await this.db.query<ConfigRow>('SELECT * FROM eclat.app_config_versions ORDER BY version DESC LIMIT 1')
      const draft = latest.rows[0]
      if (!draft || Number(draft.version) !== draftVersion || draft.status !== 'draft') throw new ConfigConflictError()
      parsePublishedAppConfig(draft.config)
      const result = await this.db.query<ConfigRow>(
        `UPDATE eclat.app_config_versions SET status = 'published', published_at = now() WHERE version = $1 AND status = 'draft' RETURNING *`,
        [draftVersion],
      )
      if (!result.rows[0]) throw new ConfigConflictError()
      await this.db.query('COMMIT')
      return stored(result.rows[0])
    } catch (error) {
      await this.db.query('ROLLBACK')
      throw error
    }
  }

  async createSession(tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db.query('INSERT INTO eclat.admin_sessions (token_hash, expires_at) VALUES ($1, $2)', [tokenHash, expiresAt])
  }

  async getSession(tokenHash: string): Promise<AdminSession | null> {
    const result = await this.db.query<{ token_hash: string; expires_at: Date }>(
      'UPDATE eclat.admin_sessions SET last_used_at = now() WHERE token_hash = $1 AND expires_at > now() RETURNING token_hash, expires_at',
      [tokenHash],
    )
    return result.rows[0] ? { tokenHash: result.rows[0].token_hash, expiresAt: result.rows[0].expires_at } : null
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.query('DELETE FROM eclat.admin_sessions WHERE token_hash = $1', [tokenHash])
  }

  async saveAsset(asset: AssetRecord): Promise<void> {
    await this.db.query(
      'INSERT INTO eclat.assets (id, object_key, public_url, mime_type, byte_size, original_name) VALUES ($1, $2, $3, $4, $5, $6)',
      [asset.id, asset.objectKey, asset.publicUrl, asset.mimeType, asset.byteSize, asset.originalName],
    )
  }
}
