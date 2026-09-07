import { expect, it } from 'vitest'
import { defaultAppConfig, parseAppConfig } from '../shared/app-config'
import { rankConfiguredTreatments } from '../lib/recommend'
import { choiceRanking, normalizeChoiceRankings, setChoiceRanking } from './choice-rankings'

it('copies shared rankings without changing customer results or mutating the original', () => {
  const source = structuredClone(defaultAppConfig)
  source.choiceGroups.body = source.choiceGroups.lifting
  delete source.choiceGroups.pores
  source.recommendationGroups.unused = { name: '' }
  source.recommendations.unused = []
  const original = structuredClone(source)
  const normalized = normalizeChoiceRankings(source)
  expect(source).toEqual(original)
  expect(normalized.choiceGroups.body).not.toBe(normalized.choiceGroups.lifting)
  expect(choiceRanking(normalized, 'body')).toEqual(choiceRanking(source, 'lifting'))
  expect(choiceRanking(normalized, 'pores')).toEqual([])
  expect(normalized.recommendations.body).not.toBe(normalized.recommendations.lifting)
  expect(normalized.layout).toEqual(source.layout)
  expect(normalized.treatments).toEqual(source.treatments)
  expect(parseAppConfig(normalized)).toEqual(normalized)
  expect(normalizeChoiceRankings(normalized)).toEqual(normalized)
  for (const answers of [{ concern: ['body'] }, { concern: ['lifting', 'body'] }, { concern: ['pores'] }]) {
    expect(rankConfiguredTreatments(answers, normalized).map(t => t.id)).toEqual(rankConfiguredTreatments(answers, source).map(t => t.id))
  }
})

it('updates and clears only one choice, even when old IDs overlap with choice IDs', () => {
  const source = structuredClone(defaultAppConfig)
  source.choiceGroups.body = 'lifting'
  source.choiceGroups.lifting = 'body'
  const originalBody = [...choiceRanking(source, 'body')]
  const updated = setChoiceRanking(source, 'lifting', [])
  expect(choiceRanking(updated, 'lifting')).toEqual([])
  expect(choiceRanking(updated, 'body')).toEqual(originalBody)
  const ids = [source.treatments[0].id]
  const added = setChoiceRanking(updated, 'lifting', ids)
  ids.length = 0
  expect(choiceRanking(added, 'lifting')).toEqual([source.treatments[0].id])
  expect(() => setChoiceRanking(source, 'deleted-choice', [])).toThrow('선택지')
})
