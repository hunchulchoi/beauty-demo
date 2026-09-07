import type { AppConfig } from '../shared/app-config'
import type { LocalizedText } from '../types'

export const localized = (value: string): LocalizedText => ({ ko: value, en: value, ja: value, zh: value })
export const questionNode = (id: string) => `q:${id}`
export const groupNode = (id: string) => `g:${id}`
export function connectFlow(config: AppConfig, stepId: string, choiceId: string, target: string): AppConfig {
  const index = config.surveySteps.findIndex(s => s.id === stepId)
  if (index < 0 || !config.surveySteps[index].choices.some(c => c.id === choiceId)) throw new Error('선택지를 찾을 수 없습니다.')
  const next = structuredClone(config)
  const targetId = target.slice(2)
  if (target.startsWith('g:')) {
    if (!Object.hasOwn(next.recommendationGroups, targetId)) throw new Error('추천 그룹을 찾을 수 없습니다.')
    if (next.choiceGroups[choiceId]) throw new Error('기존 추천 연결을 해제한 뒤 연결해 주세요.')
    next.choiceGroups[choiceId] = targetId
  } else {
    const targetIndex = next.surveySteps.findIndex(s => s.id === targetId)
    if (targetIndex <= index) throw new Error('뒤에 있는 질문으로만 연결할 수 있습니다.')
    const question = next.surveySteps[targetIndex]
    const condition = question.condition
    if (condition?.stepId && condition.stepId !== stepId) throw new Error('하나의 앞선 질문에서만 조건을 연결할 수 있습니다.')
    if (condition?.choiceIds.includes(choiceId)) throw new Error('이미 연결되어 있습니다.')
    question.condition = { stepId, choiceIds: [...(condition?.choiceIds ?? []), choiceId] }
  }
  return next
}
export function disconnectFlow(config: AppConfig, stepId: string, choiceId: string, target: string): AppConfig {
  const next = structuredClone(config)
  if (target.startsWith('g:')) delete next.choiceGroups[choiceId]
  else {
    const question = next.surveySteps.find(s => s.id === target.slice(2))
    if (question?.condition?.stepId === stepId) question.condition.choiceIds = question.condition.choiceIds.filter(id => id !== choiceId)
  }
  return next
}
export function removeQuestion(config: AppConfig, id: string): AppConfig {
  if (config.surveySteps.length <= 1) throw new Error('질문은 최소 1개 유지해야 합니다.')
  const next = structuredClone(config)
  const removed = next.surveySteps.find(s => s.id === id)
  next.surveySteps = next.surveySteps.filter(s => s.id !== id)
  for (const c of removed?.choices ?? []) delete next.choiceGroups[c.id]
  for (const s of next.surveySteps) if (s.condition?.stepId === id) s.condition = { stepId: '', choiceIds: [] }
  delete next.layout[questionNode(id)]
  return next
}
export function removeChoice(config: AppConfig, stepId: string, choiceId: string): AppConfig {
  const next = structuredClone(config)
  const step = next.surveySteps.find(s => s.id === stepId)!
  if (step.choices.length <= 1) throw new Error('선택지는 최소 1개 유지해야 합니다.')
  step.choices = step.choices.filter(c => c.id !== choiceId)
  delete next.choiceGroups[choiceId]
  for (const s of next.surveySteps) if (s.condition?.stepId === stepId) s.condition.choiceIds = s.condition.choiceIds.filter(id => id !== choiceId)
  return next
}
export function moveQuestion(config: AppConfig, id: string, destination: number): AppConfig {
  const next = structuredClone(config)
  const index = next.surveySteps.findIndex(s => s.id === id)
  if (index < 0 || destination < 0 || destination >= next.surveySteps.length) return config
  next.surveySteps.splice(destination, 0, next.surveySteps.splice(index, 1)[0])
  if (next.surveySteps.some((s, i) => s.condition?.stepId && !next.surveySteps.slice(0, i).some(p => p.id === s.condition!.stepId))) throw new Error('조건의 기준 질문이 먼저 오도록 순서를 정해 주세요.')
  return next
}
export function addQuestion(config: AppConfig): { config: AppConfig; id: string } {
  const next = structuredClone(config), id = crypto.randomUUID()
  next.surveySteps.push({ id, eyebrow: localized('맞춤 상담'), title: localized('새 질문'), description: localized('해당하는 항목을 모두 선택해 주세요.'), choices: [{ id: crypto.randomUUID(), label: localized('새 선택지'), caption: localized('선택지 설명'), tags: [], tone: 'stone' }] })
  return { config: next, id }
}
export function addGroup(config: AppConfig): { config: AppConfig; id: string } {
  const next = structuredClone(config), id = crypto.randomUUID()
  next.recommendationGroups[id] = { name: '새 추천 그룹' }
  next.recommendations[id] = []
  return { config: next, id }
}
export function removeGroup(config: AppConfig, id: string): AppConfig {
  const next = structuredClone(config)
  delete next.recommendationGroups[id]; delete next.recommendations[id]; delete next.layout[groupNode(id)]
  for (const [choice, group] of Object.entries(next.choiceGroups)) if (group === id) delete next.choiceGroups[choice]
  return next
}
