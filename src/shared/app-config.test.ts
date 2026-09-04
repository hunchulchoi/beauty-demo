import { describe, expect, it } from 'vitest'
import { defaultAppConfig, parseAppConfig } from './app-config'

describe('managed app configuration', () => {
  it('uses a distinct campaign image for every treatment', () => {
    const images = defaultAppConfig.treatments.map(item => item.image)
    expect(new Set(images).size).toBe(defaultAppConfig.treatments.length)
    expect(images.every(image => image.startsWith('/assets/treatments/campaign/'))).toBe(true)
  })

  it('accepts the bundled four-language configuration', () => {
    expect(parseAppConfig(defaultAppConfig)).toEqual(defaultAppConfig)
    expect(defaultAppConfig.surveySteps).toHaveLength(2)
  })

  it('keeps legacy treatments visible when the visibility field is absent', () => {
    const legacy = structuredClone(defaultAppConfig) as unknown as { treatments: Array<Record<string, unknown>> }
    delete legacy.treatments[0].visible

    expect(parseAppConfig(legacy).treatments[0].visible).toBe(true)
  })

  it.each([
    ['duplicate treatment id', (config: typeof defaultAppConfig) => { config.treatments[1].id = config.treatments[0].id }],
    ['missing locale value', (config: typeof defaultAppConfig) => { config.treatments[0].name.zh = '' }],
    ['dangling treatment reference', (config: typeof defaultAppConfig) => { config.recommendations.lifting = ['missing-treatment'] }],
    ['fewer than three global treatments', (config: typeof defaultAppConfig) => { config.globalOrder = config.globalOrder.slice(0, 2) }],
  ])('rejects %s', (_name, mutate) => {
    const invalid = structuredClone(defaultAppConfig)
    mutate(invalid)
    expect(() => parseAppConfig(invalid)).toThrow()
  })
})
