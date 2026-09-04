import type { LocalizedText, Treatment, TreatmentCategory } from '../types.js'

const t = (ko: string, en: string, ja: string, zh: string): LocalizedText => ({ ko, en, ja, zh })
const durations: Record<string, LocalizedText> = {
  '40–60 min': t('40~60분','40–60 min','40〜60分','40–60分钟'), '60–90 min': t('60~90분','60–90 min','60〜90分','60–90分钟'),
  '35–50 min': t('35~50분','35–50 min','35〜50分','35–50分钟'), '20–30 min': t('20~30분','20–30 min','20〜30分','20–30分钟'),
  '50–70 min': t('50~70분','50–70 min','50〜70分','50–70分钟'), '30–45 min': t('30~45분','30–45 min','30〜45分','30–45分钟'),
  '45–60 min': t('45~60분','45–60 min','45〜60分','45–60分钟'),
}
const packageLabels: Record<string, LocalizedText> = {
  '300 shots':t('300샷','300 shots','300ショット','300发'), '600 shots':t('600샷','600 shots','600ショット','600发'),
  '900 shots':t('900샷','900 shots','900ショット','900发'), 'Full face':t('얼굴 전체','Full face','全顔','全脸'),
  '1 session':t('1회','1 session','1回','1次'), '10 sessions':t('10회','10 sessions','10回','10次'),
  'Face 1 area':t('얼굴 1부위','Face 1 area','顔 1部位','面部单部位'), '1 area':t('1부위','1 area','1部位','单部位'),
  '3 sessions':t('3회','3 sessions','3回','3次'),
}

const localizedOverrides: Partial<Record<string, Partial<Pick<Treatment, 'subtitle' | 'description' | 'downtime'>>>> = {
  'thermage-flx': {
    description: t(
      '고주파 열에너지로 콜라겐 리모델링을 유도해 탄탄한 인상을 만듭니다.',
      'Radiofrequency supports collagen remodeling for a firmer look.',
      '高周波の熱エネルギーでコラーゲンの再構築を促し、引き締まった印象へ導きます。',
      '射频热能促进胶原重塑，改善紧致度。',
    ),
  },
  'skin-botox': {
    downtime: t('엠보싱 1–2일', 'Tiny bumps 1–2 days', '小さな膨らみ 1〜2日', '皮丘 1–2天'),
    description: t(
      '피부 얕은 층에 미세하게 주입해 매끈하고 정돈된 인상을 만듭니다.',
      'Micro-injections into superficial skin create a smoother skin texture.',
      '皮膚の浅い層へ細かく注入し、なめらかで引き締まった肌へ導きます。',
      '浅层微量注射，让肤质更细腻平整。',
    ),
  },
  'inmode-fx': {
    subtitle: t(
      '불필요한 볼륨을 정돈하는 윤곽 케어',
      'Contour care for unwanted volume',
      '余分なボリュームを整える輪郭ケア',
      '减少多余脂肪的轮廓塑形',
    ),
    downtime: t('멍 가능 3–7일', 'Possible bruising 3–7 days', 'あざの可能性 3〜7日', '可能淤青 3–7天'),
  },
}

type Seed = {
  id: string; category: TreatmentCategory; order: number; name: string; sub: LocalizedText
  desc: LocalizedText; benefits: LocalizedText[]; candidate: LocalizedText; time: string
  downtime: LocalizedText; pain: LocalizedText; prices: [string, string][]; tags: string[]; image: string
}

const make = (s: Seed): Treatment => {
  const override = localizedOverrides[s.id]
  return {
    id: s.id, visible: true, category: s.category, order: s.order, name: t(s.name, s.name, s.name, s.name),
    subtitle: override?.subtitle ?? s.sub,
    description: override?.description ?? s.desc,
    benefits: s.benefits,
    candidate: s.candidate,
    duration: durations[s.time],
    downtime: override?.downtime ?? s.downtime,
    pain: s.pain,
    prices: s.prices.map(([label, price]) => ({ label: packageLabels[label], price })),
    tags: s.tags,
    image: `/assets/treatments/campaign/${s.id}.jpg`,
    gallery: [],
    videos: [],
    beforeAfter: [],
  }
}

const low = t('거의 없음', 'Minimal', 'ほぼなし', '几乎没有')
const mild = t('낮음', 'Mild', '軽度', '轻微')

export const treatments: Treatment[] = [
  make({ id:'ultherapy-prime', category:'lifting', order:1, name:'Ultherapy Prime', image:'ivory-sculpture', tags:['lifting','firmness','jawline','lasting'], time:'40–60 min', downtime:low, pain:t('중간 · 마취크림', 'Moderate · numbing cream', '中程度・麻酔クリーム', '中等·敷麻'), sub:t('보이지 않는 깊이까지 정교한 리프팅', 'Precision lifting at a deeper layer', '深層へ届ける精密リフティング', '深入肌底的精准提升'), desc:t('초음파 영상으로 피부층을 확인하며 필요한 깊이에 에너지를 전달합니다.', 'Ultrasound imaging guides energy to the precise tissue layer.', '超音波画像で層を確認しながら必要な深さへ照射します。', '借助超声影像，将能量精准作用于所需层次。'), benefits:[t('턱선 정돈', 'Defined jawline', 'フェイスライン', '紧致下颌线'),t('탄력 개선', 'Improved firmness', 'ハリ感', '改善弹性')], candidate:t('처짐과 흐릿한 턱선이 고민인 분', 'Sagging or a less-defined jawline', 'たるみや輪郭が気になる方', '在意松弛与下颌线的人群'), prices:[['300 shots','₩1,190,000'],['600 shots','₩1,990,000']] }),
  make({ id:'thermage-flx', category:'lifting', order:2, name:'Thermage FLX', image:'warm-linen', tags:['lifting','firmness','jawline','wrinkle','lasting'], time:'60–90 min', downtime:low, pain:t('중간 · 진동 쿨링', 'Moderate · vibration cooling', '中程度・振動冷却', '中等·振动冷却'), sub:t('피부 밀도를 채우는 고주파 리프팅', 'Radiofrequency for denser-looking skin', '肌密度を整える高周波', '提升肌肤密度的射频'), desc:t('고주파 열에너지로 콜라겐 리모델링을 유도해 탄탄한 인상을 만듭니다.', 'Radiofrequency supports collagen remodeling for a firmer look.', '高周波でコラーゲンの再構築を促します。', '射频热能促进胶原重塑，改善紧致度。'), benefits:[t('피부 밀도', 'Skin density', '肌密度', '肌肤密度'),t('잔주름', 'Fine lines', '小ジワ', '细纹')], candidate:t('얼굴 전체의 탄력과 잔주름을 함께 관리하고 싶은 분', 'Those seeking overall firmness and fine-line care', '全顔のハリと小ジワを整えたい方', '希望兼顾全脸紧致与细纹的人群'), prices:[['600 shots','₩2,090,000'],['900 shots','₩2,790,000']] }),
  make({ id:'sofwave', category:'lifting', order:3, name:'Sofwave', image:'soft-wave', tags:['lifting','firmness','low-downtime','natural'], time:'35–50 min', downtime:low, pain:mild, sub:t('일상에 가볍게 더하는 콜라겐 웨이브', 'A gentle collagen wave with little downtime', '日常に寄り添うコラーゲンケア', '轻松融入日常的胶原管理'), desc:t('진피 중간층에 에너지를 전달해 자연스러운 탄력 개선을 돕습니다.', 'Energy targets the mid-dermis to support natural firmness.', '真皮中層へ作用し自然なハリを促します。', '能量作用于真皮中层，帮助自然提升弹性。'), benefits:[t('자연스러운 탄력', 'Natural firmness', '自然なハリ', '自然紧致')], candidate:t('다운타임 부담 없이 은은한 변화를 원하는 분', 'Those wanting subtle results with minimal downtime', 'ダウンタイムを抑えたい方', '希望低恢复期自然改善的人群'), prices:[['Full face','₩1,290,000']] }),
  make({ id:'skin-botox', category:'skin', order:4, name:'Skin Botox', image:'glass-skin', tags:['texture','pores','wrinkle','low-downtime'], time:'20–30 min', downtime:t('엠보싱 1–2일', 'Pinpoints 1–2 days', '膨疹 1〜2日', '针点感1–2天'), pain:mild, sub:t('결, 모공, 잔주름을 한 번에', 'Refine texture, pores, and fine lines', 'キメ・毛穴・小ジワを一度に', '同步改善肤质、毛孔与细纹'), desc:t('피부 얕은 층에 미세하게 주입해 매끈하고 정돈된 인상을 만듭니다.', 'Micro-injections into superficial skin create a smoother finish.', '皮膚の浅い層へ細かく注入します。', '浅层微量注射，让肤质更细腻平整。'), benefits:[t('모공 축소', 'Pore refinement', '毛穴ケア', '细致毛孔'),t('피부결', 'Smooth texture', 'なめらかな肌', '平滑肤质')], candidate:t('화장이 들뜨고 모공이 도드라지는 분', 'Visible pores or uneven makeup texture', '毛穴や化粧ノリが気になる方', '在意毛孔与上妆不服帖的人群'), prices:[['Full face','₩390,000']] }),
  make({ id:'pico-toning', category:'skin', order:5, name:'Pico Toning', image:'pearl-light', tags:['pigment','tone','low-downtime'], time:'20–30 min', downtime:low, pain:mild, sub:t('잡티는 덜고 투명함은 더하는 톤 케어', 'Target spots and reveal clarity', '色ムラを整え透明感へ', '淡化色沉，提升通透感'), desc:t('짧은 펄스 레이저로 색소를 섬세하게 나누어 맑은 톤을 돕습니다.', 'Short laser pulses fragment pigment for a clearer tone.', '短いパルスで色素へ繊細にアプローチします。', '短脉冲激光细致作用于色素，改善肤色。'), benefits:[t('색소 완화', 'Pigment care', '色素ケア', '改善色沉'),t('톤 개선', 'Brighter tone', 'トーンアップ', '提亮肤色')], candidate:t('잡티와 칙칙한 피부톤이 고민인 분', 'Spots or uneven, dull tone', 'シミやくすみが気になる方', '在意斑点与暗沉的人群'), prices:[['1 session','₩190,000'],['10 sessions','₩1,490,000']] }),
  make({ id:'potenza', category:'skin', order:6, name:'Potenza', image:'sand-texture', tags:['pores','scar','acne','texture'], time:'50–70 min', downtime:t('붉음 2–3일', 'Redness 2–3 days', '赤み 2〜3日', '泛红2–3天'), pain:t('중간 · 마취크림', 'Moderate · numbing cream', '中程度・麻酔クリーム', '中等·敷麻'), sub:t('피부 고민에 맞춰 설계하는 RF 니들', 'Custom RF microneedling', '悩みに合わせるRFニードル', '针对肌肤问题定制的微针射频'), desc:t('미세침과 고주파를 조합해 모공, 흉터, 피지 고민을 집중 관리합니다.', 'Microneedles and RF target pores, scars, and sebum concerns.', '微細針と高周波で毛穴や跡へアプローチします。', '结合微针与射频，集中改善毛孔、痘疤与油脂。'), benefits:[t('모공·흉터', 'Pores & scars', '毛穴・跡', '毛孔与痘疤')], candidate:t('모공과 여드름 흔적을 집중 관리하고 싶은 분', 'Those focused on pores and acne marks', '毛穴やニキビ跡を整えたい方', '希望集中改善毛孔与痘印的人群'), prices:[['Full face','₩590,000']] }),
  make({ id:'inmode-fx', category:'contour', order:7, name:'InMode FX', image:'contour-shadow', tags:['contour','jawline','natural'], time:'30–45 min', downtime:t('멍 가능 3–7일', 'Possible bruising 3–7 days', '内出血 3〜7日', '可能淤青3–7天'), pain:mild, sub:t('불필요한 볼륨을 정돈하는 윤곽 케어', 'Contour care for unwanted volume', '余分なボリュームを整える', '改善多余容量的轮廓管理'), desc:t('흡입과 고주파를 이용해 이중턱과 무너진 윤곽을 정돈합니다.', 'Suction and RF refine the jawline and submental area.', '吸引と高周波で輪郭を整えます。', '通过负压与射频改善双下巴与轮廓。'), benefits:[t('이중턱', 'Submental contour', '二重あご', '双下巴'),t('윤곽 정돈', 'Refined contour', '輪郭ケア', '轮廓塑形')], candidate:t('턱밑 볼륨과 흐릿한 윤곽이 고민인 분', 'Fullness below the chin or soft contours', 'あご下や輪郭が気になる方', '在意下巴赘肉与轮廓模糊的人群'), prices:[['Face 1 area','₩290,000']] }),
  make({ id:'body-tight', category:'body', order:8, name:'Body Tight', image:'body-line', tags:['body','contour','firmness'], time:'45–60 min', downtime:low, pain:mild, sub:t('부위별로 완성하는 탄탄한 바디 라인', 'Targeted care for a refined body line', '部位別に整えるボディライン', '分部位塑造紧致身体线条'), desc:t('고주파와 흡입을 조합해 원하는 부위의 탄력과 라인을 관리합니다.', 'RF and suction target firmness and contour by area.', '高周波と吸引で部位別に整えます。', '结合射频与负压，分部位改善紧致与线条。'), benefits:[t('바디 탄력', 'Body firmness', 'ボディのハリ', '身体紧致'),t('라인 정돈', 'Contour', 'ラインケア', '线条塑形')], candidate:t('복부, 팔, 허벅지 라인을 관리하고 싶은 분', 'Those targeting abdomen, arms, or thighs', '腹部・腕・脚を整えたい方', '希望改善腹部、手臂或大腿线条的人群'), prices:[['1 area','₩390,000'],['3 sessions','₩990,000']] }),
]
