import TreatmentMedia from './TreatmentMedia'
import './detail-fullscreen.css'
import { resolveSurvey, validSubmissionAnswers } from './shared/survey-flow'
import { useEffect, useMemo, useRef, useState } from 'react'
import { categoryLabels, locales, uiCopy } from './data/content'
import { localize } from './lib/i18n'
import { activateDialogFocus, focusDialogEdge } from './lib/dialog-focus'
import { clearProgress, loadProgress, saveProgress } from './lib/persistence'
import { rankConfiguredTreatments } from './lib/recommend'
import { loadRuntimeConfig } from './lib/runtime-config'
import { submitSelection } from './lib/selection-api'
import { clearSubmissionKey, loadSubmissionKey, resetSubmissionKey } from './lib/selection-state'
import { defaultAppConfig, type AppConfig } from './shared/app-config'
import type { ConsultationReceipt } from './shared/consultation-receipt'
import type { Answers, Locale, LocalizedText, Screen, Treatment, TreatmentCategory } from './types'
import './selection.css'

const tr = (value: LocalizedText, locale: Locale) => localize(value, locale)

const dialogGuardCopy: Record<Locale, { first: string, last: string }> = {
  ko: { first: '시술 상세의 첫 항목으로 이동', last: '시술 상세의 마지막 항목으로 이동' },
  en: { first: 'Move to the first treatment detail item', last: 'Move to the last treatment detail item' },
  ja: { first: '施術詳細の最初の項目に移動', last: '施術詳細の最後の項目に移動' },
  zh: { first: '转到治疗详情第一项', last: '转到治疗详情最后一项' },
}

export default function App({ initialScreen, preview }: { initialScreen?: Screen; preview?: { config: AppConfig; onAnswers: (answers: Answers) => void } }) {
  const previewConfig = preview?.config
  const [saved] = useState(() => preview ? null : loadProgress(sessionStorage, localStorage))
  const [locale, setLocale] = useState<Locale>(saved?.locale ?? 'ko')
  const [screen, setScreen] = useState<Screen>(initialScreen ?? saved?.screen ?? 'welcome')
  const [stepIndex, setStepIndex] = useState(saved?.stepIndex ?? 0)
  const [answers, setAnswers] = useState<Answers>(saved?.answers ?? {})
  const [detail, setDetail] = useState<Treatment | null>(null)
  const [category, setCategory] = useState<TreatmentCategory | 'all'>('all')
  const [languageMenu, setLanguageMenu] = useState(false)
  const [config, setConfig] = useState(previewConfig ?? defaultAppConfig)
  const [configVersion, setConfigVersion] = useState(0)
  const [configReady, setConfigReady] = useState(!!previewConfig)
  const [submissionKey, setSubmissionKey] = useState(() => { if (preview) return 'preview'; clearSubmissionKey(localStorage); return loadSubmissionKey(sessionStorage) })
  const [selectedTreatmentId, setSelectedTreatmentId] = useState<string | null>(saved?.selectedTreatmentId ?? null)
  const [receipt, setReceipt] = useState<ConsultationReceipt | null>(saved?.receipt ?? null)
  const { treatments } = config
  const resolved = useMemo(() => resolveSurvey(config, answers), [config, answers])
  const surveySteps = resolved.steps
  const effectiveIndex = Math.min(stepIndex, Math.max(0, surveySteps.length - 1))

  useEffect(() => {
    if (previewConfig) {
      setConfig(previewConfig); setConfigReady(true)
      setAnswers(current => resolveSurvey(previewConfig, current).answers)
      return
    }
    void loadRuntimeConfig().then(runtime => {
    setConfig(runtime.config); setConfigVersion(runtime.version); setConfigReady(true)
    if (saved && !saved.receipt) {
      const restored = resolveSurvey(runtime.config, saved.answers)
      setAnswers(restored.answers)
      const firstMissing = restored.steps.findIndex(s => !restored.answers[s.id]?.length)
      setStepIndex(firstMissing < 0 ? Math.min(saved.stepIndex, restored.steps.length - 1) : firstMissing)
      if (firstMissing >= 0 && ['survey', 'results', 'catalog'].includes(saved.screen)) setScreen('survey')
    }
  }) }, [previewConfig])
  useEffect(() => { preview?.onAnswers(resolved.answers) }, [resolved.answers, preview?.onAnswers])
  useEffect(() => { document.documentElement.lang = locale }, [locale])
  useEffect(() => {
    if (screen === 'welcome') return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true })
  }, [screen, stepIndex, configReady])
  useEffect(() => {
    if (!preview && screen !== 'welcome') saveProgress(sessionStorage, { version: 2, locale, screen, stepIndex, answers, receipt: receipt ?? undefined, selectedTreatmentId: selectedTreatmentId ?? undefined })
  }, [locale, screen, stepIndex, answers, receipt, selectedTreatmentId, !!preview])
  const ranked = useMemo(() => rankConfiguredTreatments(answers, config), [answers, config])
  const selectedLabels = surveySteps.flatMap(step => step.choices.filter(choice => answers[step.id]?.includes(choice.id)).map(choice => tr(choice.label, locale)))
  const recommendedIds = new Set(ranked.slice(0, 3).map(item => item.id))
  const reset = () => {
    if (!preview) { clearProgress(sessionStorage, localStorage); clearSubmissionKey(localStorage); setSubmissionKey(resetSubmissionKey(sessionStorage)) }
    setSelectedTreatmentId(null); setReceipt(null); setLocale('ko'); setScreen('welcome'); setStepIndex(0); setAnswers({}); setDetail(null); setCategory('all')
  }
  const DemoNotice = () => <aside className="demo-notice">{tr(uiCopy.demoNotice, locale)}</aside>
  const Header = ({ progress }: { progress?: number }) => <header className="app-header">
    <div className="brand-navigation"><button className="wordmark" onClick={reset} aria-label="Éclat home"><span>É</span> ÉCLAT</button>{!preview && <a href="/admin">관리자</a>}</div>
    {progress !== undefined && <div className="progress" role="progressbar" aria-label={tr(uiCopy.consultationProgress, locale)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ transform: `scaleX(${progress / 100})` }}/></div>}
    <div className="header-language">
      <button className="language-chip" aria-expanded={languageMenu} onClick={() => setLanguageMenu(open => !open)}>{locale.toUpperCase()}</button>
      {languageMenu && <div className="header-language-menu" role="menu">{locales.map(item => <button key={item.id} role="menuitem" aria-label={item.nativeName} aria-current={locale === item.id ? 'true' : undefined} onClick={() => { setLocale(item.id); setLanguageMenu(false) }}>{item.nativeName}</button>)}</div>}
    </div>
  </header>

  if (preview && !surveySteps.length) return <main className="shell"><DemoNotice/><section style={{ padding: 32 }}><p role="alert">표시할 질문이 없습니다. 미리보기를 닫고 질문의 표시 조건을 확인해 주세요.</p></section></main>

  if (!configReady && screen !== 'welcome' && screen !== 'language') return <main className="shell"><DemoNotice/><p role="status">{tr({ ko: '설문을 불러오는 중…', en: 'Loading your consultation…', ja: '質問を読み込み中…', zh: '正在加载问卷…' }, locale)}</p></main>

  if (screen === 'welcome') return <main className="welcome screen-enter">
    <DemoNotice/><section className="welcome-copy"><div className="welcome-brand"><div className="wordmark large"><span>É</span> ÉCLAT</div>{!preview && <a href="/admin">관리자</a>}</div><p className="eyebrow">{tr(uiCopy.welcomeEyebrow, locale)}</p>
      <h1 tabIndex={-1}>{tr(uiCopy.welcomeTitle, locale)}</h1><p className="lede">{tr(uiCopy.welcomeBody, locale)}</p>
      <div className="welcome-languages" aria-label={tr(uiCopy.languageTitle, locale)}>{locales.map(item => <button key={item.id} aria-label={item.nativeName} aria-pressed={locale === item.id} onClick={() => setLocale(item.id)}>{item.nativeName}</button>)}</div>
      <button className="primary" disabled={!configReady} onClick={() => { setStepIndex(0); setScreen('survey') }}>{tr(uiCopy.start, locale)} <i aria-hidden="true">→</i></button></section>
      <aside className="welcome-art" aria-hidden="true"><div className="orb"/><p>{tr(uiCopy.welcomeArt, locale)}</p><small>{tr(uiCopy.welcomeLocation, locale)}</small></aside>
  </main>

  if (screen === 'language') return <main className="shell screen-enter"><DemoNotice/><Header/><section className="language-page">
    <p className="eyebrow">{tr(uiCopy.languageEyebrow, locale)}</p><h1 tabIndex={-1}>{tr(uiCopy.languageTitle, locale)}</h1><p className="lede">{tr(uiCopy.languageBody, locale)}</p>
    <div className="language-grid">{locales.map(item => <button key={item.id} aria-label={item.nativeName} disabled={!configReady} onClick={() => { setLocale(item.id); setStepIndex(0); setScreen('survey') }}><small>{item.label}</small><strong>{item.nativeName}</strong><i aria-hidden="true">↗</i></button>)}</div>
    <button className="text-button" onClick={() => setScreen('welcome')}>← {tr(uiCopy.back, locale)}</button>
  </section></main>



  if (screen === 'survey') {
    const step = surveySteps[effectiveIndex], selected = answers[step.id] ?? []
    const toggle = (id: string) => setAnswers(old => resolveSurvey(config, { ...old, [step.id]: selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id] }).answers)
    return <main className="shell screen-enter"><DemoNotice/><Header progress={(effectiveIndex + 1) / surveySteps.length * 100}/><section className="survey-page">
      <div className="survey-heading"><p className="eyebrow">{`${effectiveIndex + 1} / ${surveySteps.length} · ${tr(step.eyebrow, locale).replace(/^STEP \d+\s*·\s*/i, '')}`}</p><h1 tabIndex={-1}>{tr(step.title, locale)}</h1><p>{tr(step.description, locale)}</p></div>
      <div className="choice-grid">{step.choices.map((choice, index) => <label className={`choice-card ${choice.tone} ${selected.includes(choice.id) ? 'selected' : ''}`} key={choice.id}>
        <input type="checkbox" checked={selected.includes(choice.id)} onChange={() => toggle(choice.id)} aria-label={`${tr(choice.label, locale)} · ${tr(choice.caption, locale)}`}/><small>0{index + 1}</small><span className="check">✓</span><strong>{tr(choice.label, locale)}</strong><em>{tr(choice.caption, locale)}</em>
      </label>)}</div>
      <footer className="survey-actions"><button className="secondary" onClick={() => effectiveIndex ? setStepIndex(effectiveIndex - 1) : setScreen('welcome')}>← {tr(uiCopy.back, locale)}</button><span>{selected.length ? tr(uiCopy.selectionCount, locale).replace('{count}', String(selected.length)) : tr(uiCopy.selectionHint, locale)}</span>
        <button className="primary" disabled={!selected.length} onClick={() => effectiveIndex === surveySteps.length - 1 ? setScreen('results') : setStepIndex(effectiveIndex + 1)}>{tr(effectiveIndex === surveySteps.length - 1 ? uiCopy.showResults : uiCopy.next, locale)} <i aria-hidden="true">→</i></button></footer>
    </section></main>
  }

  if (screen === 'handoff' && receipt && selectedTreatmentId) {
    const selectedTreatment = treatments.find(item => item.id === selectedTreatmentId)
    if (selectedTreatment) return <main className="handoff screen-enter"><DemoNotice/><Header/><section className="handoff-layout">
      <div className="handoff-image"><img src={selectedTreatment.image} alt=""/><span>{tr(uiCopy.selectedTreatmentLabel, locale)}</span><strong>{tr(selectedTreatment.name, locale)}</strong></div>
      <div className="handoff-copy"><p className="eyebrow">{tr(uiCopy.handoffEyebrow, locale)}</p><h1 tabIndex={-1}>{receipt.summary.headline}</h1>
        <div className="consultation-number"><small>{tr(uiCopy.consultationNumber, locale)}</small><strong>{receipt.consultationNumber}</strong></div>
        <div className="answer-summary">{selectedLabels.map(label => <span key={label}>{label}</span>)}</div>
        <p className="handoff-summary">{receipt.summary.body}</p><small className="handoff-note">{receipt.summary.staffNote}</small>
        <div className="handoff-instruction"><span aria-hidden="true">→</span><strong>{tr(uiCopy.passToStaff, locale)}</strong></div>
        <button className="secondary" onClick={reset}>{tr(uiCopy.nextGuest, locale)}</button>
      </div>
    </section></main>
  }

  const Card = ({ item, featured, personalized }: { item: Treatment, featured?: boolean, personalized?: boolean }) => <article className={`treatment-card ${featured ? 'featured' : ''}`}>
    <img src={item.image} alt="" loading="lazy" decoding="async" width="1200" height="900" style={{ background: 'radial-gradient(circle at 35% 30%, #ead6c5, #9a806d 52%, #57483d)' }} onError={event => {
      event.currentTarget.onerror = null
      event.currentTarget.src = 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='
      event.currentTarget.classList.add('image-fallback')
    }}/>
    <div className="treatment-copy"><p className="eyebrow">{personalized ? tr(uiCopy.recommended, locale) : tr(categoryLabels[item.category], locale)}</p><h2>{tr(item.name, locale)}</h2><p>{tr(item.subtitle, locale)}</p>
      <div className="benefit-chips">{item.benefits.slice(0, 2).map(value => <small key={value.ko}>{tr(value, locale)}</small>)}</div>
      <div className="card-meta"><span>{tr(uiCopy.duration, locale)} <b>{tr(item.duration, locale)}</b></span><span>{tr(uiCopy.downtime, locale)} <b>{tr(item.downtime, locale)}</b></span><span>{tr(uiCopy.pain, locale)} <b>{tr(item.pain, locale)}</b></span></div>
      <div className="price-row"><strong><small>{tr(item.prices[0].label, locale)}</small> {item.prices[0].price}</strong><button data-treatment-detail={item.id} onClick={() => setDetail(item)}>{tr(uiCopy.viewDetail, locale)} →</button></div>
    </div>
  </article>

  if (screen === 'results') return <main className="shell screen-enter"><DemoNotice/><Header/><section className="results-page">
    <div className="results-heading"><p className="eyebrow">{tr(uiCopy.resultsEyebrow, locale)}</p><h1 tabIndex={-1}>{tr(uiCopy.resultsTitle, locale)}</h1><p>{tr(uiCopy.resultsBody, locale)}</p><div className="answer-summary">{selectedLabels.map(label => <span key={label}>{label}</span>)}</div></div>
    <div className="results-grid">{ranked[0] && <Card item={ranked[0]} featured/>}<div className="side-results">{ranked.slice(1,3).map(item => <Card key={item.id} item={item}/>)}</div></div>
    <div className="result-actions"><button className="secondary" onClick={() => setScreen('survey')}>← {tr(uiCopy.back, locale)}</button><button className="primary" onClick={() => setScreen('catalog')}>{tr(uiCopy.viewCatalog, locale)} <i aria-hidden="true">→</i></button></div>
  </section>{detail && <Detail preview={!!preview} item={detail} locale={locale} close={() => setDetail(null)} answers={resolved.answers} completeAnswers={validSubmissionAnswers(config, resolved.answers)} configVersion={configVersion} submissionKey={submissionKey} selectedTreatmentId={selectedTreatmentId} onSelected={value => { setSelectedTreatmentId(detail.id); setReceipt(value); setDetail(null); setScreen('handoff') }}/>}</main>

  const shown = treatments.filter(item => item.visible && (category === 'all' || item.category === category))
  return <main className="shell screen-enter"><DemoNotice/><Header/><section className="catalog-page">
    <div className="catalog-heading"><div><p className="eyebrow">{tr(uiCopy.catalogEyebrow, locale)}</p><h1 tabIndex={-1}>{tr(uiCopy.catalogTitle, locale)}</h1><p>{tr(uiCopy.catalogBody, locale)}</p></div><button className="secondary" onClick={reset}>{tr(uiCopy.newGuest, locale)}</button></div>
    <nav className="category-tabs">{(['all','lifting','skin','contour','body'] as const).map(value => <button key={value} aria-current={category === value ? 'page' : undefined} onClick={() => setCategory(value)}>{tr(categoryLabels[value], locale)}</button>)}</nav>
    <div className="catalog-grid">{shown.map(item => <Card key={item.id} item={item} personalized={Object.values(answers).some(ids => ids?.length) && recommendedIds.has(item.id)}/>)}</div>
  </section>{detail && <Detail preview={!!preview} item={detail} locale={locale} close={() => setDetail(null)} answers={resolved.answers} completeAnswers={validSubmissionAnswers(config, resolved.answers)} configVersion={configVersion} submissionKey={submissionKey} selectedTreatmentId={selectedTreatmentId} onSelected={value => { setSelectedTreatmentId(detail.id); setReceipt(value); setDetail(null); setScreen('handoff') }}/>}</main>
}

function Detail({ preview = false, item, locale, close, answers, completeAnswers, configVersion, submissionKey, selectedTreatmentId, onSelected }: { preview?: boolean, item: Treatment, locale: Locale, close: () => void, answers: Answers, completeAnswers: boolean, configVersion: number, submissionKey: string, selectedTreatmentId: string | null, onSelected: (receipt: ConsultationReceipt) => void }) {
  const [selectionStatus, setSelectionStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>(selectedTreatmentId === item.id ? 'saved' : 'idle')
  const dialogRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const guardCopy = dialogGuardCopy[locale]
  useEffect(() => {
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const cleanupFocus = dialogRef.current ? activateDialogFocus(dialogRef.current, closeRef.current, close, () => document.querySelector<HTMLElement>(`[data-treatment-detail="${item.id}"]`)) : undefined
    return () => {
      cleanupFocus?.()
      document.body.style.overflow = previousBodyOverflow
    }
  }, [])
  const select = async () => {
    if (!completeAnswers) return
    if (selectedTreatmentId && selectedTreatmentId !== item.id && !window.confirm(tr(uiCopy.replaceSelection, locale))) return
    setSelectionStatus('saving')
    try {
      const receipt: ConsultationReceipt = preview ? {
        id: 'preview', consultationNumber: 'EC-TEST00', summarySource: 'fallback',
        summary: { headline: tr(item.name, locale), body: tr(item.subtitle, locale), staffNote: tr({ ko: '미리보기입니다. 실제 상담 기록은 저장되지 않습니다.', en: 'Preview only. No consultation record is saved.', ja: 'プレビューです。相談記録は保存されません。', zh: '仅供预览，不保存咨询记录。' }, locale) },
      } : await submitSelection({ submissionKey, configVersion, locale, answers, treatmentId: item.id })
      onSelected(receipt); setSelectionStatus('saved')
    } catch { setSelectionStatus('failed') }
  }
  return <div className="dialog-backdrop dialog-backdrop--detail" onMouseDown={event => event.target === event.currentTarget && close()}><button type="button" className="dialog-focus-guard" aria-label={guardCopy.last} onFocus={() => dialogRef.current && focusDialogEdge(dialogRef.current, 'last')}/><section ref={dialogRef} className="detail detail--fullscreen" role="dialog" aria-modal="true" aria-labelledby="detail-title">
    <button ref={closeRef} className="dialog-close" onClick={close} aria-label={tr(uiCopy.close, locale)}>×</button><img src={item.image} alt=""/><div className="detail-panel"><div className="detail-copy"><p className="eyebrow">{tr(categoryLabels[item.category], locale)}</p><h2 id="detail-title">{tr(item.name, locale)}</h2><p className="lede">{tr(item.description, locale)}</p>
      <dl><div><dt>{tr(uiCopy.duration, locale)}</dt><dd>{tr(item.duration, locale)}</dd></div><div><dt>{tr(uiCopy.downtime, locale)}</dt><dd>{tr(item.downtime, locale)}</dd></div><div><dt>{tr(uiCopy.pain, locale)}</dt><dd>{tr(item.pain, locale)}</dd></div></dl>
      <TreatmentMedia treatment={item} locale={locale}/>
      <h3>{tr(uiCopy.keyBenefits, locale)}</h3>
      <ul>{item.benefits.map(benefit => <li key={benefit.ko}>{tr(benefit, locale)}</li>)}</ul>
      <h3>{tr(uiCopy.bestFor, locale)}</h3><p>{tr(item.candidate, locale)}</p>
      <h3>{tr(uiCopy.packages, locale)}</h3>
      {item.prices.map(price => <div className="package" key={price.price}><span>{tr(price.label, locale)}</span><strong>{price.price} <small>KRW</small></strong></div>)}
      <small className="note">{tr(uiCopy.consultationNote, locale)}</small></div>
      {completeAnswers && <div className={`selection-action ${selectionStatus}`} role="status">{selectionStatus === 'saved' ? <strong>{tr(item.name, locale)} {tr(uiCopy.selectedTreatment, locale)}</strong> : <>{selectionStatus === 'failed' && <span>{tr(uiCopy.selectionFailed, locale)}</span>}<button className="primary" disabled={selectionStatus === 'saving'} onClick={() => void select()}>{selectionStatus === 'saving' ? tr(uiCopy.selectingTreatment, locale) : tr(selectionStatus === 'failed' ? uiCopy.retry : uiCopy.selectTreatment, locale)}</button></>}</div>}
    </div></section><button type="button" className="dialog-focus-guard" aria-label={guardCopy.first} onFocus={() => dialogRef.current && focusDialogEdge(dialogRef.current, 'first')}/></div>
}
