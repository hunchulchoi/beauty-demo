import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { defaultAppConfig } from './shared/app-config'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('shows a useful notice for an incomplete draft with no visible questions', () => {
  const config = structuredClone(defaultAppConfig)
  config.surveySteps.forEach(step => { step.condition = { stepId: '', choiceIds: [] } })
  const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher)
  render(<App initialScreen="survey" preview={{ config, onAnswers: () => {} }}/>)
  expect(screen.getByRole('alert')).toHaveTextContent('표시할 질문이 없습니다')
  expect(fetcher).not.toHaveBeenCalled()
})
