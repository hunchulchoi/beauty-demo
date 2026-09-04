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
    await user.click(opener)

    expect(screen.getByRole('button', { name: '닫기' })).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.getAllByRole('button', { name: /상세 보기/ })[0]).toHaveFocus())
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
})
