import type { LocalizedText, SurveyStep, TreatmentCategory } from '../types.js'

const text = (ko: string, en: string, ja: string, zh: string): LocalizedText => ({ ko, en, ja, zh })

export const locales = [
  { id: 'ko', nativeName: '한국어', label: 'Korean' },
  { id: 'en', nativeName: 'English', label: 'English' },
  { id: 'ja', nativeName: '日本語', label: 'Japanese' },
  { id: 'zh', nativeName: '简体中文', label: 'Chinese' },
] as const

export const uiCopy = {
  demoNotice: text('클라이언트의 이해를 돕기 위한 데모 페이지입니다. 표시된 내용은 가상의 데이터입니다.', 'This is a demonstration page for client review. All displayed content is fictional.', 'クライアント確認用のデモページです。表示内容はすべて架空のデータです。', '本页面仅用于客户演示，所显示内容均为虚构数据。'),
  welcomeEyebrow: text('PRIVATE CONSULTATION', 'PRIVATE CONSULTATION', 'PRIVATE CONSULTATION', 'PRIVATE CONSULTATION'),
  welcomeTitle: text('당신의 아름다움을\n더 섬세하게 바라봅니다', 'A closer look at\nyour natural beauty', 'あなたらしい美しさを\nより繊細に見つめます', '细致看见\n属于您的自然之美'),
  welcomeBody: text('몇 가지 질문을 통해 지금 가장 잘 맞는 시술을 안내해 드립니다.', 'A few thoughtful questions will guide you to treatments suited to you.', 'いくつかの質問から、今のあなたに合う施術をご案内します。', '通过几个简单问题，为您推荐更适合当下状态的项目。'),
  start: text('시작하기', 'Begin consultation', '相談を始める', '开始咨询'),
  languageTitle: text('편한 언어를 선택해 주세요', 'Choose your preferred language', 'ご希望の言語をお選びください', '请选择您习惯的语言'),
  languageBody: text('선택한 언어로 모든 상담과 메뉴가 제공됩니다.', 'Your consultation and menu will be shown in this language.', '選択した言語ですべてのご案内を表示します。', '咨询与项目菜单将使用您选择的语言。'),
  back: text('이전', 'Back', '戻る', '返回'),
  next: text('다음', 'Continue', '次へ', '下一步'),
  showResults: text('추천 결과 보기', 'View my recommendations', 'おすすめを見る', '查看推荐结果'),
  selectionHint: text('하나 이상 선택해 주세요', 'Select at least one option', '1つ以上お選びください', '请至少选择一项'),
  selectionCount: text('{count}개 선택', '{count} selected', '{count}件選択', '已选择{count}项'),
  consultationProgress: text('상담 진행률', 'Consultation progress', '相談の進行状況', '咨询进度'),
  resultsEyebrow: text('CURATED FOR YOU', 'CURATED FOR YOU', 'CURATED FOR YOU', 'CURATED FOR YOU'),
  resultsTitle: text('당신을 위한 추천', 'Selected for you', 'あなたへのおすすめ', '为您甄选'),
  resultsBody: text('선택하신 관심사를 바탕으로 우선순위를 정했습니다. 상담 시 의료진과 함께 최종 계획을 확인해 주세요.', 'Prioritized from your selections. Confirm your final plan with the medical team.', '選択内容をもとに優先順位を整えました。最終プランは医療スタッフとご確認ください。', '已根据您的选择排序，请与医疗团队确认最终方案。'),
  viewDetail: text('상세 보기', 'View details', '詳しく見る', '查看详情'),
  viewCatalog: text('전체 메뉴 보기', 'Explore all treatments', '全メニューを見る', '查看全部项目'),
  catalogEyebrow: text('TREATMENT COLLECTION', 'TREATMENT COLLECTION', 'TREATMENT COLLECTION', 'TREATMENT COLLECTION'),
  catalogTitle: text('시술 메뉴', 'Treatment menu', '施術メニュー', '项目菜单'),
  catalogBody: text('카테고리별 시술과 패키지를 비교해 보세요.', 'Compare treatments and packages by category.', 'カテゴリー別に施術とプランをご覧ください。', '按分类比较项目与套餐。'),
  recommended: text('나를 위한 추천', 'Recommended for me', 'あなたへのおすすめ', '为您推荐'),
  newGuest: text('처음부터', 'Start over', '最初から', '重新开始'),
  close: text('닫기', 'Close', '閉じる', '关闭'),
  duration: text('시술 시간', 'Duration', '施術時間', '项目时长'),
  downtime: text('다운타임', 'Downtime', 'ダウンタイム', '恢复期'),
  pain: text('통증', 'Pain level', '痛み', '疼痛感'),
  bestFor: text('이런 분께 추천해요', 'Best suited for', 'こんな方におすすめ', '适合人群'),
  keyBenefits: text('주요 효과', 'Key benefits', '主な効果', '主要功效'),
  packages: text('가격 · 패키지', 'Prices · Packages', '価格・プラン', '价格与套餐'),
  consultationNote: text('표시 가격은 VAT 포함이며 개인 상태와 상담 결과에 따라 달라질 수 있습니다.', 'Prices include VAT and may vary following consultation.', '表示価格は税込みです。診察内容により変わる場合があります。', '所示价格含税，可能根据面诊结果有所调整。'),
  selectTreatment: text('이 시술 선택', 'Choose this treatment', 'この施術を選択', '选择此项目'),
  selectingTreatment: text('선택 저장 중…', 'Saving selection…', '選択を保存中…', '正在保存选择…'),
  selectedTreatment: text('선택이 저장되었습니다', 'selection has been saved', 'の選択を保存しました', '已保存选择'),
  replaceSelection: text('기존 선택을 이 시술로 변경할까요?', 'Replace your previous selection with this treatment?', '以前の選択をこの施術に変更しますか？', '要将之前的选择更改为此项目吗？'),
  selectionFailed: text('선택을 저장하지 못했습니다.', 'Could not save your selection.', '選択を保存できませんでした。', '未能保存选择。'),
  retry: text('다시 시도', 'Try again', 'もう一度試す', '重试'),
  handoffEyebrow: text('CONSULTATION READY', 'CONSULTATION READY', 'CONSULTATION READY', 'CONSULTATION READY'),
  consultationNumber: text('상담번호', 'Consultation number', '相談番号', '咨询编号'),
  passToStaff: text('상담 직원에게 iPad를 전달해 주세요', 'Please pass the iPad to a staff member', 'iPadを相談スタッフへお渡しください', '请将 iPad 交给咨询人员'),
  selectedTreatmentLabel: text('선택 시술', 'Selected treatment', '選択した施術', '已选项目'),
  nextGuest: text('다음 고객', 'Next guest', '次のお客様', '下一位顾客'),
} as const

export const categoryLabels: Record<TreatmentCategory | 'all', LocalizedText> = {
  all: text('전체', 'All', 'すべて', '全部'),
  lifting: text('리프팅', 'Lifting', 'リフティング', '提升'),
  skin: text('스킨', 'Skin', 'スキン', '皮肤'),
  contour: text('윤곽', 'Contour', '輪郭', '轮廓'),
  body: text('바디', 'Body', 'ボディ', '身体'),
}

export const surveySteps: SurveyStep[] = [
  {
    id: 'concern',
    eyebrow: text('STEP 01 · AREA OF INTEREST', 'STEP 01 · AREA OF INTEREST', 'STEP 01 · AREA OF INTEREST', 'STEP 01 · AREA OF INTEREST'),
    title: text('오늘 가장 개선하고 싶은 부분은 무엇인가요?', 'What would you most like to improve today?', '今日、最も改善したいことは何ですか？', '今天您最希望改善哪方面？'),
    description: text('여러 항목을 선택할 수 있습니다.', 'You can choose more than one.', '複数お選びいただけます。', '可多选。'),
    choices: [
      { id: 'lifting', label: text('리프팅', 'Lifting', 'リフティング', '提升'), caption: text('처짐과 탄력', 'Firmness & sagging', 'たるみ・弾力', '松弛与弹性'), tags: ['lifting', 'firmness'], tone: 'bronze' },
      { id: 'texture', label: text('피부결', 'Texture', '肌のキメ', '肤质'), caption: text('매끈한 피부 표현', 'Smoother finish', 'なめらかな質感', '细腻光滑'), tags: ['texture', 'skin'], tone: 'stone' },
      { id: 'pores', label: text('모공', 'Pores', '毛穴', '毛孔'), caption: text('늘어진 모공', 'Visible pores', '目立つ毛穴', '粗大毛孔'), tags: ['pores', 'texture'], tone: 'sage' },
      { id: 'pigment', label: text('색소', 'Pigmentation', 'シミ・くすみ', '色斑・暗沉'), caption: text('잡티와 칙칙함', 'Spots & dullness', 'シミ・くすみ', '色斑与暗沉'), tags: ['pigment', 'tone'], tone: 'rose' },
      { id: 'wrinkle', label: text('주름', 'Wrinkles', 'シワ', '皱纹'), caption: text('표정 주름과 잔주름', 'Lines & creases', '表情ジワ・小ジワ', '表情纹与细纹'), tags: ['wrinkle', 'firmness'], tone: 'stone' },
      { id: 'contour', label: text('얼굴 윤곽', 'Facial contour', 'フェイスライン', '面部轮廓'), caption: text('턱선과 볼륨', 'Jawline & volume', '輪郭・ボリューム', '下颌线与饱满度'), tags: ['contour', 'jawline'], tone: 'bronze' },
      { id: 'acne', label: text('여드름', 'Acne', 'ニキビ', '痘痘'), caption: text('트러블과 피지', 'Breakouts & sebum', '肌荒れ・皮脂', '痘痘与油脂'), tags: ['acne', 'pores'], tone: 'sage' },
      { id: 'scar', label: text('흉터', 'Scarring', 'ニキビ跡', '痘疤'), caption: text('패인 자국과 붉은 흔적', 'Texture & redness', '凹凸・赤み', '凹陷与泛红'), tags: ['scar', 'texture'], tone: 'rose' },
      { id: 'body', label: text('바디', 'Body', 'ボディ', '身体'), caption: text('라인과 탄력', 'Shape & firmness', 'ライン・引き締め', '线条与紧致'), tags: ['body', 'contour'], tone: 'stone' },
    ],
  },
  {
    id: 'goal',
    eyebrow: text('STEP 02 · DESIRED RESULT', 'STEP 02 · DESIRED RESULT', 'STEP 02 · DESIRED RESULT', 'STEP 02 · DESIRED RESULT'),
    title: text('어떤 변화를 기대하시나요?', 'What result are you hoping for?', 'どのような変化をご希望ですか？', '您期待怎样的改变？'),
    description: text('지금 가장 중요한 변화를 골라 주세요.', 'Choose the outcomes that matter most now.', '今、特に大切な変化をお選びください。', '请选择目前最看重的效果。'),
    choices: [
      { id: 'natural', label: text('자연스러운 변화', 'Natural change', '自然な変化', '自然改善'), caption: text('티 나지 않게', 'Subtle, never overdone', 'さりげなく', '细微不夸张'), tags: ['natural'], tone: 'stone' },
      { id: 'firm', label: text('탄력 개선', 'More firmness', 'ハリ感アップ', '提升弹性'), caption: text('탄탄하고 밀도 있게', 'Dense & supported', '引き締まった印象', '紧实有支撑'), tags: ['firmness', 'lifting'], tone: 'bronze' },
      { id: 'clear', label: text('맑은 피부톤', 'Clearer tone', '明るい肌色', '透亮肤色'), caption: text('깨끗하고 균일하게', 'Even & luminous', '均一で明るく', '均匀透亮'), tags: ['pigment', 'tone'], tone: 'rose' },
      { id: 'smooth', label: text('매끈한 피부결', 'Smoother skin', 'なめらかな肌', '细腻肤质'), caption: text('결·모공을 함께', 'Texture & pores', 'キメ・毛穴', '肤质与毛孔'), tags: ['texture', 'pores'], tone: 'sage' },
      { id: 'defined', label: text('선명한 턱선', 'Defined jawline', 'すっきりした輪郭', '清晰下颌线'), caption: text('가볍고 또렷하게', 'Lighter & refined', '軽やかですっきり', '轻盈利落'), tags: ['jawline', 'contour'], tone: 'bronze' },
      { id: 'quick', label: text('빠른 일상 복귀', 'Minimal downtime', '短いダウンタイム', '快速恢复'), caption: text('바쁜 일정에 맞게', 'Fits a busy schedule', '忙しい予定にも', '适合忙碌日程'), tags: ['low-downtime'], tone: 'stone' },
      { id: 'lasting', label: text('오래가는 효과', 'Longer-lasting result', '持続する効果', '持久效果'), caption: text('한 번의 밀도 있는 관리', 'A focused treatment', '一度でしっかり', '一次集中管理'), tags: ['lasting'], tone: 'rose' },
      { id: 'body-line', label: text('정돈된 바디 라인', 'Refined body line', '整ったボディライン', '塑造身体线条'), caption: text('부위별 맞춤 관리', 'Targeted shaping', '部位別ケア', '分部位定制'), tags: ['body', 'contour'], tone: 'sage' },
    ],
  },
]
