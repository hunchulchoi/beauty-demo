import { describe, expect, it } from 'vitest'
import { treatments } from '../data/treatments'
import { rankTreatments } from './recommend'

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
    expect(treatments.every(({ category, image }) => image === `/assets/treatments/${category}.webp`)).toBe(true)
  })
})
