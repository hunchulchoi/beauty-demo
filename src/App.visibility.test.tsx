import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultAppConfig } from './shared/app-config'

describe('public treatment visibility', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('does not show archived treatments in the public catalog', async () => {
    const config = structuredClone(defaultAppConfig)
    config.treatments[0].visible = false
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ source: 'database', version: 4, config })))
    render(<App initialScreen="catalog" />)

    await screen.findByText('Thermage FLX')
    await waitFor(() => expect(screen.queryByText('Ultherapy Prime')).not.toBeInTheDocument())
    expect(screen.getByText('Thermage FLX')).toBeVisible()
  })
})
