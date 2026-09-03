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
})
