import type { AppConfig } from './app-config.js'
import type { Answers, SurveyStep } from '../types.js'

/** Evaluate in question order so stale descendants can never activate a branch. */
export function resolveSurvey(config: Pick<AppConfig, 'surveySteps'>, input: Answers): { steps: SurveyStep[]; answers: Answers } {
  const steps: SurveyStep[] = []
  const entries: Array<[string, string[]]> = []
  const accepted = new Map<string, string[]>()
  for (const step of config.surveySteps) {
    if (step.condition && !step.condition.choiceIds.some(id => accepted.get(step.condition!.stepId)?.includes(id))) continue
    steps.push(step)
    const allowed = new Set(step.choices.map(c => c.id))
    const selected = [...new Set((input[step.id] ?? []).filter(id => allowed.has(id)))]
    accepted.set(step.id, selected)
    if (selected.length) entries.push([step.id, selected])
  }
  return { steps, answers: Object.fromEntries(entries) }
}

export function validSubmissionAnswers(config: AppConfig, input: Answers): boolean {
  const resolved = resolveSurvey(config, input)
  return resolved.steps.length > 0 && resolved.steps.every(s => resolved.answers[s.id]?.length)
    && Object.keys(input).length === Object.keys(resolved.answers).length
    && Object.entries(input).every(([id, values]) => values?.length === resolved.answers[id]?.length && values?.every(v => resolved.answers[id]?.includes(v)))
}
