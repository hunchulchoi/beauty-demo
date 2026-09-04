import { useEffect, useMemo, useState } from 'react'
import type { AppConfig } from '../shared/app-config'
import type { Locale, Treatment, TreatmentCategory } from '../types'
import type { TreatmentTranslation } from '../shared/treatment-translation'
import { requestTreatmentTranslation, type AssetPurpose } from './api'
import { addPackage, createTreatment, duplicateTreatment, movePackage, removePackage } from './treatment-editor'
import TreatmentMediaSettings from './TreatmentMediaSettings'
import './treatment-settings.css'

const languages: Array<{ id: Locale; label: string }> = [{ id: 'ko', label: '한국어' }, { id: 'en', label: 'English' }, { id: 'ja', label: '日本語' }, { id: 'zh', label: '中文' }]
const categories: Array<{ id: TreatmentCategory; label: string }> = [{ id: 'lifting', label: '리프팅' }, { id: 'skin', label: '스킨' }, { id: 'contour', label: '윤곽' }, { id: 'body', label: '바디' }]

type Props = {
  config: AppConfig
  onChange: (change: (config: AppConfig) => AppConfig) => void
  upload: (file: File, purpose: AssetPurpose) => Promise<string>
  setStatus: (status: string) => void
}

export default function TreatmentSettings({ config, onChange, upload, setStatus }: Props) {
  const [selectedId, setSelectedId] = useState(config.treatments[0]?.id ?? '')
  const [locale, setLocale] = useState<Locale>('ko')
  const [query, setQuery] = useState('')
  const [translation, setTranslation] = useState<TreatmentTranslation | null>(null)
  const [translating, setTranslating] = useState(false)
  const selected = config.treatments.find(item => item.id === selectedId) ?? config.treatments[0]
  const filtered = useMemo(() => config.treatments.filter(item => `${item.name.ko} ${item.category}`.toLowerCase().includes(query.trim().toLowerCase())), [config.treatments, query])

  useEffect(() => { if (!config.treatments.some(item => item.id === selectedId)) setSelectedId(config.treatments[0]?.id ?? '') }, [config.treatments, selectedId])
  useEffect(() => setTranslation(null), [selectedId])

  if (!selected) return <section className="treatment-empty"><h1>시술·패키지</h1><p>첫 시술을 추가해 콘텐츠 운영을 시작하세요.</p><button onClick={() => { const created = createTreatment(config); onChange(() => created.config); setSelectedId(created.treatmentId) }}>시술 추가</button></section>

  const update = (change: (item: Treatment) => Treatment) => {
    onChange(current => ({ ...current, treatments: current.treatments.map(item => item.id === selected.id ? change(item) : item) }))
    setStatus('저장되지 않은 변경')
  }
  const updateLocalized = (field: 'name' | 'subtitle' | 'description' | 'candidate' | 'duration' | 'downtime' | 'pain', value: string) => update(item => ({ ...item, [field]: { ...item[field], [locale]: value } }))
  const uploadCover = async (file: File) => {
    setStatus('대표 이미지 업로드 중…')
    try {
      const image = await upload(file, 'cover')
      update(item => ({ ...item, image }))
      setStatus('대표 이미지가 추가되었습니다 · 초안을 저장해 주세요')
    } catch {
      setStatus('대표 이미지를 업로드하지 못했습니다. JPEG, PNG, WebP 파일(10MB 이하)로 다시 시도해 주세요.')
    }
  }
  const translate = async () => {
    setTranslating(true); setTranslation(null); setStatus('agy가 번역을 제안하는 중…')
    try {
      const result = await requestTreatmentTranslation({ name: selected.name.ko, subtitle: selected.subtitle.ko, description: selected.description.ko, benefits: selected.benefits.map(item => item.ko), candidate: selected.candidate.ko, packageLabels: selected.prices.map(item => item.label.ko) })
      setTranslation(result); setStatus('번역 제안을 확인한 뒤 적용해 주세요')
    } catch { setStatus('번역하지 못했습니다. 잠시 후 다시 시도해 주세요.') }
    finally { setTranslating(false) }
  }
  const applyTranslation = () => {
    if (!translation) return
    update(item => {
      const next = structuredClone(item)
      for (const target of ['en', 'ja', 'zh'] as const) {
        const value = translation[target]
        next.name[target] = value.name; next.subtitle[target] = value.subtitle; next.description[target] = value.description; next.candidate[target] = value.candidate
        next.benefits = next.benefits.map((benefit, index) => ({ ...benefit, [target]: value.benefits[index] ?? benefit[target] }))
        next.prices = next.prices.map((price, index) => ({ ...price, label: { ...price.label, [target]: value.packageLabels[index] ?? price.label[target] } }))
      }
      return next
    })
    setTranslation(null); setStatus('AI 번역이 초안에 적용되었습니다')
  }

  return <section className="treatment-settings">
    <header className="treatment-settings-title"><div><h1>시술·패키지</h1><p>가격과 소개 콘텐츠를 편집하고 게시 전 다국어 표현을 검토하세요.</p></div><div><button onClick={() => { const created = createTreatment(config); onChange(() => created.config); setSelectedId(created.treatmentId); setStatus('새 시술이 추가되었습니다') }}>시술 추가</button><button onClick={() => { const created = duplicateTreatment(config, selected.id); onChange(() => created.config); setSelectedId(created.treatmentId); setStatus('시술 복사본이 추가되었습니다') }}>복제</button></div></header>
    <div className="treatment-settings-grid">
      <aside className="treatment-browser"><label>시술 검색<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="시술명 또는 카테고리"/></label><div>{filtered.map(item => <button key={item.id} aria-current={item.id === selected.id ? 'true' : undefined} onClick={() => setSelectedId(item.id)}><img src={item.image} alt=""/><span><strong>{item.name.ko}</strong><small>{categories.find(category => category.id === item.category)?.label} · {item.visible ? '노출 중' : '숨김'}</small></span></button>)}</div>{filtered.length === 0 && <p>검색 결과가 없습니다.</p>}</aside>
      <div className="treatment-editor-panel">
        <div className="treatment-editor-head"><div><h2>{selected.name.ko}</h2><code>{selected.id}</code></div><button className={selected.visible ? 'visibility on' : 'visibility'} aria-label={`${selected.name.ko} ${selected.visible ? '숨기기' : '노출하기'}`} onClick={() => update(item => ({ ...item, visible: !item.visible }))}>{selected.visible ? '고객 화면 노출 중' : '숨김 상태'}</button></div>
        <div className="treatment-cover-upload"><img src={selected.image} alt=""/><label>대표 이미지 변경<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) void uploadCover(file); event.target.value = '' }}/></label></div>
        <div className="language-tabs" role="tablist" aria-label="편집 언어">{languages.map(language => <button role="tab" aria-selected={locale === language.id} key={language.id} onClick={() => setLocale(language.id)}>{language.label}</button>)}</div>
        {locale === 'ko' && <div className="translation-action"><div><strong>AI 다국어 번역</strong><p>한국어 내용을 영어·일본어·중국어 제안으로 만듭니다.</p></div><button disabled={translating} onClick={() => void translate()}>{translating ? '번역 중…' : 'AI 번역 추천'}</button></div>}
        {translation && <section className="translation-preview" aria-label="AI 번역 미리보기"><header><div><h3>번역 제안</h3><p>기존 번역은 적용 버튼을 누르기 전까지 유지됩니다.</p></div><button onClick={applyTranslation}>번역 적용</button></header><div>{(['en', 'ja', 'zh'] as const).map(target => <article key={target}><strong>{languages.find(item => item.id === target)?.label}</strong><span>{translation[target].name}</span><small>{translation[target].subtitle}</small></article>)}</div></section>}
        <div className="treatment-form">
          <label>카테고리<select value={selected.category} onChange={event => update(item => ({ ...item, category: event.target.value as TreatmentCategory }))}>{categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}</select></label>
          <label>시술명<input value={selected.name[locale]} onChange={event => updateLocalized('name', event.target.value)} maxLength={240}/></label>
          <label className="wide">한 줄 설명<input value={selected.subtitle[locale]} onChange={event => updateLocalized('subtitle', event.target.value)} maxLength={480}/></label>
          <label className="wide">상세 설명<textarea value={selected.description[locale]} onChange={event => updateLocalized('description', event.target.value)} rows={4}/></label>
          <label className="wide">기대 효과 <small>한 줄에 하나씩 입력</small><textarea value={selected.benefits.map(item => item[locale]).join('\n')} onChange={event => { const lines = event.target.value.split('\n'); update(item => ({ ...item, benefits: lines.map((line, index) => ({ ...(item.benefits[index] ?? { ko: '', en: '', ja: '', zh: '' }), [locale]: line })) })) }} rows={3}/></label>
          <label className="wide">추천 대상<textarea value={selected.candidate[locale]} onChange={event => updateLocalized('candidate', event.target.value)} rows={2}/></label>
          <label>시술 시간<input value={selected.duration[locale]} onChange={event => updateLocalized('duration', event.target.value)}/></label>
          <label>다운타임<input value={selected.downtime[locale]} onChange={event => updateLocalized('downtime', event.target.value)}/></label>
          <label>통증<input value={selected.pain[locale]} onChange={event => updateLocalized('pain', event.target.value)}/></label>
        </div>
        <TreatmentMediaSettings key={selected.id} treatment={selected} locale={locale} onChange={update} upload={upload} setStatus={setStatus}/>
        <section className="package-editor"><header><div><h3>가격 패키지</h3><p>{languages.find(item => item.id === locale)?.label} 패키지명을 편집합니다.</p></div><button onClick={() => { onChange(current => addPackage(current, selected.id)); setStatus('새 패키지가 추가되었습니다') }}>패키지 추가</button></header><div>{selected.prices.map((price, index) => <fieldset key={`${selected.id}-${index}`}><legend>패키지 {index + 1}</legend><label>패키지명<input aria-label={`${price.label.ko} 패키지명`} value={price.label[locale]} onChange={event => update(item => ({ ...item, prices: item.prices.map((current, itemIndex) => itemIndex === index ? { ...current, label: { ...current.label, [locale]: event.target.value } } : current) }))}/></label><label>가격<input aria-label={`${price.label.ko} 가격`} value={price.price} inputMode="text" onChange={event => update(item => ({ ...item, prices: item.prices.map((current, itemIndex) => itemIndex === index ? { ...current, price: event.target.value } : current) }))}/></label><div><button aria-label={`패키지 ${index + 1} 위로`} disabled={index === 0} onClick={() => onChange(current => movePackage(current, selected.id, index, -1))}>위로</button><button aria-label={`패키지 ${index + 1} 아래로`} disabled={index === selected.prices.length - 1} onClick={() => onChange(current => movePackage(current, selected.id, index, 1))}>아래로</button><button aria-label={`패키지 ${index + 1} 삭제`} disabled={selected.prices.length === 1} onClick={() => onChange(current => removePackage(current, selected.id, index))}>삭제</button></div></fieldset>)}</div></section>
      </div>
    </div>
  </section>
}
