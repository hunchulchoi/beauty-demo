import { useEffect, useMemo, useState } from 'react'
import type { AppConfig } from '../shared/app-config'
import type { CountedStat, SelectionStatistics, StatisticsRange } from '../shared/selection-analytics'
import { loadStatistics } from './api'
import './statistics.css'

const ranges: Array<{ id: StatisticsRange; label: string }> = [{ id: '7d', label: '7일' }, { id: '30d', label: '30일' }, { id: 'all', label: '전체' }]

export default function StatisticsDashboard({ config }: { config: AppConfig }) {
  const [range, setRange] = useState<StatisticsRange>('30d')
  const [retry, setRetry] = useState(0)
  const [data, setData] = useState<SelectionStatistics | null>(null)
  const [error, setError] = useState(false)
  const treatmentNames = useMemo(() => new Map(config.treatments.map(item => [item.id, item.name.ko])), [config])
  const choiceNames = useMemo(() => new Map(config.surveySteps.flatMap(step => step.choices.map(choice => [choice.id, choice.label.ko] as const))), [config])

  useEffect(() => {
    let active = true
    setData(null); setError(false)
    loadStatistics(range).then(result => { if (active) setData(result) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [range, retry])

  const BarList = ({ items, names }: { items: CountedStat[]; names: Map<string, string> }) => <div className="stat-bars">{items.map(item => <div className="stat-bar" key={item.id}><div><strong>{names.get(item.id) ?? item.id}</strong><span>{item.count}건 · {item.percentage}%</span></div><i><span style={{ width: `${item.percentage}%` }}/></i></div>)}</div>

  return <section className="statistics-page">
    <header className="statistics-title"><div><p className="eyebrow">ANONYMOUS INSIGHTS</p><h1>선택 통계</h1><p>개인정보 없이 설문과 최종 시술 선택 흐름을 확인합니다.</p></div><nav aria-label="통계 기간">{ranges.map(item => <button key={item.id} aria-current={range === item.id ? 'true' : undefined} onClick={() => setRange(item.id)}>{item.label}</button>)}</nav></header>
    {error && <div className="statistics-state"><strong>통계를 불러오지 못했습니다.</strong><button onClick={() => setRetry(value => value + 1)}>통계 다시 불러오기</button></div>}
    {!error && !data && <div className="statistics-state" role="status">통계를 불러오는 중…</div>}
    {data?.total === 0 && <div className="statistics-state">선택 데이터가 아직 없습니다.</div>}
    {data && data.total > 0 && <>
      <div className="stat-summary"><article><small>COMPLETED</small><strong>완료 상담 {data.total}건</strong></article><article><small>TOP TREATMENT</small><strong>{data.topTreatment ? treatmentNames.get(data.topTreatment.id) ?? data.topTreatment.id : '—'}</strong><span>{data.topTreatment?.percentage ?? 0}%</span></article></div>
      <div className="statistics-grid"><article><h2>최종 시술 선택</h2><BarList items={data.treatments} names={treatmentNames}/></article>{[...new Set([...config.surveySteps.map(s => s.id), ...Object.keys(data.choices)])].map(id => <article key={id}><h2>{config.surveySteps.find(s => s.id === id)?.title.ko ?? `삭제된 질문 · ${id}`}</h2><BarList items={data.choices[id] ?? []} names={choiceNames}/></article>)}<article><h2>일별 선택 추이</h2><div className="timeline">{data.timeline.map(item => <div key={item.date}><span>{item.date}</span><strong>{item.count}건</strong></div>)}</div></article></div>
      <article className="combination-table"><h2>설문 → 최종 시술 조합</h2><div>{data.combinations.map(item => <p key={`${item.choiceId}-${item.treatmentId}`}><strong>{choiceNames.get(item.choiceId) ?? item.choiceId} → {treatmentNames.get(item.treatmentId) ?? item.treatmentId}</strong><span>{item.count}건</span></p>)}</div></article>
    </>}
  </section>
}
