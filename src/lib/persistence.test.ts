import { beforeEach, describe, expect, it } from 'vitest'
import { clearProgress, loadProgress, saveProgress, STORAGE_KEY } from './persistence'

describe('anonymous progress persistence', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })

  it('round-trips supported version 2 progress', () => {
    const progress = { version: 2 as const, locale: 'en' as const, screen: 'survey' as const, stepIndex: 1, answers: { concern: ['lifting'] } }
    saveProgress(localStorage, progress)
    expect(loadProgress(localStorage)).toEqual(progress)
  })

  it('migrates version 1 progress from legacy local storage', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, locale: 'ko', screen: 'results', stepIndex: 1, answers: { concern: ['lifting'], goal: ['firm'] } }))
    expect(loadProgress(sessionStorage, localStorage)).toMatchObject({ version: 2, screen: 'results' })
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('restores a valid anonymous handoff receipt', () => {
    const receipt = { id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote' as const, summary: { headline: '완료', body: '요약', staffNote: '확인' } }
    const progress = { version: 2 as const, locale: 'ko' as const, screen: 'handoff' as const, stepIndex: 1, answers: { concern: ['lifting'], goal: ['firm'] }, receipt, selectedTreatmentId: 'ultherapy-prime' }
    saveProgress(sessionStorage, progress)
    expect(loadProgress(sessionStorage)).toEqual(progress)
  })

  it.each(['{bad json', JSON.stringify({ version: 0 }), JSON.stringify({ version: 1, locale: 'fr' })])('rejects and clears invalid state', value => {
    localStorage.setItem(STORAGE_KEY, value)
    expect(loadProgress(localStorage)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('clears progress for the next guest', () => {
    localStorage.setItem(STORAGE_KEY, '{}')
    sessionStorage.setItem(STORAGE_KEY, '{}')
    clearProgress(sessionStorage, localStorage)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(sessionStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})
