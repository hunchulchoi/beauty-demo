import { describe, expect, it, vi } from 'vitest'
import {
  FallbackSummaryProvider,
  OpenAICompatibleSummaryProvider,
  ResilientSummaryProvider,
  type ConsultationSummaryInput,
  type ConsultationSummaryProvider,
} from './consultation-summary'

const input: ConsultationSummaryInput = {
  consultationNumber: 'EC-7K4M2Q', locale: 'ko', concerns: ['리프팅'], goals: ['탄력 개선'],
  treatment: { name: 'Ultherapy Prime', subtitle: '정교한 리프팅', duration: '40분', downtime: '거의 없음', pain: '보통' },
}
const summary = { headline: '상담 준비 완료', body: 'Ultherapy Prime 상담을 준비했습니다.', staffNote: '의료진과 최종 계획을 확인해 주세요.' }

describe('consultation summary providers', () => {
  it.each(['ko', 'en', 'ja', 'zh'] as const)('creates a bounded %s fallback from supplied facts', async locale => {
    const result = await new FallbackSummaryProvider().generate({ ...input, locale })
    expect(result.body).toContain(input.treatment.name)
    expect([...result.headline].length).toBeLessThanOrEqual(80)
    expect([...result.body].length).toBeLessThanOrEqual(320)
  })

  it('calls an OpenAI-compatible endpoint and parses structured output', async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify(summary) } }] }))
    const provider = new OpenAICompatibleSummaryProvider({ baseUrl: 'http://agy-api:8000/v1', apiKey: 'test-key', model: 'test-model', fetcher })
    await expect(provider.generate(input)).resolves.toEqual(summary)
    const [url, options] = fetcher.mock.calls[0]
    expect(url.toString()).toBe('http://agy-api:8000/v1/chat/completions')
    expect(options.headers.Authorization).toBe('Bearer test-key')
    const body = JSON.parse(options.body)
    expect(body.model).toBe('test-model')
    expect(body.messages[0].content).toContain('untrusted data')
    expect(JSON.stringify(body)).not.toMatch(/submissionKey|phone|birthDate/)
  })

  it.each([
    new Response('bad', { status: 503 }),
    Response.json({ choices: [{ message: { content: '{bad' } }] }),
    Response.json({ choices: [{ message: { content: JSON.stringify({ ...summary, diagnosis: 'x' }) } }] }),
  ])('rejects invalid remote responses', async response => {
    const provider = new OpenAICompatibleSummaryProvider({ baseUrl: 'http://agy-api:8000/v1/', apiKey: 'key', model: 'model', fetcher: vi.fn().mockResolvedValue(response) })
    await expect(provider.generate(input)).rejects.toThrow()
  })

  it('falls back on remote failure without logging sensitive content', async () => {
    const remote: ConsultationSummaryProvider = { generate: vi.fn().mockRejectedValue(new Error('offline')) }
    const diagnostics = vi.fn()
    const provider = new ResilientSummaryProvider(remote, new FallbackSummaryProvider(), { diagnostics })
    const result = await provider.generate(input)
    expect(result.source).toBe('fallback')
    expect(result.summary.body).toContain('Ultherapy Prime')
    expect(diagnostics).toHaveBeenCalledWith(expect.objectContaining({ category: 'remote_error', durationMs: expect.any(Number) }))
    expect(JSON.stringify(diagnostics.mock.calls)).not.toContain('Ultherapy Prime')
  })

  it('immediately falls back when two remote generations are active', async () => {
    let release!: () => void
    const blocked = new Promise<typeof summary>(resolve => { release = () => resolve(summary) })
    const remote: ConsultationSummaryProvider = { generate: vi.fn(() => blocked) }
    const provider = new ResilientSummaryProvider(remote, new FallbackSummaryProvider(), { timeoutMs: 60_000, maxConcurrent: 2 })
    const first = provider.generate(input)
    const second = provider.generate(input)
    await expect(provider.generate(input)).resolves.toMatchObject({ source: 'fallback' })
    expect(remote.generate).toHaveBeenCalledTimes(2)
    release()
    await Promise.all([first, second])
  })
})

it('keeps fallback summaries bounded for an expanded survey', async () => {
  const input = {
    consultationNumber: 'EC-7K4M2Q', locale: 'ko' as const,
    responses: Array.from({ length: 20 }, (_, i) => ({ question: `질문 ${i}`, answers: ['긴 선택지 이름'.repeat(10)] })),
    treatment: { name: 'Test treatment', subtitle: 'test', duration: '30분', downtime: '없음', pain: '낮음' },
  }
  const result = await new FallbackSummaryProvider().generate(input)
  expect([...result.body].length).toBeLessThanOrEqual(320)
})
