import { describe, expect, it } from 'vitest'
import { defaultAppConfig, parseAppConfig, publishIssues } from './app-config'
import { resolveSurvey, validSubmissionAnswers } from './survey-flow'
import { connectFlow, disconnectFlow, removeQuestion, moveQuestion } from '../admin/flow-editor'

const config = () => structuredClone(defaultAppConfig)
describe('conditional survey', () => {
  it('keeps multiple branches in order and clears hidden descendants', () => {
    const c = config()
    c.surveySteps[1].condition = { stepId: 'concern', choiceIds: ['body'] }
    c.surveySteps.push({ ...structuredClone(c.surveySteps[1]), id: 'detail', choices: [{ ...c.surveySteps[1].choices[0], id: 'detail-choice' }], condition: { stepId: 'goal', choiceIds: ['natural'] } })
    expect(resolveSurvey(c, { concern: ['body'], goal: ['natural'], detail: ['detail-choice'] }).steps.map(s => s.id)).toEqual(['concern', 'goal', 'detail'])
    expect(resolveSurvey(c, { concern: ['lifting'], goal: ['natural'], detail: ['detail-choice'] }).answers).toEqual({ concern: ['lifting'] })
    expect(validSubmissionAnswers(c, { concern: ['lifting'], goal: ['natural'] })).toBe(false)
    expect(validSubmissionAnswers(c, { concern: ['body'] })).toBe(false)
    expect(validSubmissionAnswers(c, { concern: ['lifting'] })).toBe(true)
  })
  it('migrates legacy rankings without changing their order', () => {
    const old = { ...config(), schemaVersion: 1 }
    const migrated = parseAppConfig(old)
    expect(migrated.schemaVersion).toBe(2)
    expect(migrated.choiceGroups.lifting).toBe('lifting')
    expect(migrated.recommendations.lifting).toEqual(old.recommendations.lifting)
  })
  it('supports a single editable question', () => {
    const c = removeQuestion(config(), 'goal')
    expect(c.surveySteps).toHaveLength(1)
    expect(() => removeQuestion(c, 'concern')).toThrow()
    expect(publishIssues(c)).toEqual([])
  })
  it('rejects backward connections and mixed parent conditions', () => {
    const c = config()
    expect(() => connectFlow(c, 'goal', 'natural', 'q:concern')).toThrow()
    const connected = connectFlow(c, 'concern', 'body', 'q:goal')
    expect(connected.surveySteps[1].condition).toEqual({ stepId: 'concern', choiceIds: ['body'] })
    expect(() => moveQuestion(connected, 'goal', 0)).toThrow()
    const disconnected = disconnectFlow(connected, 'concern', 'body', 'q:goal')
    expect(publishIssues(disconnected).join(' ')).toContain('조건')
    expect(() => parseAppConfig(disconnected, { draft: true })).not.toThrow()
    expect(() => parseAppConfig(disconnected)).toThrow()
  })
})

it('shows sibling branches once in order when multiple concerns are selected', () => {
  const c = config()
  c.surveySteps[1].condition = { stepId: 'concern', choiceIds: ['lifting', 'body'] }
  c.surveySteps.push({ ...structuredClone(c.surveySteps[1]), id: 'skin-detail', choices: [{ ...c.surveySteps[1].choices[0], id: 'skin-choice' }], condition: { stepId: 'concern', choiceIds: ['texture'] } })
  expect(resolveSurvey(c, { concern: ['lifting', 'body', 'texture'] }).steps.map(s => s.id)).toEqual(['concern', 'goal', 'skin-detail'])
  expect(resolveSurvey(c, { concern: ['texture'] }).steps.map(s => s.id)).toEqual(['concern', 'skin-detail'])
})
