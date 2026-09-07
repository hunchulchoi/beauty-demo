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

it('shows connections in a table and opens only the chosen group for ranking', async () => {
  function Harness() { const [config, setConfig] = useState(structuredClone(defaultAppConfig)); return <RecommendationEditor config={config} onChange={setConfig} upload={() => {}}/> }
  render(<Harness/>); const user = userEvent.setup()
  expect(screen.getByRole('table', { name: '선택지별 연결' })).toBeInTheDocument()
  expect(screen.queryByLabelText('그룹 이름')).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '리프팅 추천 순서 편집' }))
  expect(screen.getByLabelText('그룹 이름')).toHaveValue(defaultAppConfig.recommendationGroups.lifting.name)
  await user.click(screen.getByRole('button', { name: '그룹 편집 닫기' }))
  expect(screen.queryByLabelText('그룹 이름')).not.toBeInTheDocument()
  cleanup()
})
