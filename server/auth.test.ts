import { describe, expect, it } from 'vitest'
import { createSessionToken, hashSessionToken, verifyAdminPassword } from './auth'
import { loadServerEnv } from './env'

const validEnv = {
  DATABASE_URL: 'postgresql://test:test@localhost/test',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_PUBLIC_URL: 'http://localhost:9000/eclat',
  S3_BUCKET: 'eclat',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_REGION: 'us-east-1',
  S3_FORCE_PATH_STYLE: 'true',
  ADMIN_PASSWORD: 'admin-pass',
  ADMIN_SESSION_SECRET: 'a-session-secret-at-least-32-characters',
}

describe('server environment and authentication', () => {
  it.each(['DATABASE_URL', 'S3_ENDPOINT', 'S3_BUCKET', 'ADMIN_PASSWORD', 'ADMIN_SESSION_SECRET'])('fails closed without %s', key => {
    const input = { ...validEnv }
    delete input[key as keyof typeof input]
    expect(() => loadServerEnv(input)).toThrow()
  })

  it('only accepts the configured administrator password', () => {
    expect(verifyAdminPassword('admin-pass', 'admin-pass')).toBe(true)
    expect(verifyAdminPassword('wrong', 'admin-pass')).toBe(false)
  })

  it('hashes random session tokens before persistence', () => {
    const token = createSessionToken()
    const hash = hashSessionToken(token, validEnv.ADMIN_SESSION_SECRET)
    expect(token).not.toBe(hash)
    expect(token.length).toBeGreaterThan(30)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
  })
})
