import type { RecommendationMap } from '../shared/app-config'

export function reorderTreatment(map: RecommendationMap, optionId: string, activeId: string, overId: string): RecommendationMap {
  const original = map[optionId] ?? []
  const activeIndex = original.indexOf(activeId)
  const overIndex = original.indexOf(overId)
  const current = [...original].filter(id => id !== activeId)
  const currentOverIndex = current.indexOf(overId)
  const insertionIndex = currentOverIndex < 0 ? current.length : currentOverIndex + (activeIndex >= 0 && activeIndex < overIndex ? 1 : 0)
  current.splice(insertionIndex, 0, activeId)
  return { ...map, [optionId]: current }
}

export function excludeTreatment(map: RecommendationMap, optionId: string, treatmentId: string): RecommendationMap {
  return { ...map, [optionId]: (map[optionId] ?? []).filter(id => id !== treatmentId) }
}

export function moveTreatment(map: RecommendationMap, optionId: string, treatmentId: string, delta: -1 | 1): RecommendationMap {
  const current = [...(map[optionId] ?? [])]
  const from = current.indexOf(treatmentId)
  const to = Math.max(0, Math.min(current.length - 1, from + delta))
  if (from < 0 || from === to) return map
  current.splice(from, 1)
  current.splice(to, 0, treatmentId)
  return { ...map, [optionId]: current }
}
