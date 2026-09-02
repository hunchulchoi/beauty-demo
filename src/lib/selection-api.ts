import type { SelectionSubmission } from '../shared/selection-analytics'

export async function submitSelection(submission: SelectionSubmission, fetcher: typeof fetch = fetch): Promise<'created' | 'updated'> {
  const response = await fetcher('/api/public/selections', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(submission),
  })
  if (response.status === 201) return 'created'
  if (response.status === 200) return 'updated'
  throw new Error('selection_submit_failed')
}
