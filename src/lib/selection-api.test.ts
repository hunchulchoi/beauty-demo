import { describe, expect, it, vi } from 'vitest'
import type { SelectionSubmission } from '../shared/selection-analytics'
import { submitSelection } from './selection-api'

const submission: SelectionSubmission = {
  submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 0, locale: 'ko',
  answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime',
}

describe('selection API client', () => {
  it.each([[201, 'created'], [200, 'updated']] as const)('maps HTTP %s to %s', async (status, expected) => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status }))
    expect(await submitSelection(submission, fetcher)).toBe(expected)
    expect(fetcher).toHaveBeenCalledWith('/api/public/selections', expect.objectContaining({ method: 'POST', body: JSON.stringify(submission) }))
  })

  it('throws a stable error for an unsuccessful response', async () => {
    await expect(submitSelection(submission, vi.fn().mockResolvedValue(new Response(null, { status: 503 })))).rejects.toThrow('selection_submit_failed')
  })
})
