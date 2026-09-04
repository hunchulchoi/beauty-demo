import { describe, expect, it } from 'vitest'
import { deriveConsultationNumber } from './consultation-number'

describe('anonymous consultation number', () => {
  it('derives a stable opaque Crockford Base32 display number', () => {
    const key = '123e4567-e89b-42d3-a456-426614174000'
    const secret = 's'.repeat(32)
    const first = deriveConsultationNumber(key, secret)
    expect(first).toMatch(/^EC-[0-9A-HJKMNP-TV-Z]{6}$/)
    expect(deriveConsultationNumber(key, secret)).toBe(first)
    expect(deriveConsultationNumber('223e4567-e89b-42d3-a456-426614174000', secret)).not.toBe(first)
    expect(first).not.toContain('123e4567')
  })
})
