import { useEffect, useMemo, useState } from 'react'
import type { AppConfig } from '../shared/app-config'
import type { CountedStat, SelectionStatistics, StatisticsRange } from '../shared/selection-analytics'
import { loadStatistics } from './api'
import './statistics.css'

const ranges: Array<{ id: StatisticsRange; label: string }> = [{ id: '7d', label: '7일' }, { id: '30d', label: '30일' }, { id: 'all', label: '전체' }]
const colors = ['#bf764d', '#507e79', '#b99443', '#926981', '#748c51', '#527ca0', '#aa665e', '#827761']
const number = (value: number) => value.toLocaleString('ko-KR')

function Distribution({ title, items, names, multiple = false }: { title: string; items: CountedStat[]; names: Map<string, string>; multiple?: boolean }) {
  const [active, setActive] = useState<string | null>(null)
  const sorted = [...items].filter(item => item.count > 0).sort((a, b) => b.count - a.count)
  const total = sorted.reduce((sum, item) => sum + item.count, 0)
  const selected = sorted.find(item => item.id === active)
  let offset = 0
  return <article className="insight-distribution"><h2>{title}</h2><p>{multiple ? '복수 응답 · 선택 횟수 기준 비중' : '최종 선택 건수 기준 비중'}</p>
    {total ? <><div className="distribution-visual"><svg viewBox="0 0 220 220" role="img" aria-label={title + ' 분포'}>
      {sorted.map((item, index) => {
        const share = item.count / total * 100, start = offset; offset += share
        return <circle key={item.id} cx="110" cy="110" r="83" fill="none" stroke={colors[index % colors.length]} strokeWidth={active === item.id ? 31 : 26} pathLength="100" strokeDasharray={share + ' ' + (100 - share)} strokeDashoffset={-start} transform="rotate(-90 110 110)" opacity={active && active !== item.id ? .25 : 1}><title>{names.get(item.id) ?? item.id}: {item.count}건, {share.toFixed(1)}%</title></circle>
      })}
      </svg><div className="distribution-center"><strong>{selected ? (selected.count / total * 100).toFixed(1) + '%' : number(total)}</strong><span>{selected ? names.get(selected.id) ?? selected.id : '총 선택'}</span></div></div>
      <ul className="distribution-legend">{sorted.map((item, index) => <li key={item.id}><button onMouseEnter={() => setActive(item.id)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(item.id)} onBlur={() => setActive(null)} onClick={() => setActive(item.id)} aria-pressed={active === item.id}><i style={{ background: colors[index % colors.length] }}/><span>{names.get(item.id) ?? item.id}</span><b>{number(item.count)}건</b><small>{(item.count / total * 100).toFixed(1)}%</small></button></li>)}</ul></> : <div className="insight-no-data">이 질문의 응답이 아직 없습니다.</div>}
  </article>
}

function Paths({ items, choices, treatments }: { items: SelectionStatistics['combinations']; choices: Map<string, string>; treatments: Map<string, string> }) {
  const [active, setActive] = useState<number | null>(null)
  const links = [...items].filter(item => item.count > 0).sort((a, b) => b.count - a.count).slice(0, 8)
  const sources = [...new Set(links.map(item => item.choiceId))], targets = [...new Set(links.map(item => item.treatmentId))]
  const max = Math.max(1, ...links.map(item => item.count))
  const height = Math.max(240, Math.max(sources.length, targets.length) * 54)
  const y = (index: number, count: number) => count === 1 ? height / 2 : 28 + index * (height - 56) / (count - 1)
  return <article className="insight-paths"><div className="insight-panel-heading"><div><h2>설문에서 시술까지</h2><p>상위 {links.length}개 조합 · 연결선이 굵을수록 자주 선택된 조합입니다.</p></div><span>복수 응답 포함</span></div>
    {!links.length ? <div className="insight-no-data">표시할 조합이 아직 없습니다.</div> : <><div className="path-scroll"><svg className="path-chart" viewBox={'0 0 1000 ' + height} role="img" aria-label="설문 선택과 최종 시술의 연결 흐름">
      {links.map((item, index) => { const from = y(sources.indexOf(item.choiceId), sources.length), to = y(targets.indexOf(item.treatmentId), targets.length); return <path key={item.choiceId + '-' + item.treatmentId} d={'M 238 ' + from + ' C 410 ' + from + ', 580 ' + to + ', 744 ' + to} fill="none" stroke={colors[sources.indexOf(item.choiceId) % colors.length]} strokeWidth={item.count / max * 28} opacity={active === null ? .4 : active === index ? .85 : .07}><title>{choices.get(item.choiceId) ?? item.choiceId} → {treatments.get(item.treatmentId) ?? item.treatmentId}: {item.count}건</title></path> })}
      {sources.map((id, index) => <g key={id}><rect x="226" y={y(index, sources.length) - 16} width="12" height="32" rx="4" fill={colors[index % colors.length]}/><text x="212" y={y(index, sources.length) + 5} textAnchor="end">{choices.get(id) ?? id}</text></g>)}
      {targets.map((id, index) => <g key={id}><rect x="744" y={y(index, targets.length) - 16} width="12" height="32" rx="4" fill="#648981"/><text x="770" y={y(index, targets.length) + 5}>{treatments.get(id) ?? id}</text></g>)}
      </svg></div><div className="path-legend">{links.map((item, index) => <button className="combination-flow-row" key={item.choiceId + '-' + item.treatmentId} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} onClick={() => setActive(index)} aria-pressed={active === index}><i style={{ background: colors[sources.indexOf(item.choiceId) % colors.length] }}/><span>{choices.get(item.choiceId) ?? item.choiceId} → {treatments.get(item.treatmentId) ?? item.treatmentId}</span><b>{number(item.count)}건</b></button>)}</div></>}
  </article>
}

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
  const timeline = [...(data?.timeline ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const maxDay = Math.max(1, ...timeline.map(item => item.count))
  const questions = [...new Set([...config.surveySteps.map(s => s.id), ...Object.keys(data?.choices ?? {})])]
  return <section className="statistics-page">
    <header className="statistics-title"><div><h1>선택 통계<span>고객의 선택을 한눈에</span></h1><p>관심사부터 최종 시술까지, 상담에서 발견한 패턴을 확인하세요.</p></div><nav aria-label="통계 기간">{ranges.map(item => <button key={item.id} aria-current={range === item.id ? 'true' : undefined} onClick={() => setRange(item.id)}>{item.label}</button>)}</nav></header>
    {error && <div className="statistics-state" role="alert"><strong>통계를 불러오지 못했습니다.</strong><button onClick={() => setRetry(value => value + 1)}>통계 다시 불러오기</button></div>}
    {!error && !data && <div className="statistics-state" role="status">통계를 불러오는 중…</div>}
    {data?.total === 0 && <div className="statistics-state"><strong>선택 데이터가 아직 없습니다.</strong><p>고객이 시술 선택을 완료하면 분포와 연결 흐름이 여기에 표시됩니다.</p></div>}
    {data && data.total > 0 && <>
      <div className="insight-overview"><div className="overview-total"><span>선택이 완료된 상담</span><strong>{number(data.total)}<small>건</small></strong><p>{ranges.find(item => item.id === range)?.label} 집계 · 익명 상담 기록</p></div><div className="overview-winner"><span>가장 많이 선택된 시술</span><strong>{data.topTreatment ? treatmentNames.get(data.topTreatment.id) ?? data.topTreatment.id : '—'}</strong><p><b>{data.topTreatment?.percentage ?? 0}%</b>의 상담에서 선택</p></div><div className="overview-activity"><span>일별 상담 기록</span><div className="activity-scroll"><div className="activity-bars" role="img" aria-label="일별 선택 추이">{timeline.map(item => <div key={item.date} title={item.date + ' · ' + item.count + '건'}><i style={{ height: item.count / maxDay * 100 + '%' }}/><span>{item.count}</span></div>)}</div></div><p>{timeline[0]?.date ?? '—'} — {timeline.at(-1)?.date ?? '—'} · 기록이 있는 날짜 기준</p></div></div>
      <div className="insight-section-heading"><h2>선택의 분포</h2><p>항목을 선택하면 차트에서 해당 비중을 강조합니다.</p></div>
      <div className="insight-distributions"><Distribution key={range + '-treatments'} title="최종 시술 선택" items={data.treatments} names={treatmentNames}/>{questions.map(id => <Distribution key={range + '-' + id} title={config.surveySteps.find(s => s.id === id)?.title.ko ?? '삭제된 질문 · ' + id} items={data.choices[id] ?? []} names={choiceNames} multiple/>)}</div>
      <Paths key={range} items={data.combinations} choices={choiceNames} treatments={treatmentNames}/>
    </>}
  </section>
}
