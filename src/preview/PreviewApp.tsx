import { useCallback, useEffect, useState } from 'react'
import App from '../App'
import { parseAppConfig, type AppConfig } from '../shared/app-config'
import type { Answers } from '../types'

export default function PreviewApp() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [error, setError] = useState('')
  const sendAnswers = useCallback((answers: Answers) => {
    window.parent.postMessage({ type: 'eclat:preview-answers', answers }, window.location.origin)
  }, [])
  useEffect(() => {
    if (window.parent === window) return
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'eclat:preview-config') return
      try { setConfig(parseAppConfig(event.data.config, { draft: true })); setError('') }
      catch { setConfig(null); setError('설정에 잘못된 항목이 있습니다. 편집 화면에서 확인해 주세요.') }
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) window.parent.postMessage({ type: 'eclat:preview-close' }, window.location.origin)
    }
    window.addEventListener('message', receive)
    window.addEventListener('keydown', escape)
    window.parent.postMessage({ type: 'eclat:preview-ready' }, window.location.origin)
    return () => { window.removeEventListener('message', receive); window.removeEventListener('keydown', escape) }
  }, [])
  if (window.parent === window) return <p role="status">관리자 화면의 ‘테스트 해보기’에서 미리보기를 열어 주세요.</p>
  if (!config) return <p role={error ? 'alert' : 'status'}>{error || '고객 화면을 준비하고 있습니다…'}</p>
  return <App preview={{ config, onAnswers: sendAnswers }}/>
}
