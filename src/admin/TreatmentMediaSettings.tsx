import { useEffect, useState } from 'react'
import type { BeforeAfterSet, Locale, LocalizedText, Treatment } from '../types'
import { parseTreatmentVideoUrl } from '../shared/video-url'
import type { AssetPurpose } from './api'
import { createMediaItemId, moveMediaItem, removeMediaItem } from './treatment-editor'
import './treatment-media-settings.css'

const MAX_GALLERY = 10
const MAX_VIDEOS = 5
const MAX_BEFORE_AFTER = 10
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
const languageNames: Record<Locale, string> = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文' }

type Props = {
  treatment: Treatment
  locale: Locale
  onChange: (change: (treatment: Treatment) => Treatment) => void
  upload: (file: File, purpose: AssetPurpose) => Promise<string>
  setStatus: (message: string) => void
}

const localized = (value: string): LocalizedText => ({ ko: value, en: value, ja: value, zh: value })
const emptyLocalized = (): LocalizedText => ({ ko: '', en: '', ja: '', zh: '' })
const fileLabel = (file: File) => file.name.replace(/\.[^.]+$/, '') || '시술 이미지'

function imageProblem(file: File): string | null {
  if (!allowedImageTypes.has(file.type)) return '지원하지 않는 형식'
  if (file.size > MAX_IMAGE_BYTES) return '10MB 초과'
  return null
}

function comparisonReady(set: BeforeAfterSet): boolean {
  return Boolean(
    set.beforeImage && set.afterImage && set.consentConfirmed
    && Object.values(set.caption).every(value => value.trim())
    && Object.values(set.disclaimer).every(value => value.trim()),
  )
}

export default function TreatmentMediaSettings({ treatment, locale, onChange, upload, setStatus }: Props) {
  const [galleryUploading, setGalleryUploading] = useState(false)
  const [galleryError, setGalleryError] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [videoTitle, setVideoTitle] = useState('')
  const [videoError, setVideoError] = useState('')
  const [comparisonUploading, setComparisonUploading] = useState<Set<string>>(() => new Set())
  const [comparisonErrors, setComparisonErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    setGalleryError('')
    setVideoUrl('')
    setVideoTitle('')
    setVideoError('')
    setComparisonErrors({})
  }, [treatment.id])

  const change = (update: (value: Treatment) => Treatment) => {
    onChange(update)
  }

  const uploadGallery = async (files: FileList | null) => {
    if (!files?.length || galleryUploading) return
    setGalleryUploading(true)
    setGalleryError('')
    const failures: string[] = []
    const available = Math.max(0, MAX_GALLERY - treatment.gallery.length)
    const selectedFiles = Array.from(files)
    const acceptedFiles = selectedFiles.slice(0, available)
    selectedFiles.slice(available).forEach(file => failures.push(`${file.name} (최대 개수 초과)`))

    for (const file of acceptedFiles) {
      const problem = imageProblem(file)
      if (problem) {
        failures.push(`${file.name} (${problem})`)
        continue
      }
      try {
        const image = await upload(file, 'gallery')
        change(value => ({
          ...value,
          gallery: [...value.gallery, {
            id: createMediaItemId(value.gallery, 'gallery'),
            image,
            alt: localized(fileLabel(file)),
          }],
        }))
      } catch {
        failures.push(`${file.name} (업로드 실패)`)
      }
    }

    if (failures.length) {
      setGalleryError(`${failures.join(', ')} 파일은 추가하지 못했습니다. JPEG, PNG, WebP 파일(각 10MB 이하)로 다시 선택해 주세요.`)
      setStatus('일부 갤러리 이미지를 추가하지 못했습니다')
    } else {
      setStatus('갤러리 이미지가 추가되었습니다 · 초안을 저장해 주세요')
    }
    setGalleryUploading(false)
  }

  const addVideo = () => {
    setVideoError('')
    if (!videoTitle.trim()) {
      setVideoError('현재 편집 언어의 영상 제목을 입력해 주세요.')
      return
    }
    let parsed: ReturnType<typeof parseTreatmentVideoUrl>
    try {
      parsed = parseTreatmentVideoUrl(videoUrl)
    } catch {
      setVideoError('YouTube 또는 Vimeo의 공개 HTTPS 주소를 확인해 주세요.')
      return
    }
    const duplicate = treatment.videos.some(video => {
      try { return parseTreatmentVideoUrl(video.url).canonicalUrl === parsed.canonicalUrl } catch { return false }
    })
    if (duplicate) {
      setVideoError('이미 등록된 영상입니다. 다른 주소를 입력해 주세요.')
      return
    }
    change(value => ({
      ...value,
      videos: [...value.videos, {
        id: createMediaItemId(value.videos, 'video'),
        provider: parsed.provider,
        url: parsed.canonicalUrl,
        title: localized(videoTitle.trim()),
      }],
    }))
    setVideoUrl('')
    setVideoTitle('')
    setStatus('영상이 추가되었습니다 · 언어별 제목을 확인해 주세요')
  }

  const addBeforeAfter = () => {
    change(value => ({
      ...value,
      beforeAfter: [...value.beforeAfter, {
        id: createMediaItemId(value.beforeAfter, 'before-after'),
        beforeImage: '',
        afterImage: '',
        caption: emptyLocalized(),
        disclaimer: emptyLocalized(),
        consentConfirmed: false,
      }],
    }))
    setStatus('Before & After 세트가 추가되었습니다')
  }

  const uploadComparison = async (setId: string, file: File | undefined, purpose: 'before' | 'after') => {
    if (!file) return
    const operation = `${setId}:${purpose}`
    const problem = imageProblem(file)
    if (problem) {
      setComparisonErrors(value => ({ ...value, [operation]: `${file.name} 파일을 추가하지 못했습니다 (${problem}). JPEG, PNG, WebP 파일(10MB 이하)로 다시 선택해 주세요.` }))
      return
    }
    setComparisonErrors(value => ({ ...value, [operation]: '' }))
    setComparisonUploading(current => new Set(current).add(operation))
    try {
      const image = await upload(file, purpose)
      change(value => ({
        ...value,
        beforeAfter: value.beforeAfter.map(set => set.id === setId
          ? { ...set, [purpose === 'before' ? 'beforeImage' : 'afterImage']: image }
          : set),
      }))
      setStatus(`${purpose === 'before' ? 'Before' : 'After'} 이미지가 추가되었습니다 · 초안을 저장해 주세요`)
    } catch {
      setComparisonErrors(value => ({ ...value, [operation]: `${file.name} 업로드에 실패했습니다. 같은 파일을 다시 선택해 주세요.` }))
    } finally {
      setComparisonUploading(current => {
        const next = new Set(current)
        next.delete(operation)
        return next
      })
    }
  }

  return <section className="treatment-media-settings" aria-labelledby="media-settings-title">
    <header className="media-settings-heading">
      <div><h3 id="media-settings-title">시술 미디어</h3><p>{languageNames[locale]} 텍스트를 편집 중입니다. 언어 탭을 바꾸면 입력란도 함께 전환됩니다.</p></div>
    </header>

    <section className="media-section" aria-labelledby="gallery-heading">
      <header><div><h4 id="gallery-heading">추가 이미지</h4><p>상세 화면에서 대표 이미지 다음에 표시됩니다.</p></div><span>{treatment.gallery.length} / {MAX_GALLERY}</span></header>
      <label className="media-upload-control">
        <span>{galleryUploading ? '이미지 추가 중…' : '갤러리 이미지 추가'}</span>
        <input
          aria-label="갤러리 이미지 추가"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={galleryUploading || treatment.gallery.length >= MAX_GALLERY}
          onChange={event => { void uploadGallery(event.target.files); event.target.value = '' }}
        />
      </label>
      {treatment.gallery.length >= MAX_GALLERY && <p className="media-limit">갤러리는 최대 10장까지 등록할 수 있습니다.</p>}
      {galleryError && <p className="media-error" role="alert">{galleryError}</p>}
      {treatment.gallery.length === 0 ? <p className="media-empty">추가 이미지가 없습니다. 여러 장을 선택하면 선택한 순서대로 업로드됩니다.</p> : <div className="media-list">
        {treatment.gallery.map((item, index) => <article className="gallery-media-row" key={item.id}>
          <img src={item.image} alt={`갤러리 미리보기 ${index + 1}: ${item.alt[locale]}`} />
          <label>대체텍스트<input aria-label={`갤러리 ${index + 1} ${languageNames[locale]} 대체텍스트`} value={item.alt[locale]} onChange={event => change(value => ({ ...value, gallery: value.gallery.map(entry => entry.id === item.id ? { ...entry, alt: { ...entry.alt, [locale]: event.target.value } } : entry) }))}/></label>
          <div className="media-row-actions"><button aria-label={`갤러리 ${index + 1} 위로 이동`} disabled={index === 0} onClick={() => change(value => ({ ...value, gallery: moveMediaItem(value.gallery, index, -1) }))}>위로</button><button aria-label={`갤러리 ${index + 1} 아래로 이동`} disabled={index === treatment.gallery.length - 1} onClick={() => change(value => ({ ...value, gallery: moveMediaItem(value.gallery, index, 1) }))}>아래로</button><button aria-label={`갤러리 ${index + 1} 삭제`} onClick={() => change(value => ({ ...value, gallery: removeMediaItem(value.gallery, item.id) }))}>삭제</button></div>
        </article>)}
      </div>}
    </section>

    <section className="media-section" aria-labelledby="video-heading">
      <header><div><h4 id="video-heading">영상</h4><p>YouTube 또는 Vimeo 공개 주소를 등록하세요.</p></div><span>{treatment.videos.length} / {MAX_VIDEOS}</span></header>
      <div className="video-add-form">
        <label>영상 주소<input aria-label="영상 주소" type="url" inputMode="url" placeholder="https://youtu.be/…" value={videoUrl} onChange={event => setVideoUrl(event.target.value)}/></label>
        <label>영상 제목 <small>{languageNames[locale]}</small><input aria-label="영상 제목" value={videoTitle} onChange={event => setVideoTitle(event.target.value)}/></label>
        <button disabled={treatment.videos.length >= MAX_VIDEOS} onClick={addVideo}>영상 추가</button>
      </div>
      {treatment.videos.length >= MAX_VIDEOS && <p className="media-limit">영상은 최대 5개까지 등록할 수 있습니다.</p>}
      {videoError && <p className="media-error" role="alert">{videoError}</p>}
      {treatment.videos.length === 0 ? <p className="media-empty">등록된 영상이 없습니다. 재생은 고객이 선택한 뒤 시작됩니다.</p> : <div className="media-list">
        {treatment.videos.map((video, index) => {
          let thumbnail: string | null = null
          try { thumbnail = parseTreatmentVideoUrl(video.url).thumbnailUrl } catch { /* malformed drafts remain removable */ }
          return <article className="video-media-row" key={video.id}>
            <div className="video-provider">{thumbnail ? <img src={thumbnail} alt=""/> : <span aria-hidden="true">V</span>}<strong>{video.provider === 'youtube' ? 'YouTube' : 'Vimeo'}</strong><a href={video.url} target="_blank" rel="noreferrer">원본 보기</a></div>
            <label>제목<input aria-label={`영상 ${index + 1} ${languageNames[locale]} 제목`} value={video.title[locale]} onChange={event => change(value => ({ ...value, videos: value.videos.map(entry => entry.id === video.id ? { ...entry, title: { ...entry.title, [locale]: event.target.value } } : entry) }))}/></label>
            <div className="media-row-actions"><button aria-label={`영상 ${index + 1} 위로 이동`} disabled={index === 0} onClick={() => change(value => ({ ...value, videos: moveMediaItem(value.videos, index, -1) }))}>위로</button><button aria-label={`영상 ${index + 1} 아래로 이동`} disabled={index === treatment.videos.length - 1} onClick={() => change(value => ({ ...value, videos: moveMediaItem(value.videos, index, 1) }))}>아래로</button><button aria-label={`영상 ${index + 1} 삭제`} onClick={() => change(value => ({ ...value, videos: removeMediaItem(value.videos, video.id) }))}>삭제</button></div>
          </article>
        })}
      </div>}
    </section>

    <section className="media-section before-after-section" aria-labelledby="before-after-heading">
      <header><div><h4 id="before-after-heading">Before &amp; After</h4><p>환자 사용 동의를 확인한 사례만 게시할 수 있습니다.</p></div><span>{treatment.beforeAfter.length} / {MAX_BEFORE_AFTER}</span></header>
      <button className="add-comparison" disabled={treatment.beforeAfter.length >= MAX_BEFORE_AFTER} onClick={addBeforeAfter}>Before &amp; After 세트 추가</button>
      {treatment.beforeAfter.length >= MAX_BEFORE_AFTER && <p className="media-limit">Before &amp; After는 최대 10세트까지 등록할 수 있습니다.</p>}
      {treatment.beforeAfter.length === 0 ? <p className="media-empty">등록된 비교 사례가 없습니다. 세트를 추가해 두 이미지를 각각 등록하세요.</p> : <div className="comparison-list">
        {treatment.beforeAfter.map((set, index) => <article className="comparison-editor" key={set.id}>
          <header><div><h5>세트 {index + 1}</h5><p className={comparisonReady(set) ? 'readiness ready' : 'readiness'}>{comparisonReady(set) ? '게시 준비됨' : '초안 · 필수 항목을 확인하세요'}</p></div><div className="media-row-actions"><button aria-label={`세트 ${index + 1} 위로 이동`} disabled={index === 0} onClick={() => change(value => ({ ...value, beforeAfter: moveMediaItem(value.beforeAfter, index, -1) }))}>위로</button><button aria-label={`세트 ${index + 1} 아래로 이동`} disabled={index === treatment.beforeAfter.length - 1} onClick={() => change(value => ({ ...value, beforeAfter: moveMediaItem(value.beforeAfter, index, 1) }))}>아래로</button><button aria-label={`세트 ${index + 1} 삭제`} onClick={() => change(value => ({ ...value, beforeAfter: removeMediaItem(value.beforeAfter, set.id) }))}>삭제</button></div></header>
          <div className="comparison-images">
            {(['before', 'after'] as const).map(purpose => {
              const operation = `${set.id}:${purpose}`
              const image = purpose === 'before' ? set.beforeImage : set.afterImage
              const label = purpose === 'before' ? 'Before' : 'After'
              return <div className="comparison-image" key={purpose}>
                {image ? <img src={image} alt={`세트 ${index + 1} ${label} 미리보기`}/> : <div className="image-placeholder">{label} 이미지 없음</div>}
                <label className="media-upload-control"><span>{comparisonUploading.has(operation) ? `${label} 업로드 중…` : `${label} 이미지 ${image ? '변경' : '추가'}`}</span><input aria-label={`세트 ${index + 1} ${label} 이미지`} type="file" accept="image/jpeg,image/png,image/webp" disabled={comparisonUploading.has(operation)} onChange={event => { void uploadComparison(set.id, event.target.files?.[0], purpose); event.target.value = '' }}/></label>
                {comparisonErrors[operation] && <p className="media-error" role="alert">{comparisonErrors[operation]}</p>}
              </div>
            })}
          </div>
          <div className="comparison-copy">
            <label>사례 설명 <small>{languageNames[locale]}</small><textarea aria-label={`세트 ${index + 1} ${languageNames[locale]} 설명`} rows={2} value={set.caption[locale]} onChange={event => change(value => ({ ...value, beforeAfter: value.beforeAfter.map(entry => entry.id === set.id ? { ...entry, caption: { ...entry.caption, [locale]: event.target.value } } : entry) }))}/></label>
            <label>촬영 조건 및 안내 <small>{languageNames[locale]}</small><textarea aria-label={`세트 ${index + 1} ${languageNames[locale]} 촬영 조건 및 안내`} rows={3} value={set.disclaimer[locale]} onChange={event => change(value => ({ ...value, beforeAfter: value.beforeAfter.map(entry => entry.id === set.id ? { ...entry, disclaimer: { ...entry.disclaimer, [locale]: event.target.value } } : entry) }))}/></label>
          </div>
          <label className="consent-check"><input aria-label={`세트 ${index + 1} 사용 동의 확인`} type="checkbox" checked={set.consentConfirmed} onChange={event => change(value => ({ ...value, beforeAfter: value.beforeAfter.map(entry => entry.id === set.id ? { ...entry, consentConfirmed: event.target.checked } : entry) }))}/><span><strong>이미지 사용 동의를 확인했습니다</strong><small>게시 전에 환자 또는 권리자의 사용 범위를 다시 확인하세요.</small></span></label>
        </article>)}
      </div>}
    </section>
  </section>
}
