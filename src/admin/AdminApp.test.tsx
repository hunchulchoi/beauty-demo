import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import AdminApp from './AdminApp'

const authenticate = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  await user.click(await screen.findByRole('button', { name: '시술·패키지' }))
}

describe('AdminApp', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('logs in and loads the two-step recommendation editor', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
    const user = userEvent.setup()
    render(<AdminApp />)

    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))

    expect(await screen.findByRole('heading', { name: '추천 설정' })).toBeVisible()
    expect(screen.getByRole('button', { name: '1단계' })).toBeVisible()
    expect(screen.getByRole('button', { name: '2단계' })).toBeVisible()
    expect(screen.getByRole('button', { name: '리프팅' })).toBeVisible()
  })

  it('reorders with accessible controls and saves a draft', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ version: 3, status: 'draft', config: defaultAppConfig }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByRole('heading', { name: '추천 설정' })

    const firstCard = screen.getAllByTestId('ranked-treatment')[0]
    fireEvent.click(firstCard.querySelector('button[aria-label="아래로 이동"]')!)
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const savedBody = JSON.parse(fetchMock.mock.calls[2][1].body)
    expect(savedBody.expectedVersion).toBe(2)
    expect(savedBody.config.recommendations.lifting[0]).not.toBe(defaultAppConfig.recommendations.lifting[0])
  })

  it('uploads a treatment image and saves its MinIO URL', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/eclat/new.webp' }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ version: 3, status: 'draft', config: defaultAppConfig }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByRole('heading', { name: '추천 설정' })

    await user.upload(screen.getByLabelText('Ultherapy Prime 이미지 변경'), new File(['image'], 'new.webp', { type: 'image/webp' }))
    expect((fetchMock.mock.calls[2][1].body as FormData).get('purpose')).toBe('cover')
    await user.click(screen.getByRole('button', { name: '초안 저장' }))
    const savedBody = JSON.parse(fetchMock.mock.calls[3][1].body)
    expect(savedBody.config.treatments.find((item: { id: string }) => item.id === 'ultherapy-prime').image).toBe('https://s3.example/eclat/new.webp')
  })

  it('tests combined survey selections against the unsaved recommendation settings', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByRole('heading', { name: '추천 설정' })

    await user.click(screen.getByRole('button', { name: '테스트 해보기' }))
    const tester = screen.getByRole('dialog', { name: '추천 테스트' })
    expect(tester).toBeVisible()

    await user.click(screen.getByRole('checkbox', { name: '리프팅' }))
    await user.click(screen.getByRole('checkbox', { name: '탄력 개선' }))

    expect(screen.getByText('선택 2개')).toBeVisible()
    const results = screen.getAllByTestId('test-recommendation')
    expect(results).toHaveLength(3)
    expect(results[0]).toHaveTextContent('Ultherapy Prime')

    await user.click(screen.getByRole('button', { name: '테스트 닫기' }))
    expect(screen.queryByRole('dialog', { name: '추천 테스트' })).not.toBeInTheDocument()
  })

  it('opens statistics and returns to recommendation settings after a statistics error', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockRejectedValueOnce(new Error('offline'))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByRole('heading', { name: '추천 설정' })
    await user.click(screen.getByRole('button', { name: '통계' }))
    expect(await screen.findByRole('button', { name: '통계 다시 불러오기' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '추천 설정' }))
    expect(screen.getByRole('heading', { name: '추천 설정' })).toBeVisible()
  })

  it('logs out and returns to the administrator login', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByRole('heading', { name: '추천 설정' })

    await user.click(screen.getByRole('button', { name: '로그아웃' }))

    expect(screen.getByRole('heading', { name: '관리자 로그인' })).toBeVisible()
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'DELETE' })
  })

  it('edits packages and archives a treatment in the treatment settings draft', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await user.click(await screen.findByRole('button', { name: '시술·패키지' }))

    const price = screen.getByLabelText('300샷 가격')
    await user.clear(price)
    await user.type(price, '₩990,000')
    await user.click(screen.getByRole('button', { name: 'Ultherapy Prime 숨기기' }))
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    const savedBody = JSON.parse(fetchMock.mock.calls[2][1].body)
    expect(savedBody.config.treatments[0].prices[0].price).toBe('₩990,000')
    expect(savedBody.config.treatments[0].visible).toBe(false)
  })

  it('previews AI translations and applies them only after confirmation', async () => {
    const suggestion = {
      en: { name: 'AI English', subtitle: 'English subtitle', description: 'English description', benefits: ['English benefit'], candidate: 'English candidate', packageLabels: ['English package'] },
      ja: { name: 'AI 日本語', subtitle: '日本語 subtitle', description: '日本語 description', benefits: ['日本語 benefit'], candidate: '日本語 candidate', packageLabels: ['日本語 package'] },
      zh: { name: 'AI 中文', subtitle: '中文 subtitle', description: '中文 description', benefits: ['中文 benefit'], candidate: '中文 candidate', packageLabels: ['中文 package'] },
    }
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json(suggestion))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'correct-password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await user.click(await screen.findByRole('button', { name: '시술·패키지' }))
    await user.click(screen.getByRole('button', { name: 'AI 번역 추천' }))

    expect(await screen.findByText('AI English')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '번역 적용' }))
    await user.click(screen.getByRole('button', { name: '초안 저장' }))
    const savedBody = JSON.parse(fetchMock.mock.calls[3][1].body)
    expect(savedBody.config.treatments[0].name.en).toBe('AI English')
  })

  it('uploads gallery images in order, reorders them accessibly, and saves localized alt text', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/gallery/first.webp' }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/gallery/second.webp' }, { status: 201 }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    await user.upload(screen.getByLabelText('갤러리 이미지 추가'), [
      new File(['first'], 'first.webp', { type: 'image/webp' }),
      new File(['second'], 'second.webp', { type: 'image/webp' }),
    ])

    expect(await screen.findAllByRole('img', { name: /갤러리 미리보기/ })).toHaveLength(2)
    expect((fetchMock.mock.calls[2][1].body as FormData).get('purpose')).toBe('gallery')
    expect((fetchMock.mock.calls[3][1].body as FormData).get('purpose')).toBe('gallery')
    await user.click(screen.getByRole('button', { name: '갤러리 1 아래로 이동' }))
    const alt = screen.getByLabelText('갤러리 2 한국어 대체텍스트')
    await user.clear(alt)
    await user.type(alt, '상담실 시술 장면')
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    const saved = JSON.parse(fetchMock.mock.calls[4][1].body).config.treatments[0].gallery
    expect(saved.map((item: { image: string }) => item.image)).toEqual([
      'https://s3.example/gallery/second.webp',
      'https://s3.example/gallery/first.webp',
    ])
    expect(saved[1].alt).toEqual(expect.objectContaining({ ko: '상담실 시술 장면', en: 'first', ja: 'first', zh: 'first' }))
    expect(new Set(saved.map((item: { id: string }) => item.id)).size).toBe(2)
  })

  it('keeps successful gallery uploads and explains failed filenames and supported formats', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/gallery/kept.jpg' }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ error: 'upload_failed' }, { status: 500 }))
    const user = userEvent.setup({ applyAccept: false })
    render(<AdminApp />)
    await authenticate(user)

    const oversized = new File(['large'], 'oversized.webp', { type: 'image/webp' })
    Object.defineProperty(oversized, 'size', { value: 10 * 1024 * 1024 + 1 })

    await user.upload(screen.getByLabelText('갤러리 이미지 추가'), [
      new File(['kept'], 'kept.jpg', { type: 'image/jpeg' }),
      new File(['failed'], 'failed.png', { type: 'image/png' }),
      new File(['heic'], 'iphone.heic', { type: 'image/heic' }),
      oversized,
    ])

    expect(await screen.findByRole('img', { name: /갤러리 미리보기 1/ })).toBeVisible()
    expect(screen.getByRole('alert')).toHaveTextContent('failed.png')
    expect(screen.getByRole('alert')).toHaveTextContent('iphone.heic')
    expect(screen.getByRole('alert')).toHaveTextContent('oversized.webp')
    expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG, WebP')
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('normalizes videos, blocks duplicates, preserves per-language titles, and removes entries', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    await user.type(screen.getByLabelText('영상 주소'), 'https://youtu.be/dQw4w9WgXcQ?t=14')
    await user.type(screen.getByLabelText('영상 제목'), '울쎄라 소개')
    await user.click(screen.getByRole('button', { name: '영상 추가' }))
    expect(screen.getByText('YouTube')).toBeVisible()

    await user.type(screen.getByLabelText('영상 주소'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    await user.type(screen.getByLabelText('영상 제목'), '중복 영상')
    await user.click(screen.getByRole('button', { name: '영상 추가' }))
    expect(screen.getByRole('alert')).toHaveTextContent('이미 등록된 영상')

    await user.click(screen.getByRole('tab', { name: 'English' }))
    const englishTitle = screen.getByLabelText('영상 1 English 제목')
    await user.clear(englishTitle)
    await user.type(englishTitle, 'Ultherapy introduction')
    await user.click(screen.getByRole('button', { name: '초안 저장' }))
    const saved = JSON.parse(fetchMock.mock.calls[2][1].body).config.treatments[0].videos[0]
    expect(saved.url).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    expect(saved.title).toEqual({ ko: '울쎄라 소개', en: 'Ultherapy introduction', ja: '울쎄라 소개', zh: '울쎄라 소개' })

    await user.click(screen.getByRole('button', { name: '영상 1 삭제' }))
    expect(screen.queryByText('YouTube')).not.toBeInTheDocument()
  })

  it('configures a complete Before & After set and names incomplete publish requirements', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/before.jpg' }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/after.jpg' }, { status: 201 }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    await user.click(screen.getByRole('button', { name: 'Before & After 세트 추가' }))
    await user.upload(screen.getByLabelText('세트 1 Before 이미지'), new File(['before'], 'before.jpg', { type: 'image/jpeg' }))
    await user.upload(screen.getByLabelText('세트 1 After 이미지'), new File(['after'], 'after.jpg', { type: 'image/jpeg' }))
    await user.type(screen.getByLabelText('세트 1 한국어 설명'), '시술 4주 후')
    await user.type(screen.getByLabelText('세트 1 한국어 촬영 조건 및 안내'), '동일 조명에서 촬영했으며 결과는 개인마다 다릅니다.')
    await user.click(screen.getByLabelText('세트 1 사용 동의 확인'))
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    const saved = JSON.parse(fetchMock.mock.calls[4][1].body).config.treatments[0].beforeAfter[0]
    expect(saved).toEqual(expect.objectContaining({
      beforeImage: 'https://s3.example/before.jpg',
      afterImage: 'https://s3.example/after.jpg',
      consentConfirmed: true,
    }))
    expect((fetchMock.mock.calls[2][1].body as FormData).get('purpose')).toBe('before')
    expect((fetchMock.mock.calls[3][1].body as FormData).get('purpose')).toBe('after')

    await user.click(screen.getByRole('button', { name: '게시' }))
    expect(screen.getByRole('status')).toHaveTextContent('Before & After 세트 1')
    expect(screen.getByRole('status')).toHaveTextContent('모든 언어')
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  it('disables additions at each media limit and explains the maximum', async () => {
    const localized = { ko: '문구', en: 'Text', ja: '文言', zh: '文本' }
    const limited = structuredClone(defaultAppConfig)
    limited.treatments[0].gallery = Array.from({ length: 10 }, (_, index) => ({ id: `g-${index}`, image: `/gallery-${index}.jpg`, alt: localized }))
    limited.treatments[0].videos = Array.from({ length: 5 }, (_, index) => ({ id: `v-${index}`, provider: 'vimeo' as const, url: `https://vimeo.com/${1000 + index}`, title: localized }))
    limited.treatments[0].beforeAfter = Array.from({ length: 10 }, (_, index) => ({ id: `ba-${index}`, beforeImage: '', afterImage: '', caption: { ko: '', en: '', ja: '', zh: '' }, disclaimer: { ko: '', en: '', ja: '', zh: '' }, consentConfirmed: false }))
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: { version: 2, status: 'draft', config: limited }, published: null }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    expect(screen.getByLabelText('갤러리 이미지 추가')).toBeDisabled()
    expect(screen.getByRole('button', { name: '영상 추가' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Before & After 세트 추가' })).toBeDisabled()
    expect(screen.getByText('갤러리는 최대 10장까지 등록할 수 있습니다.')).toBeVisible()
    expect(screen.getByText('영상은 최대 5개까지 등록할 수 있습니다.')).toBeVisible()
    expect(screen.getByText('Before & After는 최대 10세트까지 등록할 수 있습니다.')).toBeVisible()
  })

  it('saves unsaved complete media before publishing the returned draft version', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/before-ready.jpg' }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ publicUrl: 'https://s3.example/after-ready.jpg' }, { status: 201 }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: JSON.parse(init.body).version, status: 'published', config: defaultAppConfig }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    await user.click(screen.getByRole('button', { name: 'Before & After 세트 추가' }))
    await user.upload(screen.getByLabelText('세트 1 Before 이미지'), new File(['before'], 'before.jpg', { type: 'image/jpeg' }))
    await user.upload(screen.getByLabelText('세트 1 After 이미지'), new File(['after'], 'after.jpg', { type: 'image/jpeg' }))
    const localeCopy = {
      한국어: ['시술 4주 후', '동일한 조명에서 촬영했으며 결과는 개인마다 다릅니다.'],
      English: ['Four weeks after treatment', 'Photographed under the same lighting; individual results vary.'],
      日本語: ['施術4週間後', '同じ照明で撮影し、結果には個人差があります。'],
      中文: ['治疗四周后', '在相同光线下拍摄，效果因人而异。'],
    }
    for (const [language, [caption, disclaimer]] of Object.entries(localeCopy)) {
      if (language !== '한국어') await user.click(screen.getByRole('tab', { name: language }))
      fireEvent.change(screen.getByLabelText(`세트 1 ${language} 설명`), { target: { value: caption } })
      fireEvent.change(screen.getByLabelText(`세트 1 ${language} 촬영 조건 및 안내`), { target: { value: disclaimer } })
    }
    await user.click(screen.getByLabelText('세트 1 사용 동의 확인'))
    await user.click(screen.getByRole('button', { name: '게시' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(6))
    expect(fetchMock.mock.calls[4][0]).toBe('/api/admin/config')
    const savedBody = JSON.parse(fetchMock.mock.calls[4][1].body)
    expect(savedBody.expectedVersion).toBe(2)
    expect(savedBody.config.treatments[0].beforeAfter[0]).toEqual(expect.objectContaining({
      beforeImage: 'https://s3.example/before-ready.jpg',
      afterImage: 'https://s3.example/after-ready.jpg',
      consentConfirmed: true,
      caption: { ko: '시술 4주 후', en: 'Four weeks after treatment', ja: '施術4週間後', zh: '治疗四周后' },
    }))
    expect(fetchMock.mock.calls[5][0]).toBe('/api/admin/config/publish')
    expect(JSON.parse(fetchMock.mock.calls[5][1].body)).toEqual({ version: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('v3 게시됨')
  })

  it('does not let a completed upload overwrite edits made before switching treatments', async () => {
    let resolveUpload!: (response: Response) => void
    const pendingUpload = new Promise<Response>(resolve => { resolveUpload = resolve })
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockReturnValueOnce(pendingUpload)
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    await user.upload(screen.getByLabelText('갤러리 이미지 추가'), new File(['image'], 'later.webp', { type: 'image/webp' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3))
    const firstPrice = screen.getByLabelText('300샷 가격')
    await user.clear(firstPrice)
    await user.type(firstPrice, '₩777,000')
    await user.click(screen.getByText('Thermage FLX').closest('button')!)
    const secondSubtitle = screen.getByLabelText('한 줄 설명')
    await user.clear(secondSubtitle)
    await user.type(secondSubtitle, '새로운 써마지 소개')

    resolveUpload(Response.json({ publicUrl: 'https://s3.example/gallery/later.webp' }, { status: 201 }))
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('갤러리 이미지가 추가되었습니다'))
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    const saved = JSON.parse(fetchMock.mock.calls[3][1].body).config
    expect(saved.treatments[0].prices[0].price).toBe('₩777,000')
    expect(saved.treatments[0].gallery[0].image).toBe('https://s3.example/gallery/later.webp')
    expect(saved.treatments[1].subtitle.ko).toBe('새로운 써마지 소개')
  })

  it('keeps simultaneous Before and After uploads independently busy', async () => {
    let resolveBefore!: (response: Response) => void
    let resolveAfter!: (response: Response) => void
    const pendingBefore = new Promise<Response>(resolve => { resolveBefore = resolve })
    const pendingAfter = new Promise<Response>(resolve => { resolveAfter = resolve })
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockReturnValueOnce(pendingBefore)
      .mockReturnValueOnce(pendingAfter)
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)
    await user.click(screen.getByRole('button', { name: 'Before & After 세트 추가' }))

    const beforeInput = screen.getByLabelText('세트 1 Before 이미지')
    const afterInput = screen.getByLabelText('세트 1 After 이미지')
    await user.upload(beforeInput, new File(['before'], 'before.jpg', { type: 'image/jpeg' }))
    await waitFor(() => expect(beforeInput).toBeDisabled())
    expect(afterInput).toBeEnabled()
    await user.upload(afterInput, new File(['after'], 'after.jpg', { type: 'image/jpeg' }))
    await waitFor(() => { expect(beforeInput).toBeDisabled(); expect(afterInput).toBeDisabled() })

    resolveBefore(Response.json({ publicUrl: 'https://s3.example/before.jpg' }, { status: 201 }))
    await waitFor(() => { expect(beforeInput).toBeEnabled(); expect(afterInput).toBeDisabled() })
    resolveAfter(Response.json({ publicUrl: 'https://s3.example/after.jpg' }, { status: 201 }))
    await waitFor(() => { expect(beforeInput).toBeEnabled(); expect(afterInput).toBeEnabled() })
  })

  it('activates gallery ordering controls with Enter and Space', async () => {
    const configured = structuredClone(defaultAppConfig)
    configured.treatments[0].gallery = [
      { id: 'gallery-a', image: '/a.jpg', alt: { ko: '첫 사진', en: 'First', ja: '最初', zh: '第一张' } },
      { id: 'gallery-b', image: '/b.jpg', alt: { ko: '두 번째 사진', en: 'Second', ja: '二番目', zh: '第二张' } },
    ]
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: { version: 2, status: 'draft', config: configured }, published: null }))
    const user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)

    screen.getByRole('button', { name: '갤러리 1 아래로 이동' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('img', { name: /갤러리 미리보기/ })[0]).toHaveAttribute('src', '/b.jpg')
    screen.getByRole('button', { name: '갤러리 1 아래로 이동' }).focus()
    await user.keyboard('[Space]')
    expect(screen.getAllByRole('img', { name: /갤러리 미리보기/ })[0]).toHaveAttribute('src', '/a.jpg')
  })

  it('reloads the newest published version after save and publish, then saves without conflict', async () => {
    const staleDraftConfig = structuredClone(defaultAppConfig)
    staleDraftConfig.treatments[0].prices[0].price = '₩111,000'
    const publishedConfig = structuredClone(defaultAppConfig)
    publishedConfig.treatments[0].prices[0].price = '₩888,000'
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 3, status: 'draft', config: JSON.parse(init.body).config }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 4, status: 'draft', config: JSON.parse(init.body).config }))
      .mockResolvedValueOnce(Response.json({ version: 4, status: 'published', config: publishedConfig }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(Response.json({
        draft: { version: 3, status: 'draft', config: staleDraftConfig },
        published: { version: 4, status: 'published', config: publishedConfig },
      }))
      .mockImplementationOnce(async (_url, init) => Response.json({ version: 5, status: 'draft', config: JSON.parse(init.body).config }))

    let user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)
    fireEvent.change(screen.getByLabelText('300샷 가격'), { target: { value: '₩888,000' } })
    await user.click(screen.getByRole('button', { name: '초안 저장' }))
    expect(await screen.findByText('초안 v3 저장됨')).toBeVisible()
    await user.click(screen.getByRole('button', { name: '게시' }))
    expect(await screen.findByText('v4 게시됨')).toBeVisible()

    cleanup()
    user = userEvent.setup()
    render(<AdminApp />)
    await authenticate(user)
    expect(screen.getByLabelText('300샷 가격')).toHaveValue('₩888,000')
    fireEvent.change(screen.getByLabelText('300샷 가격'), { target: { value: '₩999,000' } })
    await user.click(screen.getByRole('button', { name: '초안 저장' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(8))
    const nextSave = JSON.parse(fetchMock.mock.calls[7][1].body)
    expect(nextSave.expectedVersion).toBe(4)
    expect(nextSave.config.treatments[0].prices[0].price).toBe('₩999,000')
    expect(screen.getByRole('status')).toHaveTextContent('초안 v5 저장됨')
  })
})
