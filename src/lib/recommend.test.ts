import { describe, expect, it } from 'vitest'
import { treatments } from '../data/treatments'
import { defaultAppConfig } from '../shared/app-config'
import { rankConfiguredTreatments, rankTreatments } from './recommend'

describe('rankTreatments', () => {
  it('ranks by matching tags and then curated order', () => {
    expect(rankTreatments(treatments, ['lifting', 'jawline']).slice(0, 2).map(({ id }) => id))
      .toEqual(['ultherapy-prime', 'thermage-flx'])
  })

  it('uses curated order without tags', () => {
    const ranked = rankTreatments(treatments, [])
    expect(ranked.map(({ order }) => order)).toEqual([...ranked.map(({ order }) => order)].sort((a, b) => a - b))
  })

  it('keeps audited treatment units and critical translations localized', () => {
    const ultherapy = treatments.find(({ id }) => id === 'ultherapy-prime')!
    const skinBotox = treatments.find(({ id }) => id === 'skin-botox')!
    const inmode = treatments.find(({ id }) => id === 'inmode-fx')!

    expect(ultherapy.duration).toEqual({ ko: '40~60분', en: '40–60 min', ja: '40〜60分', zh: '40–60分钟' })
    expect(ultherapy.prices[0].label).toEqual({ ko: '300샷', en: '300 shots', ja: '300ショット', zh: '300发' })
    expect(skinBotox.downtime.zh).toBe('皮丘 1–2天')
    expect(inmode.subtitle.zh).not.toContain('容量')
  })

  it('uses curated local imagery instead of random remote photos', () => {
    expect(treatments.every(({ image }) => image.startsWith('/assets/treatments/') && !image.startsWith('http'))).toBe(true)
  })

  it('aggregates configured rankings and resolves ties with global order', () => {
    const config = structuredClone(defaultAppConfig)
    config.recommendations = {
      lifting: ['thermage-flx', 'ultherapy-prime', 'sofwave'],
      firm: ['ultherapy-prime', 'thermage-flx', 'sofwave'],
    }

    expect(rankConfiguredTreatments({ concern: ['lifting'], goal: ['firm'] }, config).slice(0, 3).map(item => item.id))
      .toEqual(['ultherapy-prime', 'thermage-flx', 'sofwave'])
  })

  it('fills unscored results from global order', () => {
    const config = structuredClone(defaultAppConfig)
    config.recommendations = { lifting: ['body-tight'] }

    expect(rankConfiguredTreatments({ concern: ['lifting'] }, config).slice(0, 3).map(item => item.id))
      .toEqual(['body-tight', 'ultherapy-prime', 'thermage-flx'])
  })

  it('never returns archived treatments to customers', () => {
    const config = structuredClone(defaultAppConfig)
    config.treatments[0].visible = false

    expect(rankConfiguredTreatments({ concern: ['lifting'] }, config).map(item => item.id))
      .not.toContain(config.treatments[0].id)
  })
})

it('scores a reused group for each selected choice and excludes hidden answers', () => {
  const config = structuredClone(defaultAppConfig)
  config.choiceGroups.body = 'lifting'
  config.recommendations = { lifting: ['body-tight', 'sofwave'], natural: ['ultherapy-prime', 'sofwave'] }
  config.surveySteps[1].condition = { stepId: 'concern', choiceIds: ['texture'] }
  const ranked = rankConfiguredTreatments({ concern: ['lifting', 'body'], goal: ['natural'] }, config)
  expect(ranked[0].id).toBe('body-tight')
  expect(ranked[1].id).toBe('sofwave')
})
