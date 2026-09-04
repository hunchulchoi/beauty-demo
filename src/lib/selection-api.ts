import type { SelectionSubmission } from '../shared/selection-analytics'
import { parseConsultationReceipt, type ConsultationReceipt } from '../shared/consultation-receipt'

export async function submitSelection(submission: SelectionSubmission, fetcher: typeof fetch = fetch): Promise<ConsultationReceipt> {
  try {
    const response = await fetcher('/api/public/selections', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(submission),
    })
    if (response.status !== 201 && response.status !== 200) throw new Error('bad_status')
    return parseConsultationReceipt(await response.json())
  } catch {
    throw new Error('selection_submit_failed')
  }
}
