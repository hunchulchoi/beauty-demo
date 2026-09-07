import { normalizeChoiceRankings } from './choice-rankings'
import RecommendationEditor from './RecommendationEditor'
import { resolveSurvey } from '../shared/survey-flow'
import { useEffect, useRef, useState } from 'react'
import { activateDialogFocus } from '../lib/dialog-focus'
import { rankConfiguredTreatments } from '../lib/recommend'
import { defaultAppConfig, publishIssues, type AppConfig } from '../shared/app-config'
import type { Answers } from '../types'
import { loadAdminConfig, login, logout, publishAdminConfig, saveAdminConfig, uploadTreatmentImage, type AssetPurpose } from './api'
import StatisticsDashboard from './statistics'
import TreatmentSettings from './TreatmentSettings'
import './admin.css'
import './logout.css'
import './upload.css'

function RecommendationTester({ config, close, onAnswers }: { config: AppConfig; close: () => void; onAnswers: (answers: Answers) => void }) {
  const [answers, setAnswers] = useState<Answers>({})
  const dialogRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const selectedCount = Object.values(answers).reduce((total, ids) => total + (ids?.length ?? 0), 0)
  const results = rankConfiguredTreatments(answers, config).slice(0, 3)
  const toggle = (stepId: string, choiceId: string) => setAnswers(current => {
    const selected = current[stepId] ?? []
    return resolveSurvey(config, { ...current, [stepId]: selected.includes(choiceId) ? selected.filter(id => id !== choiceId) : [...selected, choiceId] }).answers
  })

  useEffect(() => onAnswers(answers), [answers])
  useEffect(() => dialogRef.current ? activateDialogFocus(dialogRef.current, closeRef.current, close) : undefined, [])

  return <div className="tester-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section ref={dialogRef} className="recommendation-tester" role="dialog" aria-modal="true" aria-labelledby="tester-title">
      <header><div><p className="eyebrow">LIVE SIMULATION</p><h2 id="tester-title">추천 테스트</h2><p>현재 화면의 설정으로 고객 선택 조합을 확인합니다.</p></div><button ref={closeRef} className="tester-close" aria-label="테스트 닫기" onClick={close}>×</button></header>
      <div className="tester-body">
        <div className="tester-survey">{resolveSurvey(config, answers).steps.map((surveyStep, index) => <fieldset key={surveyStep.id}>
          <legend><span>0{index + 1}</span>{surveyStep.title.ko}</legend>
          <div className="tester-options">{surveyStep.choices.map(choice => <label key={choice.id}>
            <input type="checkbox" aria-label={choice.label.ko} checked={(answers[surveyStep.id] ?? []).includes(choice.id)} onChange={() => toggle(surveyStep.id, choice.id)}/>
            <span><strong>{choice.label.ko}</strong><small>{choice.caption.ko}</small></span>
          </label>)}</div>
        </fieldset>)}</div>
        <aside className="tester-results"><div className="tester-results-heading"><div><p className="eyebrow">RESULT</p><h3>추천 결과</h3></div><span>선택 {selectedCount}개</span></div>
          {selectedCount === 0 && <p className="tester-hint">왼쪽에서 항목을 선택하면 추천 순위가 계산됩니다.</p>}
          <div className="tester-result-list">{results.map((item, index) => <article key={item.id} data-testid="test-recommendation"><span>{String(index + 1).padStart(2, '0')}</span><img src={item.image} alt=""/><div><strong>{item.name.ko}</strong><small>{item.subtitle.ko}</small></div></article>)}</div>
        </aside>
      </div>
    </section>
  </div>
}

export default function AdminApp() {
  const [authenticated, setAuthenticated] = useState(false)
  const [password, setPassword] = useState('')
  const [config, setConfig] = useState<AppConfig>(structuredClone(defaultAppConfig))
  const [version, setVersion] = useState<number | null>(null)
  const [liveAnswers, setLiveAnswers] = useState<Answers>({})
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const currentConfig = useRef(config)
  currentConfig.current = config
  const [status, setStatus] = useState('')
  const [testing, setTesting] = useState(false)
  const [view, setView] = useState<'settings' | 'treatments' | 'statistics'>('settings')
  const changeConfig = (next: AppConfig | ((current: AppConfig) => AppConfig)) => { setConfig(next); setDirty(true); setStatus('저장되지 않은 변경') }

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault(); setStatus('로그인 중…')
    try {
      await login(password)
      const loaded = await loadAdminConfig()
      const selected = [loaded.draft, loaded.published].filter((item): item is NonNullable<typeof item> => item !== null).sort((a, b) => b.version - a.version)[0]
      const next = normalizeChoiceRankings(structuredClone(selected?.config ?? defaultAppConfig))
      const migrated = !!selected && JSON.stringify(next) !== JSON.stringify(selected.config)
      setConfig(next); setVersion(selected?.version ?? null)
      setDirty(migrated); setLiveAnswers({})
      setAuthenticated(true); setStatus(migrated ? '선택지별 추천 순위로 전환되었습니다. 초안을 저장해 주세요.' : '')
    } catch { setStatus('비밀번호를 확인해 주세요.') }
  }

  const save = async () => {
    if (saving) return
    setSaving(true); setStatus('저장 중…')
    try { const stored = await saveAdminConfig(normalizeChoiceRankings(config), version); setVersion(stored.version); setDirty(currentConfig.current !== config); setStatus(currentConfig.current === config ? `초안 v${stored.version} 저장됨` : `초안 v${stored.version} 저장됨 · 추가 변경을 저장해 주세요`) }
    catch (error) { setStatus(error instanceof Error && error.message === 'version_conflict' ? '다른 변경이 먼저 저장되었습니다. 새로고침해 주세요.' : '저장하지 못했습니다.') }
    finally { setSaving(false) }
  }
  const publish = async () => {
    if (version === null || dirty) return
    const issues = publishIssues(config)
    if (issues.length) { setStatus(issues[0]); return }
    setStatus('게시 중…')
    try { const stored = await publishAdminConfig(version); setStatus(`v${stored.version} 게시됨`) } catch { setStatus('게시하지 못했습니다.') }
  }
  const upload = async (treatmentId: string, file: File) => {
    setStatus('이미지 업로드 중…')
    try {
      const asset = await uploadTreatmentImage(file)
      setConfig(current => ({ ...current, treatments: current.treatments.map(item => item.id === treatmentId ? { ...item, image: asset.publicUrl } : item) }))
      setDirty(true); setStatus('이미지 업로드됨 · 초안을 저장해 주세요')
    } catch { setStatus('이미지를 업로드하지 못했습니다.') }
  }
  const signOut = async () => {
    setStatus('로그아웃 중…')
    try { await logout(); setAuthenticated(false); setPassword(''); setStatus('') }
    catch { setStatus('로그아웃하지 못했습니다.') }
  }

  if (!authenticated) return <main className="admin-login"><form onSubmit={submitLogin}><p className="admin-mark">É ÉCLAT</p><p className="eyebrow">PRIVATE ADMIN</p><h1>관리자 로그인</h1><label>관리자 비밀번호<input aria-label="관리자 비밀번호" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password"/></label><button type="submit">로그인</button>{status && <p role="status">{status}</p>}</form></main>

  return <main className="admin-shell">
    <header className="admin-header"><div><p className="admin-mark">É ÉCLAT</p><span>Configuration Studio</span></div><nav className="admin-view-tabs" aria-label="관리자 메뉴"><button aria-current={view === 'settings' ? 'page' : undefined} onClick={() => setView('settings')}>추천 설정</button><button aria-current={view === 'treatments' ? 'page' : undefined} onClick={() => setView('treatments')}>시술·패키지</button><button aria-current={view === 'statistics' ? 'page' : undefined} onClick={() => setView('statistics')}>통계</button></nav>{view !== 'statistics' && <div className="admin-save"><span role="status">{status}</span>{view === 'settings' && <button className="test-config" onClick={() => setTesting(true)}>테스트 해보기</button>}<button onClick={save} disabled={saving}>초안 저장</button><button className="publish" onClick={publish} disabled={version === null || dirty || saving || publishIssues(config).length > 0}>게시</button></div>}<button className="admin-logout" onClick={() => void signOut()}>로그아웃</button></header>
    {view === 'statistics' ? <StatisticsDashboard config={config}/> : view === 'treatments' ? <TreatmentSettings config={config} onChange={changeConfig} upload={async (file: File, purpose: AssetPurpose) => (await uploadTreatmentImage(file, purpose)).publicUrl} setStatus={setStatus}/> : <>
    <RecommendationEditor config={config} onChange={changeConfig} upload={(id, file) => void upload(id, file)} liveAnswers={liveAnswers}/>
    {testing && <RecommendationTester config={config} close={() => setTesting(false)} onAnswers={setLiveAnswers}/>}</>}
  </main>
}
