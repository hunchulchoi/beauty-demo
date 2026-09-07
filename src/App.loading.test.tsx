import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import App from './App'
import { defaultAppConfig } from './shared/app-config'

it('waits for runtime configuration before allowing a fresh survey to start', async () => {
  sessionStorage.clear(); localStorage.clear()
  let finish!: (response: Response) => void
  vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { finish = resolve })))
  render(<App/>)
  expect(screen.getByRole('button', { name: '시작하기' })).toBeDisabled()
  finish(Response.json({ version: 2, config: defaultAppConfig }))
  await waitFor(() => expect(screen.getByRole('button', { name: '시작하기' })).toBeEnabled())
  cleanup(); vi.unstubAllGlobals()
})
