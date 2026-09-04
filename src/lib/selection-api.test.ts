import { describe, expect, it, vi } from 'vitest'
import type { SelectionSubmission } from '../shared/selection-analytics'
import { submitSelection } from './selection-api'

const submission: SelectionSubmission = {
  submissionKey: '123e4567-e89b-42d3-a456-426614174000', configVersion: 0, locale: 'ko',
  answers: { concern: ['lifting'], goal: ['firm'] }, treatmentId: 'ultherapy-prime',
}

describe('selection API client', () => {
  it.each([201, 200])('parses a receipt from HTTP %s', async status => {
    const receipt = { id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote', summary: { headline: '준비 완료', body: '상담 요약', staffNote: '의료진과 확인하세요.' } }
    const fetcher = vi.fn().mockResolvedValue(Response.json(receipt, { status }))
    expect(await submitSelection(submission, fetcher)).toEqual(receipt)
    expect(fetcher).toHaveBeenCalledWith('/api/public/selections', expect.objectContaining({ method: 'POST', body: JSON.stringify(submission) }))
  })

  it('throws a stable error for an unsuccessful response', async () => {
    await expect(submitSelection(submission, vi.fn().mockResolvedValue(new Response(null, { status: 503 })))).rejects.toThrow('selection_submit_failed')
  })

  it('throws a stable error for a malformed receipt', async () => {
    await expect(submitSelection(submission, vi.fn().mockResolvedValue(Response.json({ id: 'only' }, { status: 201 })))).rejects.toThrow('selection_submit_failed')
  })
})
