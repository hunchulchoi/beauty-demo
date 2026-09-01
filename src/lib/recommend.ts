import type { Treatment } from '../types'

export function rankTreatments(items: Treatment[], tags: string[]): Treatment[] {
  const selected = new Set(tags)
  return [...items].sort((a, b) => {
    const scoreA = a.tags.filter(tag => selected.has(tag)).length
    const scoreB = b.tags.filter(tag => selected.has(tag)).length
    return scoreB - scoreA || a.order - b.order
  })
}
