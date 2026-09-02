import { describe, expect, it, vi } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import { loadRuntimeConfig } from './runtime-config'

describe('runtime configuration', () => {
  it('uses a valid published configuration', async () => {
    const managed = structuredClone(defaultAppConfig)
    managed.globalOrder.reverse()
    const fetcher = vi.fn().mockResolvedValue(Response.json({ source: 'database', version: 2, config: managed }))
    expect(await loadRuntimeConfig(fetcher)).toEqual({ config: managed, version: 2 })
  })

  it.each([
    ['network failure', vi.fn().mockRejectedValue(new Error('offline'))],
    ['invalid payload', vi.fn().mockResolvedValue(Response.json({ config: { schemaVersion: 1 } }))],
    ['HTTP failure', vi.fn().mockResolvedValue(new Response(null, { status: 503 }))],
  ])('falls back without blocking on %s', async (_name, fetcher) => {
    expect(await loadRuntimeConfig(fetcher)).toEqual({ config: defaultAppConfig, version: 0 })
  })
})
