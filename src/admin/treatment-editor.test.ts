import { describe, expect, it } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import { addPackage, createTreatment, duplicateTreatment, movePackage, moveMediaItem, removeMediaItem, removePackage } from './treatment-editor'

describe('treatment editor operations', () => {
  it('creates a visible treatment with a stable unique id and complete ranking references', () => {
    const result = createTreatment(structuredClone(defaultAppConfig))

    expect(result.treatmentId).toMatch(/^treatment-/)
    expect(result.config.treatments.at(-1)).toEqual(expect.objectContaining({ id: result.treatmentId, visible: true, prices: expect.any(Array) }))
    expect(result.config.globalOrder.at(-1)).toBe(result.treatmentId)
    expect(Object.values(result.config.recommendations).every(ids => ids.at(-1) === result.treatmentId)).toBe(true)
    expect(result.config.treatments.at(-1)).toEqual(expect.objectContaining({ gallery: [], videos: [], beforeAfter: [] }))
  })

  it('duplicates content without reusing the source id', () => {
    const source = defaultAppConfig.treatments[0]
    const result = duplicateTreatment(structuredClone(defaultAppConfig), source.id)
    const copy = result.config.treatments.find(item => item.id === result.treatmentId)!

    expect(copy.id).not.toBe(source.id)
    expect(copy.name.ko).toBe(`${source.name.ko} 복사본`)
    expect(copy.prices).toEqual(source.prices)
    expect(copy.gallery).toEqual([])
    expect(copy.videos).toEqual([])
    expect(copy.beforeAfter).toEqual([])
  })

  it('adds, moves, and removes packages but preserves the final package', () => {
    const treatmentId = defaultAppConfig.treatments[0].id
    let config = addPackage(structuredClone(defaultAppConfig), treatmentId)
    const addedIndex = config.treatments[0].prices.length - 1
    config = movePackage(config, treatmentId, addedIndex, -1)
    expect(config.treatments[0].prices.at(-2)?.label.ko).toBe('새 패키지')

    while (config.treatments[0].prices.length > 1) config = removePackage(config, treatmentId, 0)
    expect(removePackage(config, treatmentId, 0).treatments[0].prices).toHaveLength(1)
  })

  it('reorders and removes media items immutably', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    const moved = moveMediaItem(items, 0, 1)
    const removed = removeMediaItem(moved, 'b')

    expect(items).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    expect(moved).toEqual([{ id: 'b' }, { id: 'a' }, { id: 'c' }])
    expect(removed).toEqual([{ id: 'a' }, { id: 'c' }])
    expect(removeMediaItem(items, 'missing')).toEqual(items)
    expect(moveMediaItem(items, 0, -1)).toEqual(items)
  })
})
