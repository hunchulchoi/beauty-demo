import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { defaultAppConfig } from '../shared/app-config'
import FlowEditor from './FlowEditor'

it('edits the original questions and adds a question with undo', async () => {
  function Harness() { const [config, setConfig] = useState(structuredClone(defaultAppConfig)); return <FlowEditor config={config} onChange={setConfig} upload={() => {}}/> }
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
