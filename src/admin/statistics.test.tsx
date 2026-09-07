import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import type { SelectionStatistics } from '../shared/selection-analytics'
import StatisticsDashboard from './statistics'

const populated: SelectionStatistics = {
  total: 4, topTreatment: { id: 'ultherapy-prime', count: 3, percentage: 75 },
  treatments: [{ id: 'ultherapy-prime', count: 3, percentage: 75 }],
  choices: { concern: [{ id: 'lifting', count: 4, percentage: 100 }], goal: [{ id: 'firm', count: 3, percentage: 75 }] },
  combinations: [{ choiceId: 'lifting', treatmentId: 'ultherapy-prime', count: 3 }],
  timeline: [{ date: '2026-09-02', count: 4 }],
}
const empty: SelectionStatistics = { total: 0, topTreatment: null, treatments: [], choices: { concern: [], goal: [] }, combinations: [], timeline: [] }

describe('StatisticsDashboard', () => {
  const fetchMock = vi.fn()
  beforeEach(() => { vi.stubGlobal('fetch', fetchMock); fetchMock.mockReset() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('loads aggregate statistics and maps IDs to customer-facing labels', async () => {
    fetchMock.mockResolvedValueOnce(Response.json(populated))
    render(<StatisticsDashboard config={defaultAppConfig}/>)
    expect(await screen.findByText('선택이 완료된 상담')).toBeVisible()
    expect(screen.getAllByText('Ultherapy Prime').length).toBeGreaterThan(0)
    expect(screen.getAllByText('75%').length).toBeGreaterThan(0)
    expect(document.querySelector('.combination-flow-row')).toHaveTextContent('리프팅')
    expect(document.querySelector('.combination-flow-row')).toHaveTextContent('Ultherapy Prime')
  })

  it('changes periods and renders a clear empty state', async () => {
    fetchMock.mockResolvedValueOnce(Response.json(populated)).mockResolvedValueOnce(Response.json(empty))
    const user = userEvent.setup()
    render(<StatisticsDashboard config={defaultAppConfig}/>)
    await screen.findByText('선택이 완료된 상담')
    await user.click(screen.getByRole('button', { name: '7일' }))
    expect(await screen.findByText('선택 데이터가 아직 없습니다.')).toBeVisible()
  })

  it('normalizes multiple responses and highlights a selected chart segment', async () => {
    const data = structuredClone(populated)
    data.choices.concern = [{ id: 'lifting', count: 4, percentage: 100 }, { id: 'body', count: 2, percentage: 50 }]
    fetchMock.mockResolvedValueOnce(Response.json(data))
    const user = userEvent.setup()
    render(<StatisticsDashboard config={defaultAppConfig}/>)
    const choice = await screen.findByRole('button', { name: /리프팅.*4.*66.7%/ })
    await user.click(choice)
    expect(choice).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /바디.*2.*33.3%/ })).toBeVisible()
    const chart = screen.getByRole('img', { name: defaultAppConfig.surveySteps[0].title.ko + ' 분포' })
    expect(chart.querySelectorAll('circle')[1]).toHaveAttribute('opacity', '0.25')
  })
})
