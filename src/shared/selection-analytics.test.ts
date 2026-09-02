import { describe, expect, it } from 'vitest'
import { parseSelectionSubmission } from './selection-analytics'

const valid = {
  submissionKey: '123e4567-e89b-42d3-a456-426614174000',
  configVersion: 3,
  locale: 'ko',
  answers: { concern: ['lifting'], goal: ['firm'] },
  treatmentId: 'ultherapy-prime',
}

describe('selection submission contract', () => {
  it('accepts the complete anonymous payload', () => {
    expect(parseSelectionSubmission(valid)).toEqual(valid)
  })

  it.each([
    { ...valid, submissionKey: 'not-a-uuid' },
    { ...valid, answers: { concern: [], goal: ['firm'] } },
    { ...valid, answers: { concern: ['lifting', 'lifting'], goal: ['firm'] } },
    { ...valid, locale: 'fr' },
    { ...valid, treatmentId: '' },
  ])('rejects malformed anonymous payloads', value => {
    expect(() => parseSelectionSubmission(value)).toThrow()
  })
})
