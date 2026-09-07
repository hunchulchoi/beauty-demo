import { describe, expect, it } from 'vitest'
import { defaultAppConfig, parseAppConfig, parsePublishedAppConfig } from './app-config'

describe('managed app configuration', () => {
  it('uses a distinct campaign image for every treatment', () => {
    const images = defaultAppConfig.treatments.map(item => item.image)
    expect(new Set(images).size).toBe(defaultAppConfig.treatments.length)
    expect(images.every(image => image.startsWith('/assets/treatments/campaign/'))).toBe(true)
  })

  it('accepts the bundled four-language configuration', () => {
    expect(parseAppConfig(defaultAppConfig)).toEqual(defaultAppConfig)
    expect(defaultAppConfig.surveySteps).toHaveLength(2)
  })

  it('keeps legacy treatments visible when the visibility field is absent', () => {
    const legacy = structuredClone(defaultAppConfig) as unknown as { treatments: Array<Record<string, unknown>> }
    delete legacy.treatments[0].visible

    expect(parseAppConfig(legacy).treatments[0].visible).toBe(true)
  })

  it('defaults missing treatment media arrays for legacy configs', () => {
    const legacy = structuredClone(defaultAppConfig) as any
    delete legacy.treatments[0].gallery
    delete legacy.treatments[0].videos
    delete legacy.treatments[0].beforeAfter

    expect(parseAppConfig(legacy).treatments[0]).toEqual(expect.objectContaining({ gallery: [], videos: [], beforeAfter: [] }))
  })

  it('rejects media beyond the published limits', () => {
    const invalid = structuredClone(defaultAppConfig)
    invalid.treatments[0].gallery = Array.from({ length: 11 }, (_, index) => ({ id: `g-${index}`, image: `/g-${index}.jpg`, alt: { ko: `사진 ${index}`, en: `Photo ${index}`, ja: `写真 ${index}`, zh: `照片 ${index}` } }))

    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it.each([
    ['videos', 6, (config: typeof defaultAppConfig, count: number) => { config.treatments[0].videos = Array.from({ length: count }, (_, index) => ({ id: `v-${index}`, provider: 'youtube' as const, url: `https://youtube.com/watch?v=video-${index}`, title: { ko: `영상 ${index}`, en: `Video ${index}`, ja: `動画 ${index}`, zh: `视频 ${index}` } })) }],
    ['beforeAfter', 11, (config: typeof defaultAppConfig, count: number) => { config.treatments[0].beforeAfter = Array.from({ length: count }, (_, index) => ({ id: `ba-${index}`, beforeImage: `/before-${index}.jpg`, afterImage: `/after-${index}.jpg`, caption: { ko: `전 ${index}`, en: `Before ${index}`, ja: `前 ${index}`, zh: `前 ${index}` }, disclaimer: { ko: `조건 ${index}`, en: `Conditions ${index}`, ja: `条件 ${index}`, zh: `条件 ${index}` }, consentConfirmed: false })) }],
  ])('rejects %s media above its maximum', (_field, count, mutate) => {
    const invalid = structuredClone(defaultAppConfig)
    mutate(invalid, count)
    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it.each([
    'javascript:alert(1)',
    'data:image/png;base64,abc',
    'http://cdn.example/image.jpg',
    '//cdn.example/image.jpg',
    '/\\\\evil.example/image.jpg',
    '/\\/evil.example/image.jpg',
    '/images\\\\evil.jpg',
    '/\n/evil.example/image.jpg',
    '/\t/evil.example/image.jpg',
    '/\r/evil.example/image.jpg',
    'relative/image.jpg',
  ])('rejects unsafe gallery image URL %s', image => {
    const invalid = structuredClone(defaultAppConfig)
    invalid.treatments[0].gallery = [{ id: 'gallery-1', image, alt: { ko: '사진', en: 'Photo', ja: '写真', zh: '照片' } }]
    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it.each(['beforeImage', 'afterImage'] as const)('rejects unsafe %s URL', field => {
    const invalid = structuredClone(defaultAppConfig)
    invalid.treatments[0].beforeAfter = [{
      id: 'set-1', beforeImage: '/before.jpg', afterImage: '/after.jpg',
      caption: { ko: '', en: '', ja: '', zh: '' }, disclaimer: { ko: '', en: '', ja: '', zh: '' }, consentConfirmed: false,
      [field]: 'data:image/png;base64,abc',
    }]
    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it('accepts an incomplete before-after draft but rejects it for publishing', () => {
    const draft = structuredClone(defaultAppConfig)
    draft.treatments[0].beforeAfter = [{
      id: 'draft-set',
      beforeImage: '',
      afterImage: '',
      caption: { ko: '', en: '', ja: '', zh: '' },
      disclaimer: { ko: '', en: '', ja: '', zh: '' },
      consentConfirmed: false,
    }]

    expect(parseAppConfig(draft, { draft: true }).treatments[0].beforeAfter[0]).toEqual(draft.treatments[0].beforeAfter[0])
    expect(() => parsePublishedAppConfig(draft)).toThrow()
  })

  it('defaults draft consent to false when omitted', () => {
    const draft = structuredClone(defaultAppConfig) as any
    draft.treatments[0].beforeAfter = [{
      id: 'draft-set',
      beforeImage: '',
      afterImage: '',
      caption: { ko: '', en: '', ja: '', zh: '' },
      disclaimer: { ko: '', en: '', ja: '', zh: '' },
    }]

    expect(parseAppConfig(draft, { draft: true }).treatments[0].beforeAfter[0].consentConfirmed).toBe(false)
  })

  it('publishes a before-after set only after all content and consent are present', () => {
    const ready = structuredClone(defaultAppConfig)
    ready.treatments[0].beforeAfter = [{
      id: 'ready-set',
      beforeImage: '/before.jpg',
      afterImage: '/after.jpg',
      caption: { ko: '전', en: 'Before', ja: '前', zh: '前' },
      disclaimer: { ko: '촬영 조건', en: 'Photo conditions', ja: '撮影条件', zh: '拍摄条件' },
      consentConfirmed: true,
    }]

    expect(parsePublishedAppConfig(ready).treatments[0].beforeAfter).toEqual(ready.treatments[0].beforeAfter)
  })

  it.each([
    ['gallery', (config: typeof defaultAppConfig) => { config.treatments[0].gallery = [{ id: 'duplicate', image: '/a.jpg', alt: { ko: 'A', en: 'A', ja: 'A', zh: 'A' } }, { id: 'duplicate', image: '/b.jpg', alt: { ko: 'B', en: 'B', ja: 'B', zh: 'B' } }] }],
    ['videos', (config: typeof defaultAppConfig) => { config.treatments[0].videos = [{ id: 'duplicate', provider: 'youtube', url: 'https://youtube.com/watch?v=abc', title: { ko: 'A', en: 'A', ja: 'A', zh: 'A' } }, { id: 'duplicate', provider: 'vimeo', url: 'https://vimeo.com/123', title: { ko: 'B', en: 'B', ja: 'B', zh: 'B' } }] }],
    ['beforeAfter', (config: typeof defaultAppConfig) => { config.treatments[0].beforeAfter = [{ id: 'duplicate', beforeImage: '/before.jpg', afterImage: '/after.jpg', caption: { ko: 'A', en: 'A', ja: 'A', zh: 'A' }, disclaimer: { ko: 'A', en: 'A', ja: 'A', zh: 'A' }, consentConfirmed: false }, { id: 'duplicate', beforeImage: '/before-2.jpg', afterImage: '/after-2.jpg', caption: { ko: 'B', en: 'B', ja: 'B', zh: 'B' }, disclaimer: { ko: 'B', en: 'B', ja: 'B', zh: 'B' }, consentConfirmed: false }] }],
  ])('rejects duplicate IDs in %s media', (_name, mutate) => {
    const invalid = structuredClone(defaultAppConfig)
    mutate(invalid)
    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it.each([
    ['rejects a YouTube URL with a mismatched provider', 'vimeo', 'https://youtu.be/dQw4w9WgXcQ'],
    ['rejects an unsafe video URL in a draft', 'youtube', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ'],
  ] as const)('%s', (_name, provider, url) => {
    const invalid = structuredClone(defaultAppConfig)
    invalid.treatments[0].videos = [{
      id: 'video-1',
      provider,
      url,
      title: { ko: '영상', en: 'Video', ja: '動画', zh: '视频' },
    }]

    expect(() => parseAppConfig(invalid)).toThrow()
  })

  it('normalizes a valid video URL in saved configuration', () => {
    const draft = structuredClone(defaultAppConfig)
    draft.treatments[0].videos = [{
      id: 'video-1',
      provider: 'youtube',
      url: 'https://youtu.be/dQw4w9WgXcQ?si=share-token',
      title: { ko: '영상', en: 'Video', ja: '動画', zh: '视频' },
    }]

    expect(parseAppConfig(draft, { draft: true }).treatments[0].videos[0].url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  })

  it.each([
    ['duplicate treatment id', (config: typeof defaultAppConfig) => { config.treatments[1].id = config.treatments[0].id }],
    ['missing locale value', (config: typeof defaultAppConfig) => { config.treatments[0].name.zh = '' }],
    ['dangling treatment reference', (config: typeof defaultAppConfig) => { config.recommendations.lifting = ['missing-treatment'] }],
    ['fewer than three global treatments', (config: typeof defaultAppConfig) => { config.globalOrder = config.globalOrder.slice(0, 2) }],
  ])('rejects %s', (_name, mutate) => {
    const invalid = structuredClone(defaultAppConfig)
    mutate(invalid)
    expect(() => parseAppConfig(invalid)).toThrow()
  })
})
