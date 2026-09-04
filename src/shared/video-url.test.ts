import { describe, expect, it } from 'vitest'
import { parseTreatmentVideoUrl } from './video-url'

describe('parseTreatmentVideoUrl', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'],
    ['https://youtu.be/dQw4w9WgXcQ?si=share-token', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'],
    ['https://youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'],
    ['https://vimeo.com/123456789?share=copy', 'vimeo', 'https://vimeo.com/123456789', 'https://player.vimeo.com/video/123456789', null],
    ['https://www.vimeo.com/123456789', 'vimeo', 'https://vimeo.com/123456789', 'https://player.vimeo.com/video/123456789', null],
  ])('canonicalizes safe share URL %s', (value, provider, canonicalUrl, embedUrl, thumbnailUrl) => {
    expect(parseTreatmentVideoUrl(value)).toEqual({ provider, canonicalUrl, embedUrl, thumbnailUrl })
  })

  it.each([
    'javascript:alert(1)',
    'http://youtube.com/watch?v=dQw4w9WgXcQ',
    'https://user:password@youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/watch?v=dQw4w9WgXcQ&v=abcdefghijk',
    'https://youtube.com/watch?v=dQw4w9WgXcQ#other-video',
    'https://youtube.com/watch?v=too-short',
    'https://youtube.com/embed/dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ/extra',
    'https://youtu.be//dQw4w9WgXcQ',
    'https://youtube.com//shorts/dQw4w9WgXcQ',
    'https://vimeo.com/not-a-number',
    'https://vimeo.com/123456789/extra',
    'https://vimeo.com//123456789',
    'https://player.vimeo.com/video/123456789',
    'https://youtube.com/a/../watch?v=dQw4w9WgXcQ',
    'https://youtube.com/a/%2e%2e/watch?v=dQw4w9WgXcQ',
    'https://youtube.com/a/%2E./watch?v=dQw4w9WgXcQ',
    'https://youtube.com\\watch?v=dQw4w9WgXcQ',
    'https://youtube.com:443/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/a/../123456789',
    'https://vimeo.com/a/%2E%2e/123456789',
    'https://vimeo.com:443/123456789',
    'https://youtube.com/watch?v=dQw4w9WgXcQ\n',
    ' https://youtube.com:443/watch?v=dQw4w9WgXcQ',
    ' https://youtube.com/a/../watch?v=dQw4w9WgXcQ',
    'https://youtube.com:443/watch?v=dQw4w9WgXcQ ',
    'https://youtube.com/a/../watch?v=dQw4w9WgXcQ ',
  ])('rejects unsupported URL %s', value => {
    expect(() => parseTreatmentVideoUrl(value)).toThrow('unsupported_video_url')
  })
})
