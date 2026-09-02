import { useMemo, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { localize } from '../lib/i18n'
import { rankConfiguredTreatments } from '../lib/recommend'
import { defaultAppConfig, type AppConfig } from '../shared/app-config'
import type { Treatment } from '../types'
import { loadAdminConfig, login, publishAdminConfig, saveAdminConfig, uploadTreatmentImage } from './api'
import { excludeTreatment, moveTreatment, reorderTreatment } from './rule-editor'
import './admin.css'
import './upload.css'

function SortableTreatment({ item, index, total, move, exclude, upload }: { item: Treatment; index: number; total: number; move: (delta: -1 | 1) => void; exclude: () => void; upload: (file: File) => void }) {
  const sortable = useSortable({ id: item.id })
  const style = { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }
  return <article ref={sortable.setNodeRef} style={style} className="admin-treatment" data-testid="ranked-treatment">
    <button className="drag-handle" aria-label={`${item.name.ko} 드래그`} {...sortable.attributes} {...sortable.listeners}>⠿</button>
    <span className="rank">{String(index + 1).padStart(2, '0')}</span>
    <img src={item.image} alt=""/><div><strong>{item.name.ko}</strong><small>{item.category}</small><label className="image-upload">이미지 변경<input aria-label={`${item.name.ko} 이미지 변경`} type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) upload(file) }}/></label></div>
    <div className="rank-actions"><button aria-label="위로 이동" disabled={index === 0} onClick={() => move(-1)}>↑</button><button aria-label="아래로 이동" disabled={index === total - 1} onClick={() => move(1)}>↓</button><button aria-label="추천에서 제외" onClick={exclude}>×</button></div>
  </article>
}

export default function AdminApp() {
  const [authenticated, setAuthenticated] = useState(false)
  const [password, setPassword] = useState('')
  const [config, setConfig] = useState<AppConfig>(structuredClone(defaultAppConfig))
  const [version, setVersion] = useState<number | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [optionId, setOptionId] = useState(defaultAppConfig.surveySteps[0].choices[0].id)
  const [status, setStatus] = useState('')
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const step = config.surveySteps[stepIndex]
  const rankedIds = config.recommendations[optionId] ?? []
  const byId = useMemo(() => new Map(config.treatments.map(item => [item.id, item])), [config.treatments])
  const ranked = rankedIds.map(id => byId.get(id)).filter((item): item is Treatment => Boolean(item))
  const unassigned = config.treatments.filter(item => !rankedIds.includes(item.id))

  const updateRules = (recommendations: AppConfig['recommendations']) => { setConfig(current => ({ ...current, recommendations })); setStatus('저장되지 않은 변경') }
  const chooseStep = (index: number) => { setStepIndex(index); setOptionId(config.surveySteps[index].choices[0].id) }
  const onDragEnd = ({ active, over }: DragEndEvent) => { if (over && active.id !== over.id) updateRules(reorderTreatment(config.recommendations, optionId, String(active.id), String(over.id))) }

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault(); setStatus('로그인 중…')
    try {
      await login(password)
      const loaded = await loadAdminConfig()
      const selected = loaded.draft ?? loaded.published
      if (selected) { setConfig(structuredClone(selected.config)); setVersion(selected.version) }
      setAuthenticated(true); setStatus('')
    } catch { setStatus('비밀번호를 확인해 주세요.') }
  }

  const save = async () => {
    setStatus('저장 중…')
    try { const stored = await saveAdminConfig(config, version); setVersion(stored.version); setStatus(`초안 v${stored.version} 저장됨`) }
    catch (error) { setStatus(error instanceof Error && error.message === 'version_conflict' ? '다른 변경이 먼저 저장되었습니다. 새로고침해 주세요.' : '저장하지 못했습니다.') }
  }
  const publish = async () => {
    if (version === null) return
    setStatus('게시 중…')
    try { const stored = await publishAdminConfig(version); setStatus(`v${stored.version} 게시됨`) } catch { setStatus('게시하지 못했습니다.') }
  }
  const upload = async (treatmentId: string, file: File) => {
    setStatus('이미지 업로드 중…')
    try {
      const asset = await uploadTreatmentImage(file)
      setConfig(current => ({ ...current, treatments: current.treatments.map(item => item.id === treatmentId ? { ...item, image: asset.publicUrl } : item) }))
      setStatus('이미지 업로드됨 · 초안을 저장해 주세요')
    } catch { setStatus('이미지를 업로드하지 못했습니다.') }
  }

  if (!authenticated) return <main className="admin-login"><form onSubmit={submitLogin}><p className="admin-mark">É ÉCLAT</p><p className="eyebrow">PRIVATE ADMIN</p><h1>관리자 로그인</h1><label>관리자 비밀번호<input aria-label="관리자 비밀번호" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password"/></label><button type="submit">로그인</button>{status && <p role="status">{status}</p>}</form></main>

  const preview = rankConfiguredTreatments({ [step.id]: [optionId] }, config).slice(0, 3)
  return <main className="admin-shell">
    <header className="admin-header"><div><p className="admin-mark">É ÉCLAT</p><span>Configuration Studio</span></div><div className="admin-save"><span role="status">{status}</span><button onClick={save}>초안 저장</button><button className="publish" onClick={publish} disabled={version === null}>게시</button></div></header>
    <section className="admin-title"><p className="eyebrow">RECOMMENDATION LOGIC</p><h1>추천 설정</h1><p>선택지마다 고객에게 먼저 보여줄 시술 순서를 정하세요.</p></section>
    <nav className="step-tabs" aria-label="설문 단계">{config.surveySteps.map((item, index) => <button key={item.id} aria-current={stepIndex === index ? 'page' : undefined} onClick={() => chooseStep(index)}>{index + 1}단계</button>)}</nav>
    <div className="admin-workspace">
      <aside className="option-list"><h2>{step.title.ko}</h2>{step.choices.map(choice => <button key={choice.id} aria-label={choice.label.ko} aria-current={choice.id === optionId ? 'true' : undefined} onClick={() => setOptionId(choice.id)}><strong>{choice.label.ko}</strong><small>{choice.caption.ko}</small></button>)}</aside>
      <section className="ranking-panel"><div className="panel-heading"><div><p className="eyebrow">PRIORITY</p><h2>{step.choices.find(choice => choice.id === optionId)?.label.ko} 추천 순서</h2></div><span>끌어서 순서 변경</span></div>
        <DndContext sensors={sensors} onDragEnd={onDragEnd}><SortableContext items={rankedIds} strategy={verticalListSortingStrategy}><div className="ranking-list">{ranked.map((item, index) => <SortableTreatment key={item.id} item={item} index={index} total={ranked.length} move={delta => updateRules(moveTreatment(config.recommendations, optionId, item.id, delta))} exclude={() => updateRules(excludeTreatment(config.recommendations, optionId, item.id))} upload={file => void upload(item.id, file)}/>)}</div></SortableContext></DndContext>
        {unassigned.length > 0 && <div className="unassigned"><h3>추천 제외</h3>{unassigned.map(item => <button key={item.id} onClick={() => updateRules({ ...config.recommendations, [optionId]: [...rankedIds, item.id] })}>+ {item.name.ko}</button>)}</div>}
      </section>
      <aside className="preview-panel"><p className="eyebrow">LIVE PREVIEW</p><h2>상위 추천</h2>{preview.map((item, index) => <div key={item.id}><span>0{index + 1}</span><img src={item.image} alt=""/><strong>{localize(item.name, 'ko')}</strong></div>)}</aside>
    </div>
  </main>
}
