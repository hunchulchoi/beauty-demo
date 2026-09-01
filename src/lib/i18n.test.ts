import { describe, expect, it } from 'vitest'
import { localize } from './i18n'

describe('localize', () => {
  it('returns the selected language and falls back to Korean', () => {
    const value = { ko: '시작', en: 'Start', ja: '', zh: '开始' }

    expect(localize(value, 'en')).toBe('Start')
    expect(localize(value, 'ja')).toBe('시작')
  })
})
