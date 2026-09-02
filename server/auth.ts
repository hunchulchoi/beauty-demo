import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export function verifyAdminPassword(candidate: string, configured: string): boolean {
  const candidateHash = createHash('sha256').update(candidate).digest()
  const configuredHash = createHash('sha256').update(configured).digest()
  return timingSafeEqual(candidateHash, configuredHash)
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashSessionToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex')
}
