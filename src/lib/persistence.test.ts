import { beforeEach, describe, expect, it } from 'vitest'
import { clearProgress, loadProgress, saveProgress, STORAGE_KEY } from './persistence'

describe('anonymous progress persistence', () => {
  beforeEach(() => localStorage.clear())

  it('round-trips supported version 1 progress', () => {
    const progress = { version: 1 as const, locale: 'en' as const, screen: 'survey' as const, stepIndex: 1, answers: { concern: ['lifting'] } }
    saveProgress(localStorage, progress)
    expect(loadProgress(localStorage)).toEqual(progress)
  })

  it.each(['{bad json', JSON.stringify({ version: 0 }), JSON.stringify({ version: 1, locale: 'fr' })])('rejects and clears invalid state', value => {
    localStorage.setItem(STORAGE_KEY, value)
    expect(loadProgress(localStorage)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('clears progress for the next guest', () => {
    localStorage.setItem(STORAGE_KEY, '{}')
    clearProgress(localStorage)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})
