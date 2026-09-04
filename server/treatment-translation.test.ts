import { describe, expect, it, vi } from 'vitest'
import { parseTreatmentTranslationInput } from '../src/shared/treatment-translation'
import { OpenAICompatibleTranslationProvider } from './treatment-translation'

const input = parseTreatmentTranslationInput({
  name: '울쎄라', subtitle: '탄력 리프팅', description: '초음파 시술입니다.',
  benefits: ['탄력 개선'], candidate: '탄력이 고민인 분', packageLabels: ['300샷'],
})

describe('treatment translation provider', () => {
  it('returns strict translations for all supported target languages', async () => {
    const content = JSON.stringify({
      en: { name: 'Ultherapy', subtitle: 'Firming lift', description: 'Ultrasound treatment.', benefits: ['Firmness'], candidate: 'For firmness concerns', packageLabels: ['300 shots'] },
      ja: { name: 'ウルセラ', subtitle: '弾力リフト', description: '超音波施術です。', benefits: ['弾力改善'], candidate: '弾力が気になる方', packageLabels: ['300ショット'] },
      zh: { name: '超声刀', subtitle: '紧致提升', description: '超声波项目。', benefits: ['改善弹性'], candidate: '适合关注弹性的人群', packageLabels: ['300发'] },
    })
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }))
    const provider = new OpenAICompatibleTranslationProvider({ baseUrl: 'http://agy:3000/v1', apiKey: 'key', model: 'agy', fetcher })

    expect((await provider.translate(input)).en.name).toBe('Ultherapy')
    const requestBody = JSON.parse(fetcher.mock.calls[0][1].body)
    expect(requestBody.messages[0].content).toContain('untrusted data')
  })

  it('rejects malformed provider output instead of partially applying it', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"en":{}}' } }] }), { status: 200 }))
    const provider = new OpenAICompatibleTranslationProvider({ baseUrl: 'http://agy:3000/v1', apiKey: 'key', model: 'agy', fetcher })

    await expect(provider.translate(input)).rejects.toThrow()
  })
})
