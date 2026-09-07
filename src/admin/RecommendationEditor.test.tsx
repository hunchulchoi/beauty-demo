import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import RecommendationEditor from './RecommendationEditor'

it('edits the original questions and adds a question with undo', async () => {
  function Harness() { const [config, setConfig] = useState(structuredClone(defaultAppConfig)); return <RecommendationEditor config={config} onChange={setConfig} upload={() => {}}/> }
  render(<Harness/>); const user = userEvent.setup()
  const title = screen.getByRole('textbox', { name: '질문 제목' })
  fireEvent.change(title, { target: { value: '관심 있는 부위는?' } })
  expect(title).toHaveValue('관심 있는 부위는?')
  await user.click(screen.getByRole('button', { name: '질문 추가' }))
  expect(screen.getByRole('textbox', { name: '질문 제목' })).toHaveValue('새 질문')
  await user.click(screen.getByRole('button', { name: '실행 취소' }))
  expect(screen.queryByRole('button', { name: /3단계/ })).not.toBeInTheDocument()
  cleanup()
})

it('edits one choice independently when existing choices share a ranking', async () => {
  const initial = structuredClone(defaultAppConfig)
  initial.choiceGroups.body = initial.choiceGroups.lifting
  function Harness() { const [config, setConfig] = useState(initial); return <RecommendationEditor config={config} onChange={setConfig} upload={() => {}}/> }
  render(<Harness/>); const user = userEvent.setup()
  expect(screen.queryByText(/추천 그룹 관리/)).not.toBeInTheDocument()
  expect(screen.queryByRole('columnheader', { name: '추천 그룹' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '리프팅 추천 순서 편집' }))
  const originalFirst = screen.getAllByTestId('ranked-treatment')[0].textContent
  fireEvent.click(screen.getAllByTestId('ranked-treatment')[0].querySelector('button[aria-label="아래로 이동"]')!)
  expect(screen.getAllByTestId('ranked-treatment')[0].textContent).not.toBe(originalFirst)
  await user.click(screen.getByRole('button', { name: '추천 순위 닫기' }))
  await user.click(screen.getByRole('button', { name: '바디 추천 순서 편집' }))
  expect(screen.getAllByTestId('ranked-treatment')[0].textContent).toBe(originalFirst)
  cleanup()
})
