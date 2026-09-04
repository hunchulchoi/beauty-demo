import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { localize } from './lib/i18n'
import { parseTreatmentVideoUrl } from './shared/video-url'
import type { Locale, Treatment } from './types'
import './treatment-media.css'

const copy: Record<Locale, {
  gallery: string
  videos: string
  beforeAfter: string
  viewImage: (index: number) => string
  play: string
  before: string
  after: string
}> = {
  ko: {
    gallery: '갤러리', videos: '시술 소개 영상', beforeAfter: 'Before & After',
    viewImage: index => `${['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][index] ?? index + 1} 번째 이미지 보기`, play: '재생', before: 'Before', after: 'After',
  },
  en: {
    gallery: 'Gallery', videos: 'Treatment videos', beforeAfter: 'Before & After',
    viewImage: index => `View image ${index + 1}`, play: 'Play', before: 'Before', after: 'After',
  },
  ja: {
    gallery: 'ギャラリー', videos: '施術紹介動画', beforeAfter: 'Before & After',
    viewImage: index => `${index + 1}枚目の画像を見る`, play: '再生', before: 'Before', after: 'After',
  },
  zh: {
    gallery: '图片集', videos: '治疗介绍视频', beforeAfter: 'Before & After',
    viewImage: index => `查看第 ${index + 1} 张图片`, play: '播放', before: 'Before', after: 'After',
  },
}

function localizeMediaLabel(value: Record<Locale, string>, locale: Locale): string {
  return localize(value, locale)
}

export default function TreatmentMedia({ treatment, locale }: { treatment: Treatment, locale: Locale }) {
  const [activeGalleryId, setActiveGalleryId] = useState(treatment.gallery[0]?.id ?? '')
  const [activeVideoIds, setActiveVideoIds] = useState<Set<string>>(() => new Set())
  const [videoToFocus, setVideoToFocus] = useState<string | null>(null)
  const iframeRefs = useRef(new Map<string, HTMLIFrameElement>())
  const labels = copy[locale]
  const activeGallery = treatment.gallery.find(item => item.id === activeGalleryId) ?? treatment.gallery[0]
  const validVideos = useMemo(() => treatment.videos.flatMap(video => {
    try {
      return [{ video, parsed: parseTreatmentVideoUrl(video.url) }]
    } catch {
      return []
    }
  }), [treatment.videos])
  const readyBeforeAfter = treatment.beforeAfter.filter(item => item.consentConfirmed && item.beforeImage && item.afterImage)

  useLayoutEffect(() => {
    if (!videoToFocus) return
    iframeRefs.current.get(videoToFocus)?.focus()
    setVideoToFocus(null)
  }, [videoToFocus])

  if (!activeGallery && !validVideos.length && !readyBeforeAfter.length) return null

  return <div className="treatment-media">
    {activeGallery && <section className="treatment-media-section treatment-gallery" aria-labelledby="treatment-gallery-title">
      <h3 id="treatment-gallery-title">{labels.gallery}</h3>
      <figure className="treatment-gallery-active">
        <img src={activeGallery.image} alt={localizeMediaLabel(activeGallery.alt, locale)} loading="eager" decoding="async" />
      </figure>
      {treatment.gallery.length > 1 && <ul className="treatment-gallery-thumbnails" aria-label={labels.gallery}>
        {treatment.gallery.map((image, index) => <li key={image.id}><button type="button" className="treatment-gallery-thumbnail" aria-label={labels.viewImage(index)} aria-pressed={activeGallery.id === image.id} onClick={() => setActiveGalleryId(image.id)}>
          <img src={image.image} alt="" loading="lazy" decoding="async" />
          <span className="sr-only">{localizeMediaLabel(image.alt, locale)}</span>
        </button></li>)}
      </ul>}
    </section>}

    {!!validVideos.length && <section className="treatment-media-section treatment-videos" aria-labelledby="treatment-videos-title">
      <h3 id="treatment-videos-title">{labels.videos}</h3>
      <div className="treatment-video-list">
        {validVideos.map(({ video, parsed }) => {
          const title = localizeMediaLabel(video.title, locale)
          const isActive = activeVideoIds.has(video.id)
          return <article className="treatment-video" key={video.id}>
            {isActive
              ? <iframe ref={element => { if (element) iframeRefs.current.set(video.id, element); else iframeRefs.current.delete(video.id) }} title={title} src={parsed.embedUrl} tabIndex={0} loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="no-referrer" allowFullScreen />
              : <button type="button" className="treatment-video-cover" aria-label={`${title} ${labels.play}`} onClick={() => { setVideoToFocus(video.id); setActiveVideoIds(ids => new Set(ids).add(video.id)) }}>
                <span>{title}</span><small>{labels.play}</small>
              </button>}
          </article>
        })}
      </div>
    </section>}

    {!!readyBeforeAfter.length && <section className="treatment-media-section treatment-before-after" aria-labelledby="treatment-before-after-title">
      <h3 id="treatment-before-after-title">{labels.beforeAfter}</h3>
      <div className="treatment-before-after-list">
        {readyBeforeAfter.map((comparison, index) => {
          const caption = localizeMediaLabel(comparison.caption, locale)
          const disclaimer = localizeMediaLabel(comparison.disclaimer, locale)
          return <figure className="treatment-comparison" key={comparison.id}>
            <div className="treatment-comparison-images">
              <div><span>{labels.before}</span><img src={comparison.beforeImage} alt={`${caption} — ${labels.before}`} loading="lazy" decoding="async" /></div>
              <div><span>{labels.after}</span><img src={comparison.afterImage} alt={`${caption} — ${labels.after}`} loading="lazy" decoding="async" /></div>
            </div>
            <figcaption><strong>{caption}</strong><small>{disclaimer}</small>{readyBeforeAfter.length > 1 && <span className="sr-only">{index + 1}</span>}</figcaption>
          </figure>
        })}
      </div>
    </section>}
  </div>
}
