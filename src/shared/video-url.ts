export type ParsedTreatmentVideoUrl = {
  provider: 'youtube' | 'vimeo'
  canonicalUrl: string
  embedUrl: string
  thumbnailUrl: string | null
}

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/
const VIMEO_VIDEO_ID = /^\d+$/

function unsupportedVideoUrl(): never {
  throw new Error('unsupported_video_url')
}

function hasUnsafeRawUrlSyntax(value: string): boolean {
  if (value.includes('\\')) return true

  const parts = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)(\/[^?#]*)?/.exec(value)
  if (!parts) return false

  const [, authority, rawPath = ''] = parts
  if (authority.includes(':')) return true

  return rawPath.split('/').some(segment => /^(?:\.|%2e)+$/i.test(segment))
}

function parseYouTube(url: URL): ParsedTreatmentVideoUrl {
  let videoId: string | null = null

  if (url.hostname === 'youtu.be') {
    videoId = /^\/([A-Za-z0-9_-]{11})$/.exec(url.pathname)?.[1] ?? null
  } else if (url.pathname === '/watch') {
    const ids = url.searchParams.getAll('v')
    videoId = ids.length === 1 ? ids[0] : null
  } else {
    videoId = /^\/shorts\/([A-Za-z0-9_-]{11})$/.exec(url.pathname)?.[1] ?? null
  }

  if (!videoId || !YOUTUBE_VIDEO_ID.test(videoId)) unsupportedVideoUrl()

  return {
    provider: 'youtube',
    canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  }
}

function parseVimeo(url: URL): ParsedTreatmentVideoUrl {
  const videoId = /^\/(\d+)$/.exec(url.pathname)?.[1] ?? null

  if (!videoId || !VIMEO_VIDEO_ID.test(videoId)) unsupportedVideoUrl()

  return {
    provider: 'vimeo',
    canonicalUrl: `https://vimeo.com/${videoId}`,
    embedUrl: `https://player.vimeo.com/video/${videoId}`,
    thumbnailUrl: null,
  }
}

export function parseTreatmentVideoUrl(value: string): ParsedTreatmentVideoUrl {
  if (/[\u0000-\u001F\u007F]/.test(value)) return unsupportedVideoUrl()

  const trimmedValue = value.trim()
  if (hasUnsafeRawUrlSyntax(trimmedValue)) return unsupportedVideoUrl()

  let url: URL
  try {
    url = new URL(trimmedValue)
  } catch {
    return unsupportedVideoUrl()
  }

  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) {
    return unsupportedVideoUrl()
  }

  const host = url.hostname.toLowerCase()
  if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    return parseYouTube(url)
  }
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    return parseVimeo(url)
  }

  return unsupportedVideoUrl()
}
