import { useEffect, useMemo, useState, type CSSProperties } from 'react'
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

  const BarList = ({ items, names }: { items: CountedStat[]; names: Map<string, string> }) => <div className="stat-bars">{items.slice(0, 5).map((item, index) => <div className="stat-bar" key={item.id}><div className="stat-bar-label"><b>{String(index + 1).padStart(2, '0')}</b><strong>{names.get(item.id) ?? item.id}</strong><span>{item.count}건 <em>{item.percentage}%</em></span></div><i><span style={{ width: `${Math.min(100, item.percentage)}%` }}/></i></div>)}</div>
  const peak = data?.timeline.reduce((best, item) => item.count > (best?.count ?? 0) ? item : best, data.timeline[0])
  const maxDay = Math.max(1, ...(data?.timeline.map(item => item.count) ?? [1]))
  const Donut = ({ value, tone = 'gold', label }: { value: number; tone?: 'gold' | 'rose' | 'green'; label: string }) => <div className={`donut donut-${tone}`} style={{ '--donut-value': `${Math.max(0, Math.min(100, value)) * 3.6}deg` } as CSSProperties}><div><strong>{Math.round(value)}<small>%</small></strong><span>{label}</span></div></div>

  return <section className="statistics-page">
    <header className="statistics-title"><div><p className="eyebrow">ANONYMOUS INSIGHTS</p><h1>선택 통계</h1><p>개인정보 없이 설문과 최종 시술 선택 흐름을 확인합니다.</p></div><nav aria-label="통계 기간">{ranges.map(item => <button key={item.id} aria-current={range === item.id ? 'true' : undefined} onClick={() => setRange(item.id)}>{item.label}</button>)}</nav></header>
    {error && <div className="statistics-state"><strong>통계를 불러오지 못했습니다.</strong><button onClick={() => setRetry(value => value + 1)}>통계 다시 불러오기</button></div>}
    {!error && !data && <div className="statistics-state" role="status">통계를 불러오는 중…</div>}
    {data?.total === 0 && <div className="statistics-state">선택 데이터가 아직 없습니다.</div>}
    {data && data.total > 0 && <>
      <div className="stat-summary"><article className="stat-hero"><div className="donut-card-copy"><small>CONSULTATION PULSE</small><strong>{data.total}<span>건</span></strong><p>선택이 완료된 상담</p></div><Donut value={100} label="완료"/></article><article className="stat-hero stat-hero-accent"><div className="donut-card-copy"><small>TOP TREATMENT</small><strong>{data.topTreatment ? treatmentNames.get(data.topTreatment.id) ?? data.topTreatment.id : '—'}</strong><p>가장 많이 선택된 시술</p></div><Donut value={data.topTreatment?.percentage ?? 0} tone="rose" label="점유율"/></article><article className="stat-mini stat-mini-donut"><div><small>PEAK DAY</small><strong>{peak?.count ?? 0}<span>건</span></strong><p>{peak?.date ?? '—'}</p></div><Donut value={data.total ? (peak?.count ?? 0) / data.total * 100 : 0} tone="green" label="하루 비중"/></article><article className="stat-mini"><small>ANSWER SIGNAL</small><strong>{Object.values(data.choices).reduce((sum, items) => sum + items.reduce((n, item) => n + item.count, 0), 0)}<span>건</span></strong><p>설문 선택 누적</p></article></div>
      <div className="statistics-grid"><article className="stat-card stat-card-featured"><div className="card-heading"><div><p className="card-kicker">FINAL PICKS</p><h2>최종 시술 선택</h2></div><span className="card-badge">TOP 5</span></div><BarList items={data.treatments} names={treatmentNames}/></article>{[...new Set([...config.surveySteps.map(s => s.id), ...Object.keys(data.choices)])].map(id => <article className="stat-card" key={id}><div className="card-heading"><div><p className="card-kicker">QUESTION SIGNAL</p><h2>{config.surveySteps.find(s => s.id === id)?.title.ko ?? `삭제된 질문 · ${id}`}</h2></div></div><BarList items={data.choices[id] ?? []} names={choiceNames}/></article>)}<article className="stat-card timeline-card"><div className="card-heading"><div><p className="card-kicker">ACTIVITY</p><h2>일별 선택 추이</h2></div><span className="card-badge">{ranges.find(item => item.id === range)?.label}</span></div><div className="timeline-chart" aria-label="일별 선택 추이">{data.timeline.map(item => <div className="timeline-column" key={item.date}><span>{item.count}</span><i><b style={{ height: `${Math.max(8, item.count / maxDay * 100)}%` }}/></i><small>{item.date.slice(5).replace('-', '.')}</small></div>)}</div></article></div>
      <article className="combination-table"><div className="card-heading"><div><p className="card-kicker">CUSTOMER PATHS</p><h2>설문에서 시술까지</h2></div><span className="card-badge">TOP COMBINATIONS</span></div><div className="combination-flow">{data.combinations.slice(0, 6).map(item => <div className="combination-flow-row" key={`${item.choiceId}-${item.treatmentId}`}><span className="flow-choice">{choiceNames.get(item.choiceId) ?? item.choiceId}</span><i aria-hidden="true">→</i><span className="flow-treatment">{treatmentNames.get(item.treatmentId) ?? item.treatmentId}</span><b>{item.count}건</b><em><span style={{ width: `${Math.min(100, item.count / Math.max(1, data.combinations[0]?.count ?? item.count) * 100)}%` }}/></em></div>)}</div></article>
    </>}
  </section>
}
