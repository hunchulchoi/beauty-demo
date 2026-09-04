import { describe, expect, it } from 'vitest'
import { resolveOpenAiEndpoint } from './openai-endpoint'

describe('OpenAI endpoint resolution', () => {
  it('routes a host-local agy URL through Docker DNS when containerized', () => {
    expect(resolveOpenAiEndpoint('http://localhost:8085/v1', true)).toBe('http://agy-api:8000/v1')
  })

  it('leaves external and local-process URLs unchanged', () => {
    expect(resolveOpenAiEndpoint('https://api.openai.com/v1', true)).toBe('https://api.openai.com/v1')
    expect(resolveOpenAiEndpoint('http://localhost:8085/v1', false)).toBe('http://localhost:8085/v1')
  })
})
