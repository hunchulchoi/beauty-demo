const SUBMISSION_KEY = 'eclat-selection-submission-v1'

export function loadSubmissionKey(storage: Storage, randomUUID: () => string = () => crypto.randomUUID()): string {
  const existing = storage.getItem(SUBMISSION_KEY)?.trim()
  if (existing) return existing
  const created = randomUUID()
  storage.setItem(SUBMISSION_KEY, created)
  return created
}

export function resetSubmissionKey(storage: Storage, randomUUID: () => string = () => crypto.randomUUID()): string {
  const created = randomUUID()
  storage.setItem(SUBMISSION_KEY, created)
  return created
}

export function clearSubmissionKey(storage: Storage): void {
  storage.removeItem(SUBMISSION_KEY)
}
