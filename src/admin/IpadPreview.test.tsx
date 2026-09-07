import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import IpadPreview from './IpadPreview'

afterEach(cleanup)
it('sends draft settings only to its own frame and rejects unrelated messages', () => {
  const config = structuredClone(defaultAppConfig)
  config.surveySteps[0].title.ko = '저장 전 질문'
  const close = vi.fn(), answers = vi.fn()
  render(<IpadPreview config={config} close={close} onAnswers={answers}/>)
  const frame = screen.getByTitle('iPad 고객 화면') as HTMLIFrameElement
  const post = vi.spyOn(frame.contentWindow!, 'postMessage')
  const send = (origin: string, source: Window, data: unknown) => fireEvent(window, new MessageEvent('message', { origin, source, data }))
  send(window.location.origin, window, { type: 'eclat:preview-ready' })
  send('https://unrelated.example', frame.contentWindow!, { type: 'eclat:preview-ready' })
  expect(post).not.toHaveBeenCalled()
  send(window.location.origin, frame.contentWindow!, { type: 'eclat:preview-ready' })
  expect(post).toHaveBeenCalledWith({ type: 'eclat:preview-config', config }, window.location.origin)
  send(window.location.origin, frame.contentWindow!, { type: 'eclat:preview-answers', answers: { concern: ['lifting', 'missing'] } })
  expect(answers).toHaveBeenLastCalledWith({ concern: ['lifting'] })
  send(window.location.origin, window, { type: 'eclat:preview-close' })
  expect(close).not.toHaveBeenCalled()
  send(window.location.origin, frame.contentWindow!, { type: 'eclat:preview-close' })
  expect(close).toHaveBeenCalledOnce()
})
