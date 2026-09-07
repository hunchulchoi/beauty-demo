import { useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, Handle, Position, MarkerType, applyNodeChanges, useReactFlow, useUpdateNodeInternals, type Node, type NodeProps, type Edge, type Connection } from '@xyflow/react'
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy, horizontalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { publishIssues, type AppConfig } from '../shared/app-config'
import { resolveSurvey } from '../shared/survey-flow'
import type { Answers, Locale, SurveyStep } from '../types'
import { addGroup, addQuestion, connectFlow, disconnectFlow, groupNode, localized, moveQuestion, questionNode, removeChoice, removeGroup, removeQuestion } from './flow-editor'
import { excludeTreatment, moveTreatment, reorderTreatment } from './rule-editor'
import SortableTreatment from './SortableTreatment'
import '@xyflow/react/dist/style.css'
import './flow-editor.css'

type CardData = { label: string; kind: 'question' | 'group'; index?: number; choices?: SurveyStep['choices']; condition?: string; count?: number; active?: boolean; highlighted?: boolean; selectedChoices?: string[] }
type FlowNode = Node<CardData>
function FlowCard({ id, data, selected }: NodeProps<FlowNode>) {
  const updateNodeInternals = useUpdateNodeInternals()
  const choiceOrder = data.choices?.map(c => c.id).join(',')
  useEffect(() => { updateNodeInternals(id) }, [id, choiceOrder, updateNodeInternals])
  return <div className={`flow-card ${data.kind} ${selected ? 'selected' : ''} ${data.active ? 'active' : ''} ${data.highlighted ? 'highlighted' : ''}`}>
    <Handle type="target" position={Position.Left} aria-label={`${data.label} 연결 받기`}/>
    <div className="flow-card-head"><span>{data.kind === 'question' ? `질문 ${data.index! + 1}` : '추천 그룹'}</span><strong>{data.label || '제목 없음'}</strong></div>
    {data.kind === 'question' ? <><p className="flow-condition">{data.condition}</p><div className="flow-choices">{data.choices?.map(choice => <div className={data.selectedChoices?.includes(choice.id) ? 'chosen' : ''} key={choice.id}><span>{choice.label.ko || '선택지 이름 없음'}</span><Handle type="source" id={choice.id} position={Position.Right} aria-label={`${choice.label.ko} 연결 시작`}/></div>)}</div></> : <p className="flow-group-count">시술 {data.count}개 <span>우선순위 편집</span></p>}
  </div>
}
const EMPTY_ANSWERS: Answers = {}
const nodeTypes = { card: FlowCard }
function QuestionTab({ step, index, selected, choose, hover }: { step: SurveyStep; index: number; selected: boolean; choose: () => void; hover: (active: boolean) => void }) {
  const sortable = useSortable({ id: step.id })
  return <div ref={sortable.setNodeRef} style={{ transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }} className="flow-order-item"><button className="order-grip" aria-label={`${index + 1}단계 순서 드래그`} {...sortable.attributes} {...sortable.listeners}>⠿</button><button aria-current={selected ? 'step' : undefined} onClick={choose} onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)} onFocus={() => hover(true)} onBlur={() => hover(false)}>{index + 1}단계 · {step.title.ko || '제목 없음'}</button></div>
}
function autoLayout(config: AppConfig): AppConfig['layout'] {
  const layout: AppConfig['layout'] = {}
  config.surveySteps.forEach((s, i) => { layout[questionNode(s.id)] = { x: 40, y: 40 + i * 620 } })
  Object.keys(config.recommendationGroups).forEach((id, i) => { layout[groupNode(id)] = { x: 440 + (i % 3) * 260, y: 40 + Math.floor(i / 3) * 180 } })
  return layout
}
export default function FlowEditor(props: { config: AppConfig; onChange: (config: AppConfig) => void; upload: (id: string, file: File) => void; liveAnswers?: Answers }) {
  return <ReactFlowProvider><Editor {...props}/></ReactFlowProvider>
}
function Editor({ config, onChange, upload, liveAnswers = EMPTY_ANSWERS }: { config: AppConfig; onChange: (config: AppConfig) => void; upload: (id: string, file: File) => void; liveAnswers?: Answers }) {
  const [selection, setSelection] = useState(questionNode(config.surveySteps[0].id))
  const [hoveredQuestion, setHoveredQuestion] = useState<string | null>(null)
  const [filteredQuestion, setFilteredQuestion] = useState<string | null>(null)
  const filterStep = config.surveySteps.find(s => s.id === filteredQuestion)
  const connectedGroups = (id: string | null) => new Set(config.surveySteps.find(s => s.id === id)?.choices.map(c => config.choiceGroups[c.id]).filter(Boolean) ?? [])
  const highlightedGroups = connectedGroups(hoveredQuestion)
  const filteredGroups = connectedGroups(filteredQuestion)
  useEffect(() => { if (!filterStep) setFilteredQuestion(null) }, [filterStep])
  const [locale, setLocale] = useState<Locale>('ko')
  const [message, setMessage] = useState('')
  const focusNext = useRef<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<{ label: string; run: () => AppConfig } | null>(null)
  const past = useRef<AppConfig[]>([]), future = useRef<AppConfig[]>([])
  const [, refresh] = useState(0)
  const flow = useReactFlow<FlowNode>()
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const commit = (next: AppConfig) => { if (next === config) return; past.current.push(config); future.current = []; onChange(next); setMessage(''); setPendingDelete(null) }
  const attempt = (run: () => AppConfig) => { try { commit(run()) } catch (error) { setMessage((error as Error).message) } }
  const history = (undo: boolean) => {
    const source = undo ? past.current : future.current, destination = undo ? future.current : past.current
    const next = source.pop(); if (!next) return
    destination.push(config); onChange(next); setPendingDelete(null); refresh(v => v + 1)
  }
  const issues = publishIssues(config)
  const resolved = resolveSurvey(config, liveAnswers)
  const activeChoices = Object.values(resolved.answers).flatMap(ids => ids ?? [])
  const defaults = useMemo(() => autoLayout(config), [config])
  const derivedNodes: FlowNode[] = [
    ...config.surveySteps.map((s, i) => ({ id: questionNode(s.id), type: 'card', position: config.layout[questionNode(s.id)] ?? defaults[questionNode(s.id)], selected: selection === questionNode(s.id), data: { kind: 'question' as const, label: s.title.ko, index: i, choices: s.choices, condition: s.condition ? s.condition.choiceIds.length ? '선택한 답변에 따라 표시' : '조건 미완성 · 연결 필요' : '항상 표시', active: activeChoices.length > 0 && resolved.steps.some(step => step.id === s.id), selectedChoices: resolved.answers[s.id] } })),
    ...Object.entries(config.recommendationGroups).map(([id, g]) => ({ id: groupNode(id), type: 'card', position: config.layout[groupNode(id)] ?? defaults[groupNode(id)], selected: selection === groupNode(id), data: { kind: 'group' as const, label: g.name, count: config.recommendations[id]?.length ?? 0, active: activeChoices.some(c => config.choiceGroups[c] === id) } })),
  ]
  const [nodes, setNodes] = useState<FlowNode[]>(derivedNodes)
  useEffect(() => {
    setNodes(derivedNodes)
    if (focusNext.current) {
      const node = derivedNodes.find(n => n.id === focusNext.current)
      if (node) { focusNext.current = null; void flow.setCenter(node.position.x + 140, node.position.y + 180, { zoom: .85, duration: 200 }) }
    }
  }, [config, selection, liveAnswers])
  const displayedNodes = nodes.map(node => ({ ...node, hidden: node.data.kind === 'group' && !!filterStep && !filteredGroups.has(node.id.slice(2)), data: { ...node.data, highlighted: node.data.kind === 'group' && highlightedGroups.has(node.id.slice(2)) } }))
  const edges: Edge[] = []
  const pushEdge = (source: string, choice: string, target: string, kind: string) => {
    const highlighted = kind === '추천' && source === hoveredQuestion
    edges.push({ id: JSON.stringify([source, choice, target]), source: questionNode(source), sourceHandle: choice, target, label: kind, animated: false,
      hidden: kind === '추천' && !!filterStep && !filteredGroups.has(target.slice(2)),
      className: highlighted ? 'flow-edge-highlighted' : undefined, zIndex: highlighted ? 2 : 0,
      style: { stroke: highlighted ? '#2f7351' : activeChoices.includes(choice) ? '#46694e' : kind === '질문' ? '#8b674b' : '#929888', strokeWidth: highlighted ? 3.5 : activeChoices.includes(choice) ? 3 : 1.5 }, markerEnd: { type: MarkerType.ArrowClosed }, data: { stepId: source, choiceId: choice } })
  }
  for (const step of config.surveySteps) {
    for (const id of step.condition?.choiceIds ?? []) pushEdge(step.condition!.stepId, id, questionNode(step.id), '질문')
    for (const c of step.choices) if (config.choiceGroups[c.id]) pushEdge(step.id, c.id, groupNode(config.choiceGroups[c.id]), '추천')
  }
  const selectedStep = config.surveySteps.find(s => questionNode(s.id) === selection)
  const selectedGroup = selection.startsWith('g:') ? config.recommendationGroups[selection.slice(2)] : undefined
  const groupId = selectedGroup ? selection.slice(2) : ''
  const selectedEdge = edges.find(e => e.id === selection)
  const updateStep = (change: (step: SurveyStep) => void) => { const next = structuredClone(config); change(next.surveySteps.find(s => s.id === selectedStep!.id)!); commit(next) }
  const connect = (connection: Connection) => attempt(() => connectFlow(config, connection.source.slice(2), connection.sourceHandle ?? '', connection.target))
  const choose = (id: string) => { if (id.startsWith('q:')) setFilteredQuestion(id.slice(2)); setSelection(id); setPendingDelete(null); const node = nodes.find(n => n.id === id); if (node) void flow.setCenter(node.position.x + 140, node.position.y + 180, { zoom: .85, duration: 200 }) }
  const groupRules = (recommendations: AppConfig['recommendations']) => commit({ ...config, recommendations })
  const rankedIds = config.recommendations[groupId] ?? []
  const confirmDelete = (label: string, run: () => AppConfig) => setPendingDelete({ label, run })
  return <section className="flow-studio" aria-label="추천 흐름 편집기">
    <header className="flow-toolbar"><div><h1>추천 설정</h1><p>선택지에서 선을 끌어 질문과 추천 그룹을 연결하세요.</p></div><div className="flow-tools"><button onClick={() => { const added = addQuestion(config); focusNext.current = questionNode(added.id); commit(added.config); setSelection(questionNode(added.id)) }}>질문 추가</button><button onClick={() => { setFilteredQuestion(null); const added = addGroup(config); focusNext.current = groupNode(added.id); commit(added.config); setSelection(groupNode(added.id)) }}>추천 그룹 추가</button><button disabled={!past.current.length} onClick={() => history(true)}>실행 취소</button><button disabled={!future.current.length} onClick={() => history(false)}>다시 실행</button><button onClick={() => { commit({ ...config, layout: autoLayout(config) }); requestAnimationFrame(() => void flow.fitView({ padding: .15 })) }}>자동 정렬</button><button onClick={() => { setFilteredQuestion(null); requestAnimationFrame(() => void flow.fitView({ padding: .15 })) }}>전체 보기</button></div></header>
    <div className="flow-order"><span>질문 순서</span><DndContext sensors={sensors} onDragEnd={({ active, over }) => { if (over) attempt(() => moveQuestion(config, String(active.id), config.surveySteps.findIndex(s => s.id === over.id))) }}><SortableContext items={config.surveySteps.map(s => s.id)} strategy={horizontalListSortingStrategy}>{config.surveySteps.map((step, index) => <QuestionTab key={step.id} step={step} index={index} selected={selection === questionNode(step.id)} choose={() => choose(questionNode(step.id))} hover={active => setHoveredQuestion(active ? step.id : null)}/>)}</SortableContext></DndContext></div>
    {filterStep && <div className="flow-filter" role="status"><span><strong>{filterStep.title.ko || '제목 없음'}</strong> · 추천 그룹 {filteredGroups.size}개{filteredGroups.size === 0 && <span> 연결된 추천 그룹이 없습니다.</span>}</span><button onClick={() => setFilteredQuestion(null)}>필터 해제</button></div>}
    <div className="flow-main"><div className="flow-canvas">
      <ReactFlow<FlowNode> nodes={displayedNodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={changes => setNodes(current => applyNodeChanges(changes, current))} onNodeDragStop={(_, node) => commit({ ...config, layout: { ...config.layout, [node.id]: node.position } })} onNodeMouseEnter={(_, node) => setHoveredQuestion(node.data.kind === 'question' ? node.id.slice(2) : null)} onNodeMouseLeave={() => setHoveredQuestion(null)} onNodeClick={(event, node) => { if ((event.target as Element).closest('.react-flow__handle')) return; if (node.data.kind === 'question') setFilteredQuestion(node.id.slice(2)); setSelection(node.id); setPendingDelete(null) }} onEdgeClick={(_, edge) => { setSelection(edge.id); setPendingDelete(null) }} onConnect={connect} isValidConnection={c => { try { connectFlow(config, c.source.slice(2), c.sourceHandle ?? '', c.target); return true } catch { return false } }} onConnectEnd={(_, state) => { if (state.toNode && !state.isValid) setMessage('연결할 수 없습니다. 앞선 질문 하나를 조건으로 지정하고, 기존 추천 연결은 먼저 해제해 주세요.') }} deleteKeyCode={null} minZoom={.15} maxZoom={1.5} defaultViewport={{ x: 24, y: 24, zoom: .75 }} connectOnClick nodesConnectable elementsSelectable aria-label="설문 연결 캔버스">
        <Background color="#c8c0b4" gap={24}/><Controls showInteractive={false}/><MiniMap pannable zoomable nodeColor={n => n.data.kind === 'group' ? '#8c9d82' : '#b09a82'}/>
      </ReactFlow><div className="flow-canvas-hint">드래그 또는 연결점 두 번 탭 · 카드 위치는 질문 순서와 별개입니다.</div>
    </div>
    <aside className="flow-inspector" aria-label="상세 설정">
      {message && <p role="alert" className="flow-alert">{message}</p>}
      {pendingDelete && <div className="flow-alert" role="alert"><p>{pendingDelete.label} 삭제 시 관련 연결이 제거됩니다. 후속 질문의 조건은 다시 설정해야 합니다.</p><button onClick={() => attempt(pendingDelete.run)}>삭제 확인</button><button onClick={() => setPendingDelete(null)}>취소</button></div>}
      {selectedStep && <>
        <div className="inspector-heading"><h2>질문 편집</h2><button disabled={config.surveySteps.length === 1} onClick={() => confirmDelete('이 질문', () => removeQuestion(config, selectedStep.id))}>질문 삭제</button></div>
        <label>편집 언어<select aria-label="편집 언어" value={locale} onChange={e => setLocale(e.target.value as Locale)}>{(['ko', 'en', 'ja', 'zh'] as const).map(l => <option key={l} value={l}>{({ ko: '한국어', en: 'English', ja: '日本語', zh: '中文' })[l]}</option>)}</select></label>
        <label>질문 제목<input value={selectedStep.title[locale]} onChange={e => updateStep(s => { s.title[locale] = e.target.value })}/></label>
        <label>질문 설명<textarea value={selectedStep.description[locale]} onChange={e => updateStep(s => { s.description[locale] = e.target.value })}/></label>
        <label>단계 안내<input value={selectedStep.eyebrow[locale]} onChange={e => updateStep(s => { s.eyebrow[locale] = e.target.value })}/></label>
        <label>표시 방식<select value={selectedStep.condition ? 'conditional' : 'always'} onChange={e => updateStep(s => { if (e.target.value === 'always') delete s.condition; else s.condition = { stepId: '', choiceIds: [] } })}><option value="always">항상 표시</option><option value="conditional" disabled={config.surveySteps[0].id === selectedStep.id}>답변에 따라 표시</option></select></label>
        {selectedStep.condition && <div className="condition-editor"><label>기준 질문<select value={selectedStep.condition.stepId} onChange={e => updateStep(s => { s.condition = { stepId: e.target.value, choiceIds: [] } })}><option value="">앞선 질문 선택</option>{config.surveySteps.slice(0, config.surveySteps.indexOf(selectedStep)).map(s => <option key={s.id} value={s.id}>{s.title.ko}</option>)}</select></label>{config.surveySteps.find(s => s.id === selectedStep.condition!.stepId)?.choices.map(c => <label className="check-label" key={c.id}><input type="checkbox" checked={selectedStep.condition!.choiceIds.includes(c.id)} onChange={e => updateStep(s => { s.condition!.choiceIds = e.target.checked ? [...s.condition!.choiceIds, c.id] : s.condition!.choiceIds.filter(id => id !== c.id) })}/>{c.label.ko}</label>)}<small>하나라도 선택하면 표시합니다.</small></div>}
        <div className="inspector-heading"><h3>선택지</h3><button onClick={() => updateStep(s => { s.choices.push({ id: crypto.randomUUID(), label: localized('새 선택지'), caption: localized('선택지 설명'), tags: [], tone: 'stone' }) })}>선택지 추가</button></div>
        {selectedStep.choices.map((choice, index) => <fieldset className="choice-editor" key={choice.id}><legend>선택지 {index + 1}</legend><label>선택지 이름<input aria-label={`선택지 ${index + 1} 이름`} value={choice.label[locale]} onChange={e => updateStep(s => { s.choices[index].label[locale] = e.target.value })}/></label><label>선택지 설명<input aria-label={`선택지 ${index + 1} 설명`} value={choice.caption[locale]} onChange={e => updateStep(s => { s.choices[index].caption[locale] = e.target.value })}/></label>
          <label>추천 그룹<select aria-label={`${choice.label.ko} 추천 그룹`} value={config.choiceGroups[choice.id] ?? ''} onChange={e => { const next = structuredClone(config); if (e.target.value) next.choiceGroups[choice.id] = e.target.value; else delete next.choiceGroups[choice.id]; commit(next) }}><option value="">추천 연결 없음</option>{Object.entries(config.recommendationGroups).map(([id, g]) => <option key={id} value={id}>{g.name}</option>)}</select></label>
          {config.choiceGroups[choice.id] && <button onClick={() => choose(groupNode(config.choiceGroups[choice.id]))}>추천 순서 편집</button>}
          <label>다음 질문 연결<select aria-label={`${choice.label.ko} 다음 질문 연결`} value="" onChange={e => { if (e.target.value) attempt(() => connectFlow(config, selectedStep.id, choice.id, questionNode(e.target.value))) }}><option value="">연결할 질문 선택</option>{config.surveySteps.slice(config.surveySteps.indexOf(selectedStep) + 1).map(s => <option key={s.id} value={s.id}>{s.title.ko}</option>)}</select></label>
          {config.surveySteps.filter(s => s.condition?.stepId === selectedStep.id && s.condition.choiceIds.includes(choice.id)).map(s => <button key={s.id} onClick={() => attempt(() => disconnectFlow(config, selectedStep.id, choice.id, questionNode(s.id)))}>{s.title.ko} 연결 해제</button>)}
          <div className="choice-actions"><button disabled={index === 0} onClick={() => updateStep(s => { [s.choices[index - 1], s.choices[index]] = [s.choices[index], s.choices[index - 1]] })}>위로</button><button disabled={index === selectedStep.choices.length - 1} onClick={() => updateStep(s => { [s.choices[index + 1], s.choices[index]] = [s.choices[index], s.choices[index + 1]] })}>아래로</button><button disabled={selectedStep.choices.length === 1} onClick={() => confirmDelete('이 선택지', () => removeChoice(config, selectedStep.id, choice.id))}>선택지 삭제</button></div>
        </fieldset>)}
      </>}
      {selectedGroup && <>
        <div className="inspector-heading"><h2>추천 그룹 편집</h2><button onClick={() => confirmDelete('이 추천 그룹', () => removeGroup(config, groupId))}>그룹 삭제</button></div>
        <label>그룹 이름<input value={selectedGroup.name} onChange={e => commit({ ...config, recommendationGroups: { ...config.recommendationGroups, [groupId]: { name: e.target.value } } })}/></label>
        <p className="inspector-note">연결된 선택지 {Object.values(config.choiceGroups).filter(id => id === groupId).length}개에 같은 우선순위를 적용합니다. 시술을 끌어 순서를 바꾸세요.</p>
        <DndContext sensors={sensors} onDragEnd={({ active, over }) => { if (over) groupRules(reorderTreatment(config.recommendations, groupId, String(active.id), String(over.id))) }}><SortableContext items={rankedIds} strategy={verticalListSortingStrategy}><div className="ranking-list">{rankedIds.map((id, index) => { const item = config.treatments.find(t => t.id === id); return item && <SortableTreatment key={id} item={item} index={index} total={rankedIds.length} move={delta => groupRules(moveTreatment(config.recommendations, groupId, id, delta))} exclude={() => groupRules(excludeTreatment(config.recommendations, groupId, id))} upload={file => upload(id, file)}/> })}</div></SortableContext></DndContext>
        <div className="unassigned"><h3>시술 추가</h3>{config.treatments.filter(t => !rankedIds.includes(t.id)).map(t => <button key={t.id} onClick={() => groupRules({ ...config.recommendations, [groupId]: [...rankedIds, t.id] })}>{t.name.ko} 추가</button>)}</div>
      </>}
      {selectedEdge && <><h2>연결 편집</h2><p>{config.surveySteps.find(s => s.id === selectedEdge.data?.stepId)?.choices.find(c => c.id === selectedEdge.data?.choiceId)?.label.ko} → {nodes.find(n => n.id === selectedEdge.target)?.data.label}</p><button onClick={() => attempt(() => disconnectFlow(config, String(selectedEdge.data!.stepId), String(selectedEdge.data!.choiceId), selectedEdge.target))}>연결 해제</button></>}
      {!selectedStep && !selectedGroup && !selectedEdge && <p>질문이나 추천 그룹을 선택해 편집하세요.</p>}
      {issues.length > 0 && <details className="flow-validation"><summary>게시 전 확인 {issues.length}건</summary><ul>{issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul></details>}
    </aside></div>
  </section>
}
