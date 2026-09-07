import type { AppConfig } from '../shared/app-config'

export function choiceRanking(config: AppConfig, choiceId: string): string[] {
  return config.recommendations[config.choiceGroups[choiceId]] ?? []
}

/** Retain the v2 wire format while giving every choice its own ranking. */
export function normalizeChoiceRankings(config: AppConfig): AppConfig {
  const choices = config.surveySteps.flatMap(step => step.choices)
  return {
    ...config,
    choiceGroups: Object.fromEntries(choices.map(choice => [choice.id, choice.id])),
    recommendationGroups: Object.fromEntries(choices.map(choice => [choice.id, { name: `${choice.label.ko.trim() || '선택지'} 추천` }])),
    recommendations: Object.fromEntries(choices.map(choice => [choice.id, [...choiceRanking(config, choice.id)]])),
  }
}

export function setChoiceRanking(config: AppConfig, choiceId: string, rankedIds: string[]): AppConfig {
  if (!config.surveySteps.some(step => step.choices.some(choice => choice.id === choiceId))) throw new Error('선택지를 찾을 수 없습니다.')
  const next = normalizeChoiceRankings(config)
  next.recommendations[choiceId] = [...rankedIds]
  return next
}
