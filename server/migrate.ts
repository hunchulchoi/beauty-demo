import type { QueryAdapter } from './config-repository.js'

export async function migrate(db: QueryAdapter): Promise<void> {
  await db.query(`
    CREATE SCHEMA IF NOT EXISTS eclat;
    CREATE TABLE IF NOT EXISTS eclat.app_config_versions (
      version BIGINT PRIMARY KEY,
      status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
      config JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      published_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS app_config_status_version_idx
      ON eclat.app_config_versions (status, version DESC);
    CREATE TABLE IF NOT EXISTS eclat.admin_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      expires_at TIMESTAMPTZ NOT NULL,
      last_used_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS eclat.assets (
      id UUID PRIMARY KEY,
      object_key TEXT NOT NULL UNIQUE,
      public_url TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      byte_size BIGINT NOT NULL,
      original_name TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS eclat.consultation_selections (
      id UUID PRIMARY KEY,
      submission_key UUID NOT NULL UNIQUE,
      config_version BIGINT NOT NULL CHECK (config_version >= 0),
      locale TEXT NOT NULL CHECK (locale IN ('ko', 'en', 'ja', 'zh')),
      answers JSONB NOT NULL,
      treatment_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS consultation_selections_created_idx
      ON eclat.consultation_selections (created_at DESC);
    CREATE INDEX IF NOT EXISTS consultation_selections_treatment_idx
      ON eclat.consultation_selections (treatment_id);
    CREATE INDEX IF NOT EXISTS consultation_selections_answers_idx
      ON eclat.consultation_selections USING GIN (answers);
  `)
}
