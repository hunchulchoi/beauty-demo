import { describe, expect, it } from 'vitest'
import { parseConsultationReceipt } from './consultation-receipt'

const validReceipt = {
  id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote',
  summary: { headline: '상담 준비 완료', body: '탄력 개선에 관심이 있습니다.', staffNote: '의료진과 최종 계획을 확인하세요.' },
}

describe('anonymous consultation receipt', () => {
  it('accepts a provider-neutral receipt', () => {
    expect(parseConsultationReceipt(validReceipt).consultationNumber).toBe('EC-7K4M2Q')
  })

  it.each([
    { ...validReceipt, name: '홍길동' },
    { ...validReceipt, summarySource: 'agy' },
    { ...validReceipt, summary: { ...validReceipt.summary, headline: 'x'.repeat(81) } },
  ])('rejects unknown, provider-specific, or oversized data', value => {
    expect(() => parseConsultationReceipt(value)).toThrow()
  })
})
