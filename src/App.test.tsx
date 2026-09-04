import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { defaultAppConfig } from './shared/app-config'

describe('consultation journey', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('completes a Korean survey, opens the catalog, and resets', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByRole('button', { name: '한국어' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'English' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    await user.click(screen.getByRole('checkbox', { name: /리프팅/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('checkbox', { name: /탄력 개선/ }))
    await user.click(screen.getByRole('button', { name: '추천 결과 보기' }))

    expect(screen.getByRole('heading', { name: '당신을 위한 추천' })).toBeVisible()
    expect(screen.getByText('Ultherapy Prime')).toBeVisible()

    await user.click(screen.getByRole('button', { name: '전체 메뉴 보기' }))
    expect(screen.getByRole('heading', { name: '시술 메뉴' })).toBeVisible()
    expect(screen.getAllByText('나를 위한 추천').length).toBeGreaterThan(0)

    await user.click(screen.getByRole('button', { name: '처음부터' }))
    expect(screen.getByRole('button', { name: '시작하기' })).toBeVisible()
  })

  it('switches the survey to Japanese and requires a selection', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '日本語' }))
    expect(screen.getByRole('button', { name: '相談を始める' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: '相談を始める' }))

    expect(screen.getByRole('heading', { name: '今日、最も改善したいことは何ですか？' })).toBeVisible()
    expect(screen.getByRole('button', { name: '次へ' })).toBeDisabled()
  })

  it('returns from the first survey step to the welcome screen', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    await user.click(screen.getByRole('button', { name: /이전/ }))

    expect(screen.getByRole('button', { name: '시작하기' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: '편한 언어를 선택해 주세요' })).not.toBeInTheDocument()
  })

  it('localizes the selected option count', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    await user.click(screen.getByRole('checkbox', { name: /리프팅/ }))

    expect(screen.getByText('1개 선택')).toBeVisible()
    expect(screen.queryByText('1 selected')).not.toBeInTheDocument()
  })

  it('shows all required treatment detail fields', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)
    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])

    expect(screen.getByRole('heading', { name: '주요 효과' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '이런 분께 추천해요' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '가격 · 패키지' })).toBeVisible()
  })

  it('moves focus into treatment details and restores it after closing', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)
    const opener = screen.getAllByRole('button', { name: /상세 보기/ })[0]
    const catalog = screen.getByRole('heading', { name: '시술 메뉴' }).closest('section') as HTMLElement
    const initialCatalogInert = catalog.inert
    await user.click(opener)

    expect(screen.getByRole('dialog')).toHaveClass('detail--fullscreen')
    expect(screen.getByRole('dialog').parentElement).toHaveClass('dialog-backdrop--detail')
    expect(screen.getByRole('button', { name: '시술 상세의 마지막 항목으로 이동' })).not.toHaveAttribute('aria-hidden')
    expect(screen.getByRole('button', { name: '시술 상세의 첫 항목으로 이동' })).not.toHaveAttribute('aria-hidden')
    expect(catalog.inert).toBe(true)
    expect(catalog).toHaveAttribute('aria-hidden', 'true')
    expect(document.body).toHaveStyle({ overflow: 'hidden' })
    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('button', { name: /상세 보기/ })[0]).toHaveFocus())
    expect(catalog.inert).toBe(initialCatalogInert)
    expect(catalog).not.toHaveAttribute('aria-hidden')
    expect(document.body.style.overflow).toBe('')
  })

  it('changes language from the header without leaving the current screen', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)

    await user.click(screen.getByRole('button', { name: 'KO' }))
    await user.click(screen.getByRole('menuitem', { name: 'English' }))

    expect(screen.getByRole('heading', { name: 'Treatment menu' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'EN' })).toBeVisible()
  })

  it('shows a localized demo notice and admin link beside the brand', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByText('클라이언트의 이해를 돕기 위한 데모 페이지입니다. 표시된 내용은 가상의 데이터입니다.')).toBeVisible()
    expect(screen.getByRole('link', { name: '관리자' })).toHaveAttribute('href', '/admin')

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(screen.getByText('This is a demonstration page for client review. All displayed content is fictional.')).toBeVisible()
    expect(screen.getByRole('link', { name: '관리자' })).toHaveAttribute('href', '/admin')
  })

  it('stores one anonymous treatment choice with the completed survey', async () => {
    const receipt = { id: 'selection-1', consultationNumber: 'EC-7K4M2Q', summarySource: 'remote', summary: { headline: '상담 준비가 완료되었습니다', body: 'Ultherapy Prime 상담 요약입니다.', staffNote: '의료진과 최종 계획을 확인해 주세요.' } }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ source: 'default', version: 0, config: defaultAppConfig }))
      .mockResolvedValueOnce(Response.json(receipt, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    await user.click(screen.getByRole('checkbox', { name: /리프팅/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('checkbox', { name: /탄력 개선/ }))
    await user.click(screen.getByRole('button', { name: '추천 결과 보기' }))
    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])
    await user.click(screen.getByRole('button', { name: '이 시술 선택' }))

    expect(await screen.findByRole('heading', { name: '상담 준비가 완료되었습니다' })).toBeVisible()
    expect(screen.getByText('EC-7K4M2Q')).toBeVisible()
    expect(screen.getByText('Ultherapy Prime 상담 요약입니다.')).toBeVisible()
    expect(screen.getByRole('button', { name: '다음 고객' })).toBeVisible()
    expect(localStorage.getItem('eclat-selection-submission-v1')).toBeNull()
    expect(sessionStorage.getItem('eclat-selection-submission-v1')).toBeTruthy()
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    const payload = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(payload.answers).toEqual({ concern: ['lifting'], goal: ['firm'] })
    expect(payload.treatmentId).toBe('ultherapy-prime')
    expect(Object.keys(payload).sort()).toEqual(['answers', 'configVersion', 'locale', 'submissionKey', 'treatmentId'])
  })

  it('offers retry without trapping the customer when selection storage fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(Response.json({ source: 'default', version: 0, config: defaultAppConfig }))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetchMock)
    localStorage.setItem('eclat-consultation-v1', JSON.stringify({ version: 1, locale: 'ko', screen: 'results', stepIndex: 1, answers: { concern: ['lifting'], goal: ['firm'] } }))
    const user = userEvent.setup()
    render(<App />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])
    await user.click(screen.getByRole('button', { name: '이 시술 선택' }))
    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeVisible()
    expect(screen.getByRole('button', { name: '닫기' })).toBeEnabled()
  })

  it('keeps empty treatment media sections out of the detail dialog', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)

    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])

    expect(screen.queryByRole('heading', { name: '갤러리' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '시술 소개 영상' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Before & After' })).not.toBeInTheDocument()
  })

  it('shows configured media in detail and waits to create a video player until play is selected', async () => {
    const config = structuredClone(defaultAppConfig)
    config.treatments[0].subtitle.ko = '구성된 미디어 치료'
    config.treatments[0].gallery = [
      { id: 'gallery-1', image: '/gallery-1.jpg', alt: { ko: '첫 번째 시술 사진', en: 'First treatment image', ja: '1枚目の施術写真', zh: '第一张治疗照片' } },
      { id: 'gallery-2', image: '/gallery-2.jpg', alt: { ko: '두 번째 시술 사진', en: 'Second treatment image', ja: '2枚目の施術写真', zh: '第二张治疗照片' } },
    ]
    config.treatments[0].videos = [{
      id: 'video-1', provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: { ko: '시술 소개 영상', en: 'Treatment introduction', ja: '施術紹介動画', zh: '治疗介绍视频' },
    }]
    config.treatments[0].beforeAfter = [{
      id: 'comparison-1', beforeImage: '/before.jpg', afterImage: '/after.jpg', consentConfirmed: true,
      caption: { ko: '개인별 결과는 다를 수 있습니다.', en: 'Results vary by individual.', ja: '結果には個人差があります。', zh: '效果因人而异。' },
      disclaimer: { ko: '동일 조명 아래 촬영', en: 'Photographed under the same lighting.', ja: '同一照明下で撮影', zh: '相同光线下拍摄' },
    }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ source: 'database', version: 5, config })))
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)

    await screen.findByText('구성된 미디어 치료')
    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])
    await user.click(screen.getByRole('button', { name: '두 번째 이미지 보기' }))

    expect(screen.getByRole('img', { name: '두 번째 시술 사진' })).toHaveAttribute('src', '/gallery-2.jpg')
    expect(screen.getByRole('img', { name: '두 번째 시술 사진' })).toHaveAttribute('loading', 'eager')
    expect(screen.getByRole('img', { name: '두 번째 시술 사진' })).toHaveAttribute('decoding', 'async')
    document.querySelectorAll('.treatment-gallery-thumbnail img').forEach(image => {
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(image).toHaveAttribute('decoding', 'async')
    })
    expect(screen.queryByTitle('시술 소개 영상')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '시술 소개 영상 재생' }))
    expect(screen.getByTitle('시술 소개 영상')).toHaveAttribute('src', expect.stringContaining('youtube-nocookie.com/embed/dQw4w9WgXcQ'))
    expect(screen.getByText('Before')).toBeVisible()
    expect(screen.getByText('After')).toBeVisible()
    expect(screen.getByText('개인별 결과는 다를 수 있습니다.')).toBeVisible()
    expect(screen.getByText('동일 조명 아래 촬영')).toBeVisible()
    expect(screen.getByRole('img', { name: /개인별 결과는 다를 수 있습니다\. — Before/ })).toHaveAttribute('loading', 'lazy')
    expect(screen.getByRole('img', { name: /개인별 결과는 다를 수 있습니다\. — After/ })).toHaveAttribute('loading', 'lazy')
    expect(screen.getByRole('img', { name: /개인별 결과는 다를 수 있습니다\. — Before/ })).toHaveAttribute('decoding', 'async')
    expect(screen.getByRole('img', { name: /개인별 결과는 다를 수 있습니다\. — After/ })).toHaveAttribute('decoding', 'async')
  })

  it('keeps an activated treatment video iframe inside the detail dialog tab loop', async () => {
    const config = structuredClone(defaultAppConfig)
    config.treatments[0].subtitle.ko = '영상 포커스 치료'
    config.treatments[0].gallery = []
    config.treatments[0].beforeAfter = []
    config.treatments[0].videos = [{
      id: 'video-focus', provider: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      title: { ko: '영상 포커스', en: 'Video focus', ja: '動画フォーカス', zh: '视频焦点' },
    }]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ source: 'database', version: 6, config })))
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)

    await screen.findByText('영상 포커스 치료')
    await user.click(screen.getAllByRole('button', { name: /상세 보기/ })[0])
    await user.click(screen.getByRole('button', { name: '영상 포커스 재생' }))
    const iframe = screen.getByTitle('영상 포커스')
    const close = screen.getByRole('button', { name: '닫기' })

    expect(iframe).toHaveFocus()
    iframe.focus()
    await user.keyboard('{Tab}')
    expect(close).toHaveFocus()
    close.focus()
    await user.keyboard('{Shift>}{Tab}{/Shift}')
    expect(iframe).toHaveFocus()
  })
})
