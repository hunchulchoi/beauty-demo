import { describe, expect, it } from 'vitest'
import { loadServerEnv } from './env'

const valid = {
  DATABASE_URL: 'postgresql://user:pass@postgres:5432/app', S3_ENDPOINT: 'http://minio:9000',
  S3_PUBLIC_URL: 'https://assets.example.test', S3_BUCKET: 'assets', S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret', S3_REGION: 'us-east-1', S3_FORCE_PATH_STYLE: 'true',
  ADMIN_PASSWORD: 'password-long', ADMIN_SESSION_SECRET: 'a'.repeat(32), PORT: '3000',
  OPENAI_BASE_URL: 'http://agy-api:8000/v1/', OPENAI_API_KEY: 'test-key',
  OPENAI_MODEL: 'gemini-3.8-flash-medium', CONSULTATION_NUMBER_SECRET: 'c'.repeat(32),
}

describe('server environment', () => {
  it('loads the agy provider configuration', () => {
    expect(loadServerEnv(valid)).toEqual(expect.objectContaining({
      OPENAI_BASE_URL: 'http://agy-api:8000/v1/', OPENAI_API_KEY: 'test-key',
      OPENAI_MODEL: 'gemini-3.8-flash-medium', CONSULTATION_NUMBER_SECRET: 'c'.repeat(32),
    }))
    expect(loadServerEnv(valid).OPENAI_TIMEOUT_MS).toBe(15_000)
  })

  it.each([
    { OPENAI_BASE_URL: 'not-a-url' }, { OPENAI_API_KEY: '' }, { OPENAI_MODEL: '' }, { CONSULTATION_NUMBER_SECRET: 'short' },
  ])('rejects an invalid AI environment', override => {
    expect(() => loadServerEnv({ ...valid, ...override })).toThrow()
  })
})
