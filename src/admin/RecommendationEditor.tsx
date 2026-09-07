import { useEffect, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { publishIssues, type AppConfig } from '../shared/app-config'
import { resolveSurvey } from '../shared/survey-flow'
import type { Answers, Locale, SurveyStep } from '../types'
import { addGroup, addQuestion, connectFlow, disconnectFlow, localized, moveQuestion, questionNode, removeChoice, removeGroup, removeQuestion } from './flow-editor'
import { excludeTreatment, moveTreatment, reorderTreatment } from './rule-editor'
import SortableTreatment from './SortableTreatment'
import './recommendation-editor.css'

function QuestionItem({ step, index, selected, choose }: { step: SurveyStep; index: number; selected: boolean; choose: () => void }) {
  const sortable = useSortable({ id: step.id })
  return <li ref={sortable.setNodeRef} style={{ transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }}>
    <button className="question-grip" aria-label={`${index + 1}단계 순서 드래그`} {...sortable.attributes} {...sortable.listeners}><svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">{[5,10,15].flatMap(y => [5,11].map(x => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4"/>))}</svg></button>
    <button className="question-link" aria-current={selected ? 'step' : undefined} onClick={choose}><span>{index + 1}단계 · {step.title.ko || '제목 없음'}</span><small>{step.choices.length}개 선택지 · {step.condition ? '조건부 표시' : '항상 표시'}</small></button>
  </li>
}

export default function RecommendationEditor({ config, onChange, upload, liveAnswers = {} }: { config: AppConfig; onChange: (config: AppConfig) => void; upload: (id: string, file: File) => void; liveAnswers?: Answers }) {
  const [stepId, setStepId] = useState(config.surveySteps[0].id)
  const selectedStep = config.surveySteps.find(s => s.id === stepId) ?? config.surveySteps[0]
  const stepIndex = config.surveySteps.indexOf(selectedStep)
  const [groupId, setGroupId] = useState('')
  const [managedGroupId, setManagedGroupId] = useState('')
  const selectedGroup = config.recommendationGroups[groupId]
  const [locale, setLocale] = useState<Locale>('ko')
  const [message, setMessage] = useState('')
  const [pendingDelete, setPendingDelete] = useState<{ label: string; run: () => AppConfig } | null>(null)
  const deleteConfirm = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (pendingDelete) deleteConfirm.current?.focus() }, [pendingDelete])
  const past = useRef<AppConfig[]>([]), future = useRef<AppConfig[]>([])
  const groupHeading = useRef<HTMLHeadingElement>(null)
  const groupTrigger = useRef<HTMLElement | null>(null)
  const questionHeading = useRef<HTMLHeadingElement>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const commit = (next: AppConfig) => { if (next === config) return; past.current.push(config); future.current = []; onChange(next); setMessage(''); setPendingDelete(null) }
  const attempt = (run: () => AppConfig) => { try { commit(run()) } catch (error) { setMessage((error as Error).message) } }
  const history = (undo: boolean) => {
    const source = undo ? past.current : future.current, destination = undo ? future.current : past.current
    const next = source.pop(); if (!next) return
    destination.push(config); onChange(next); setPendingDelete(null); setMessage('')
  }
  const choose = (id: string) => { setStepId(id); setGroupId(''); setPendingDelete(null); setMessage('') }
  const openGroup = (id: string) => { groupTrigger.current = document.activeElement as HTMLElement; setGroupId(id); setPendingDelete(null); if (groupId === id) groupHeading.current?.focus() }
  const closeGroup = () => { setGroupId(''); groupTrigger.current?.focus() }
  useEffect(() => { questionHeading.current?.focus() }, [selectedStep.id])
  useEffect(() => { if (selectedGroup) groupHeading.current?.focus() }, [groupId])
  const updateStep = (change: (step: SurveyStep) => void) => { const next = structuredClone(config); change(next.surveySteps.find(s => s.id === selectedStep.id)!); commit(next) }
  const groupRules = (recommendations: AppConfig['recommendations']) => commit({ ...config, recommendations })
  const confirmDelete = (label: string, run: () => AppConfig) => setPendingDelete({ label, run })
  const rankedIds = config.recommendations[groupId] ?? []
  const issues = publishIssues(config)
  const acceptedAnswers = resolveSurvey(config, liveAnswers).answers
  const parent = config.surveySteps.find(s => s.id === selectedStep.condition?.stepId)
  const conditionNames = parent?.choices.filter(c => selectedStep.condition?.choiceIds.includes(c.id)).map(c => `‘${c.label.ko}’`).join(', ')
  const conditionSummary = !selectedStep.condition ? '모든 고객에게 표시합니다.' : parent && conditionNames ? `${config.surveySteps.indexOf(parent) + 1}단계에서 ${conditionNames} 중 하나라도 선택하면 표시합니다.` : '표시 조건을 완성해 주세요.'

  return <section className="recommendation-editor" aria-label="추천 설정 편집기">
    <header className="settings-heading"><div><h1>추천 설정</h1><p>질문을 선택하고, 각 답변에 맞는 추천을 연결하세요.</p></div><div className="settings-history"><button disabled={!past.current.length} onClick={() => history(true)}>실행 취소</button><button disabled={!future.current.length} onClick={() => history(false)}>다시 실행</button></div></header>
    <div className="settings-workspace">
      <aside className="question-sidebar" aria-label="질문 목록">
        <div className="section-heading"><h2>설문 질문 <span>{config.surveySteps.length}</span></h2><button onClick={() => { const added = addQuestion(config); commit(added.config); choose(added.id) }}>질문 추가</button></div>
        <p className="settings-note">위에서 아래 순서로 진행합니다.</p>
        <DndContext sensors={sensors} onDragEnd={({ active, over }) => { if (over) attempt(() => moveQuestion(config, String(active.id), config.surveySteps.findIndex(s => s.id === over.id))) }}><SortableContext items={config.surveySteps.map(s => s.id)} strategy={verticalListSortingStrategy}><ol className="question-list">{config.surveySteps.map((step, index) => <QuestionItem key={step.id} step={step} index={index} selected={step.id === selectedStep.id} choose={() => choose(step.id)}/>)}</ol></SortableContext></DndContext>
        <details className="group-library"><summary>추천 그룹 관리 <span>{Object.keys(config.recommendationGroups).length}</span></summary><p className="settings-note">여러 선택지에 같은 그룹을 연결할 수 있습니다.</p><label>추천 그룹 선택<select value={config.recommendationGroups[managedGroupId] ? managedGroupId : ''} onChange={e => setManagedGroupId(e.target.value)}><option value="">그룹 선택</option>{Object.entries(config.recommendationGroups).map(([id, g]) => <option key={id} value={id}>{g.name || '이름 없음'}</option>)}</select></label><button disabled={!config.recommendationGroups[managedGroupId]} onClick={() => openGroup(managedGroupId)}>그룹 편집</button><button onClick={() => { const added = addGroup(config); commit(added.config); setManagedGroupId(added.id); openGroup(added.id) }}>추천 그룹 추가</button></details>
      </aside>
      <section className="question-content" aria-label="질문 상세 설정">
        {message && <p role="alert" className="settings-alert">{message}</p>}
        {pendingDelete && <div className="settings-alert" role="alert"><p>{pendingDelete.label} 삭제 시 관련 연결도 제거됩니다. 후속 질문의 표시 조건을 확인해 주세요.</p><button ref={deleteConfirm} onClick={() => { attempt(pendingDelete.run); questionHeading.current?.focus() }}>삭제 확인</button><button onClick={() => setPendingDelete(null)}>취소</button></div>}
        <div className="section-heading"><h2 ref={questionHeading} tabIndex={-1}>{stepIndex + 1}단계 질문</h2><div className="question-actions"><button aria-label="질문 위로" disabled={stepIndex === 0} onClick={() => attempt(() => moveQuestion(config, selectedStep.id, stepIndex - 1))}>위로</button><button aria-label="질문 아래로" disabled={stepIndex === config.surveySteps.length - 1} onClick={() => attempt(() => moveQuestion(config, selectedStep.id, stepIndex + 1))}>아래로</button><button disabled={config.surveySteps.length === 1} onClick={() => confirmDelete('이 질문', () => removeQuestion(config, selectedStep.id))}>질문 삭제</button></div></div>
        <div className="question-basics"><label>질문 제목<input value={selectedStep.title[locale]} onChange={e => updateStep(s => { s.title[locale] = e.target.value })}/></label><label>편집 언어<select value={locale} onChange={e => setLocale(e.target.value as Locale)}>{(['ko', 'en', 'ja', 'zh'] as const).map(l => <option key={l} value={l}>{({ ko: '한국어', en: 'English', ja: '日本語', zh: '中文' })[l]}</option>)}</select></label></div>
        <details className="question-copy" key={`copy-${selectedStep.id}`}><summary>설명과 단계 안내 편집</summary><label>질문 설명<textarea value={selectedStep.description[locale]} onChange={e => updateStep(s => { s.description[locale] = e.target.value })}/></label><label>단계 안내<input value={selectedStep.eyebrow[locale]} onChange={e => updateStep(s => { s.eyebrow[locale] = e.target.value })}/></label></details>
        <section className="question-condition" aria-label="질문 표시 조건"><div className="section-heading"><h3>표시 조건</h3><label><span className="sr-only">표시 방식</span><select value={selectedStep.condition ? 'conditional' : 'always'} onChange={e => updateStep(s => { if (e.target.value === 'always') delete s.condition; else s.condition = { stepId: '', choiceIds: [] } })}><option value="always">항상 표시</option><option value="conditional" disabled={stepIndex === 0}>답변에 따라 표시</option></select></label></div><p className="condition-summary">{conditionSummary}</p>
        {selectedStep.condition && <div className="condition-fields"><label>기준 질문<select value={selectedStep.condition.stepId} onChange={e => updateStep(s => { s.condition = { stepId: e.target.value, choiceIds: [] } })}><option value="">앞선 질문 선택</option>{config.surveySteps.slice(0, stepIndex).map((s, i) => <option key={s.id} value={s.id}>{i + 1}단계 · {s.title.ko}</option>)}</select></label><div className="condition-options">{parent?.choices.map(c => <label key={c.id}><input type="checkbox" checked={selectedStep.condition!.choiceIds.includes(c.id)} onChange={e => updateStep(s => { s.condition!.choiceIds = e.target.checked ? [...s.condition!.choiceIds, c.id] : s.condition!.choiceIds.filter(id => id !== c.id) })}/>{c.label.ko}</label>)}</div></div>}
        </section>
        <div className="section-heading connections-heading"><h3>선택지와 추천 연결</h3><button onClick={() => updateStep(s => { s.choices.push({ id: crypto.randomUUID(), label: localized('새 선택지'), caption: localized('선택지 설명'), tags: [], tone: 'stone' }) })}>선택지 추가</button></div>
        <p className="settings-note">추천 그룹을 연결하고, 필요한 경우 후속 질문을 지정하세요.</p>
        <div className="connections-scroll"><table aria-label="선택지별 연결" className="connections-table"><thead><tr><th scope="col">선택지</th><th scope="col">추천 그룹</th><th scope="col">이어서 표시할 질문</th><th scope="col"><span className="sr-only">선택지 관리</span></th></tr></thead><tbody>{selectedStep.choices.map((choice, index) => {
          const linkedQuestions = config.surveySteps.filter(s => s.condition?.stepId === selectedStep.id && s.condition.choiceIds.includes(choice.id))
          const availableQuestions = config.surveySteps.slice(stepIndex + 1).filter(s => !s.condition?.stepId || s.condition.stepId === selectedStep.id).filter(s => !linkedQuestions.includes(s))
          return <tr key={choice.id} className={acceptedAnswers[selectedStep.id]?.includes(choice.id) ? 'answer-selected' : ''}>
            <td><input aria-label={`선택지 ${index + 1} 이름`} value={choice.label[locale]} onChange={e => updateStep(s => { s.choices[index].label[locale] = e.target.value })}/><details><summary>설명 편집</summary><textarea aria-label={`선택지 ${index + 1} 설명`} value={choice.caption[locale]} onChange={e => updateStep(s => { s.choices[index].caption[locale] = e.target.value })}/></details></td>
            <td><select aria-label={`${choice.label.ko} 추천 그룹`} value={config.choiceGroups[choice.id] ?? ''} onChange={e => { const next = structuredClone(config); if (e.target.value) next.choiceGroups[choice.id] = e.target.value; else delete next.choiceGroups[choice.id]; commit(next) }}><option value="">추천 연결 없음</option>{Object.entries(config.recommendationGroups).map(([id, g]) => <option key={id} value={id}>{g.name || '이름 없음'}</option>)}</select>{config.choiceGroups[choice.id] && <button className="text-action" aria-label={`${choice.label.ko} 추천 순서 편집`} onClick={() => openGroup(config.choiceGroups[choice.id])}>추천 순서 편집</button>}</td>
            <td>{linkedQuestions.map(s => <div className="linked-question" key={s.id}><span>{config.surveySteps.indexOf(s) + 1}단계 · {s.title.ko}</span><button aria-label={`${choice.label.ko} → ${s.title.ko} 연결 해제`} onClick={() => attempt(() => disconnectFlow(config, selectedStep.id, choice.id, questionNode(s.id)))}>해제</button></div>)}<select aria-label={`${choice.label.ko} 다음 질문 연결`} value="" onChange={e => { if (e.target.value) attempt(() => connectFlow(config, selectedStep.id, choice.id, questionNode(e.target.value))) }}><option value="">{linkedQuestions.length ? '질문 추가 연결' : '추가 질문 없음'}</option>{availableQuestions.map(s => <option key={s.id} value={s.id}>{config.surveySteps.indexOf(s) + 1}단계 · {s.title.ko}</option>)}</select></td>
            <td><details className="choice-menu"><summary aria-label={`선택지 ${index + 1} 관리`}>관리</summary><button disabled={index === 0} onClick={() => updateStep(s => { [s.choices[index - 1], s.choices[index]] = [s.choices[index], s.choices[index - 1]] })}>위로</button><button disabled={index === selectedStep.choices.length - 1} onClick={() => updateStep(s => { [s.choices[index + 1], s.choices[index]] = [s.choices[index], s.choices[index + 1]] })}>아래로</button><button disabled={selectedStep.choices.length === 1} onClick={() => confirmDelete('이 선택지', () => removeChoice(config, selectedStep.id, choice.id))}>삭제</button></details></td>
          </tr>
        })}</tbody></table></div>
        {selectedGroup && <section className="group-editor" aria-label="추천 그룹 편집"><div className="section-heading"><h2 ref={groupHeading} tabIndex={-1}>추천 그룹 편집</h2><div><button onClick={() => confirmDelete('이 추천 그룹', () => removeGroup(config, groupId))}>그룹 삭제</button><button onClick={closeGroup}>그룹 편집 닫기</button></div></div>
        <label>그룹 이름<input value={selectedGroup.name} onChange={e => commit({ ...config, recommendationGroups: { ...config.recommendationGroups, [groupId]: { name: e.target.value } } })}/></label>
        <p className="inspector-note">연결된 선택지 {Object.values(config.choiceGroups).filter(id => id === groupId).length}개에 같은 우선순위를 적용합니다. 시술을 끌어 순서를 바꾸세요.</p>
        <DndContext sensors={sensors} onDragEnd={({ active, over }) => { if (over) groupRules(reorderTreatment(config.recommendations, groupId, String(active.id), String(over.id))) }}><SortableContext items={rankedIds} strategy={verticalListSortingStrategy}><div className="ranking-list">{rankedIds.map((id, index) => { const item = config.treatments.find(t => t.id === id); return item && <SortableTreatment key={id} item={item} index={index} total={rankedIds.length} move={delta => groupRules(moveTreatment(config.recommendations, groupId, id, delta))} exclude={() => groupRules(excludeTreatment(config.recommendations, groupId, id))} upload={file => upload(id, file)}/> })}</div></SortableContext></DndContext>
        <div className="unassigned"><h3>시술 추가</h3>{config.treatments.filter(t => !rankedIds.includes(t.id)).map(t => <button key={t.id} onClick={() => groupRules({ ...config.recommendations, [groupId]: [...rankedIds, t.id] })}>{t.name.ko} 추가</button>)}</div>
        </section>}
        {issues.length > 0 && <details className="settings-validation"><summary>게시 전 확인 {issues.length}건</summary><ul>{issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></details>}
      </section>
    </div>
  </section>
}
