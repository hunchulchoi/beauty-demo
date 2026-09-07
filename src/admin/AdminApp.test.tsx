import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import AdminApp from './AdminApp'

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
    expect(screen.getByRole('button', { name: /1단계 ·/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /2단계 ·/ })).toBeVisible()
    expect(screen.getByLabelText('선택지 1 이름')).toHaveValue('리프팅')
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

    await user.click(screen.getAllByRole('button', { name: '리프팅 추천 순서 편집' })[0])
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

    await user.click(screen.getAllByRole('button', { name: '리프팅 추천 순서 편집' })[0])
    await user.upload(screen.getByLabelText('Ultherapy Prime 이미지 변경'), new File(['image'], 'new.webp', { type: 'image/webp' }))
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
})

it('loads the newer published version instead of an older leftover draft', async () => {
  const old = structuredClone(defaultAppConfig)
  old.surveySteps[0].title.ko = '이전 초안'
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json({ draft: { version: 1, status: 'draft', config: old }, published: { version: 2, status: 'published', config: defaultAppConfig } })))
  const user = userEvent.setup(); render(<AdminApp/>)
  await user.type(screen.getByLabelText('관리자 비밀번호'), 'password')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  expect(await screen.findByLabelText('질문 제목')).toHaveValue(defaultAppConfig.surveySteps[0].title.ko)
  cleanup(); vi.unstubAllGlobals()
})

it('keeps edits made during a draft save dirty until they are saved too', async () => {
  let finishSave!: (response: Response) => void
  const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json({ draft: null, published: { version: 2, status: 'published', config: defaultAppConfig } })).mockImplementationOnce(() => new Promise<Response>(resolve => { finishSave = resolve }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup(); render(<AdminApp/>)
  await user.type(screen.getByLabelText('관리자 비밀번호'), 'password')
  await user.click(screen.getByRole('button', { name: '로그인' }))
  await screen.findByLabelText('질문 제목')
  await user.click(screen.getByRole('button', { name: '초안 저장' }))
  fireEvent.change(screen.getByLabelText('질문 제목'), { target: { value: '저장 중 추가 수정' } })
  finishSave(Response.json({ version: 3, status: 'draft', config: defaultAppConfig }))
  expect(await screen.findByText(/추가 변경을 저장해 주세요/)).toBeVisible()
  expect(screen.getByRole('button', { name: '게시' })).toBeDisabled()
  cleanup(); vi.unstubAllGlobals()
})

it('requires saving a migrated draft before publishing its normalized rankings', async () => {
  const draft = structuredClone(defaultAppConfig)
  draft.choiceGroups.body = draft.choiceGroups.lifting
  draft.recommendationGroups.unused = { name: '' }
  draft.recommendations.unused = []
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ draft: { version: 5, status: 'draft', config: draft }, published: null }))
    .mockResolvedValueOnce(Response.json({ version: 6, status: 'draft', config: defaultAppConfig }))
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup(); render(<AdminApp/>)
  try {
    await user.type(screen.getByLabelText('관리자 비밀번호'), 'password')
    await user.click(screen.getByRole('button', { name: '로그인' }))
    await screen.findByLabelText('질문 제목')
    expect(screen.getByRole('button', { name: '게시' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: '초안 저장' }))
    await screen.findByText('초안 v6 저장됨')
    const saved = JSON.parse(fetchMock.mock.calls[2][1].body).config
    expect(saved.choiceGroups.body).not.toBe(saved.choiceGroups.lifting)
    expect(saved.recommendationGroups.unused).toBeUndefined()
    expect(screen.getByRole('button', { name: '게시' })).toBeEnabled()
  } finally { cleanup(); vi.unstubAllGlobals() }
})
