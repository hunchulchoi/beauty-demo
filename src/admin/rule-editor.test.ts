import { describe, expect, it } from 'vitest'
import { excludeTreatment, moveTreatment, reorderTreatment } from './rule-editor'

describe('recommendation rule editing', () => {
  it('reorders an item within one option without duplicates', () => {
    const map = { lifting: ['a', 'b', 'c'] }
    expect(reorderTreatment(map, 'lifting', 'a', 'c').lifting).toEqual(['b', 'c', 'a'])
  })

  it('adds an unassigned item at the target position', () => {
    const map = { lifting: ['a', 'c'] }
    expect(reorderTreatment(map, 'lifting', 'b', 'c').lifting).toEqual(['a', 'b', 'c'])
  })

  it('excludes and keyboard-moves treatments', () => {
    const map = { lifting: ['a', 'b', 'c'] }
    expect(excludeTreatment(map, 'lifting', 'b').lifting).toEqual(['a', 'c'])
    expect(moveTreatment(map, 'lifting', 'b', 1).lifting).toEqual(['a', 'c', 'b'])
    expect(moveTreatment(map, 'lifting', 'a', -1).lifting).toEqual(['a', 'b', 'c'])
  })
})
