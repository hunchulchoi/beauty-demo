import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSubmissionKey, resetSubmissionKey } from './selection-state'

describe('anonymous selection submission key', () => {
  beforeEach(() => localStorage.clear())

  it('reuses one key until reset creates a new consultation', () => {
    const randomUUID = vi.fn().mockReturnValueOnce('first').mockReturnValueOnce('second')
    expect(loadSubmissionKey(localStorage, randomUUID)).toBe('first')
    expect(loadSubmissionKey(localStorage, randomUUID)).toBe('first')
    expect(resetSubmissionKey(localStorage, randomUUID)).toBe('second')
  })
})
