import { useCallback, useEffect, useRef, useState } from 'react'
import { activateDialogFocus } from '../lib/dialog-focus'
import { resolveSurvey } from '../shared/survey-flow'
import type { AppConfig } from '../shared/app-config'
import type { Answers } from '../types'
import './ipad-preview.css'

const sizes = { landscape: { width: 1194, height: 834 }, portrait: { width: 834, height: 1194 } }
export default function IpadPreview({ config, close, onAnswers }: { config: AppConfig; close: () => void; onAnswers: (answers: Answers) => void }) {
  const [orientation, setOrientation] = useState<keyof typeof sizes>('landscape')
  const [generation, setGeneration] = useState(0)
  const [available, setAvailable] = useState({ width: 0, height: 0 })
  const [ready, setReady] = useState(false)
  const frame = useRef<HTMLIFrameElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const firstButton = useRef<HTMLButtonElement>(null)
  const current = useRef({ config, close, onAnswers })
  current.current = { config, close, onAnswers }
  const sendConfig = useCallback(() => frame.current?.contentWindow?.postMessage({ type: 'eclat:preview-config', config: current.current.config }, window.location.origin), [])
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return
      if (event.data?.type === 'eclat:preview-ready') { setReady(true); sendConfig() }
      if (event.data?.type === 'eclat:preview-close') current.current.close()
      if (event.data?.type === 'eclat:preview-answers') {
        const answers = event.data.answers
        if (answers && typeof answers === 'object' && !Array.isArray(answers) && Object.values(answers).every(ids => Array.isArray(ids) && ids.every(id => typeof id === 'string'))) current.current.onAnswers(resolveSurvey(current.current.config, answers).answers)
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [sendConfig])
  useEffect(() => { if (ready) sendConfig() }, [config, ready, sendConfig])
  useEffect(() => {
    const observer = new ResizeObserver(entries => { const rect = entries[0]?.contentRect; if (rect) setAvailable({ width: rect.width, height: rect.height }) })
    if (stage.current) observer.observe(stage.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => dialog.current ? activateDialogFocus(dialog.current, closeButton.current, () => current.current.close(), () => document.querySelector<HTMLButtonElement>('.test-config')) : undefined, [])
  const size = sizes[orientation]
  const scale = Math.min(available.width / size.width, available.height / size.height, 1)
  return <div className="ipad-preview-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section ref={dialog} className="ipad-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="ipad-preview-title">
      <header className="ipad-preview-toolbar"><div><h2 id="ipad-preview-title">iPad 미리보기</h2><p>저장 전 설정 · 테스트 선택은 기록되지 않습니다.</p></div><div className="ipad-preview-controls"><div className="ipad-orientation" aria-label="iPad 방향"><button ref={firstButton} aria-pressed={orientation === 'landscape'} onClick={() => setOrientation('landscape')}>가로 1194 × 834</button><button aria-pressed={orientation === 'portrait'} onClick={() => setOrientation('portrait')}>세로 834 × 1194</button></div><button onClick={() => { setReady(false); onAnswers({}); setGeneration(value => value + 1) }}>미리보기 처음부터</button><button ref={closeButton} aria-label="테스트 닫기" onClick={close}>닫기</button></div></header>
      <div ref={stage} className="ipad-preview-stage">
        {!ready && <p className="ipad-preview-loading" role="status">고객 화면을 준비하고 있습니다…</p>}
        <div className="ipad-preview-device" style={{ width: size.width * scale, height: size.height * scale, visibility: scale > 0 ? 'visible' : 'hidden' }}>
          <iframe key={generation} ref={frame} title="iPad 고객 화면" src="/preview" onLoad={sendConfig} width={size.width} height={size.height} style={{ width: size.width, height: size.height, transform: `scale(${scale})` }}/>
        </div>
      </div>
    </section>
    <button className="ipad-preview-focus-guard" aria-label="미리보기 도구로 이동" onFocus={() => firstButton.current?.focus()}/>
  </div>
}
