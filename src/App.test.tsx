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
    expect(document.documentElement).toHaveAttribute('lang', 'ja')
  })

  it('announces survey progress and focuses each newly displayed heading', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '시작하기' }))
    expect(screen.getByRole('heading', { name: '오늘 가장 개선하고 싶은 부분은 무엇인가요?' })).toHaveFocus()
    expect(screen.getByRole('progressbar', { name: '상담 진행률' })).toHaveAttribute('aria-valuenow', '50')

    await user.click(screen.getByRole('checkbox', { name: /리프팅/ }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByRole('heading', { name: '어떤 변화를 기대하시나요?' })).toHaveFocus()
    expect(screen.getByRole('progressbar', { name: '상담 진행률' })).toHaveAttribute('aria-valuenow', '100')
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
    await user.click((await screen.findAllByRole('button', { name: /상세 보기/ }))[0])

    expect(screen.getByRole('heading', { name: '주요 효과' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '이런 분께 추천해요' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '가격 · 패키지' })).toBeVisible()
  })

  it('defers offscreen catalog images and exposes their intrinsic size', async () => {
    const { container } = render(<App initialScreen="catalog" />)

    await screen.findByRole('heading', { name: '시술 메뉴' })
    for (const image of container.querySelectorAll('.treatment-card img')) {
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(image).toHaveAttribute('decoding', 'async')
      expect(image).toHaveAttribute('width')
      expect(image).toHaveAttribute('height')
    }
  })

  it('does not show archived treatments in the public catalog', async () => {
    const config = structuredClone(defaultAppConfig)
    config.treatments[0].visible = false
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ source: 'database', version: 4, config })))
    render(<App initialScreen="catalog" />)

    await screen.findByText('Thermage FLX')
    await waitFor(() => expect(screen.queryByText('Ultherapy Prime')).not.toBeInTheDocument())
    expect(screen.getByText('Thermage FLX')).toBeVisible()
  })

  it('moves focus into treatment details and restores it after closing', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)
    const opener = (await screen.findAllByRole('button', { name: /상세 보기/ }))[0]
    await user.click(opener)

    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('button', { name: /상세 보기/ })[0]).toHaveFocus())
  })

  it('changes language from the header without leaving the current screen', async () => {
    const user = userEvent.setup()
    render(<App initialScreen="catalog" />)

    await user.click(await screen.findByRole('button', { name: 'KO' }))
    await user.click(screen.getByRole('menuitem', { name: 'English' }))

    expect(screen.getByRole('heading', { name: 'Treatment menu' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'EN' })).toBeVisible()
  })

  it('localizes customer eyebrows instead of leaving English lockups', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByText('프라이빗 상담')).toBeVisible()
    expect(screen.queryByText('PRIVATE CONSULTATION')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '日本語' }))
    expect(screen.getByText('プライベートカウンセリング')).toBeVisible()
    expect(screen.queryByText('PRIVATE CONSULTATION')).not.toBeInTheDocument()
    expect(screen.queryByText('WELCOME TO ÉCLAT')).not.toBeInTheDocument()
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
    await user.click((await screen.findAllByRole('button', { name: /상세 보기/ }))[0])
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
    await user.click((await screen.findAllByRole('button', { name: /상세 보기/ }))[0])
    await user.click(screen.getByRole('button', { name: '이 시술 선택' }))
    expect(await screen.findByRole('button', { name: '다시 시도' })).toBeVisible()
    expect(screen.getByRole('button', { name: '닫기' })).toBeEnabled()
  })
})

it('resumes a catalog session at a newly added unanswered question', async () => {
  const config = structuredClone(defaultAppConfig)
  config.surveySteps.push({ ...structuredClone(config.surveySteps[1]), id: 'extra', title: { ko: '추가 질문', en: 'Extra', ja: '追加', zh: '追加' }, choices: [{ ...config.surveySteps[1].choices[0], id: 'extra-choice' }] })
  sessionStorage.clear(); localStorage.clear()
  sessionStorage.setItem('eclat-consultation-v1', JSON.stringify({ version: 2, locale: 'ko', screen: 'catalog', stepIndex: 1, answers: { concern: ['lifting'], goal: ['natural'] } }))
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ version: 4, config })))
  render(<App/>)
  expect(await screen.findByRole('heading', { name: '추가 질문' })).toBeVisible()
  cleanup(); vi.unstubAllGlobals(); sessionStorage.clear()
})
