import { resolveSurvey } from '../shared/survey-flow'
import type { AppConfig } from '../shared/app-config'
import type { Answers, Treatment } from '../types'

export function rankTreatments(items: Treatment[], tags: string[]): Treatment[] {
  const selected = new Set(tags)
  return [...items].sort((a, b) => {
    const scoreA = a.tags.filter(tag => selected.has(tag)).length
    const scoreB = b.tags.filter(tag => selected.has(tag)).length
    return scoreB - scoreA || a.order - b.order
  })
}

export function rankConfiguredTreatments(answers: Answers, config: AppConfig): Treatment[] {
  const scores = new Map<string, number>()
  const selectedChoiceIds = Object.values(resolveSurvey(config, answers).answers).flatMap(ids => ids ?? [])

  for (const choiceId of selectedChoiceIds) {
    const rankedIds = config.recommendations[config.choiceGroups[choiceId]] ?? []
    rankedIds.forEach((id, index) => scores.set(id, (scores.get(id) ?? 0) + rankedIds.length - index))
  }

  const globalIndex = new Map(config.globalOrder.map((id, index) => [id, index]))
  return config.treatments.filter(item => item.visible).sort((a, b) =>
    (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)
    || (globalIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (globalIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER),
  )
}
