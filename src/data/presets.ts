import type {
  EventTemplateKey,
  HelpContent,
  HelpKey,
  LifeEvent,
  PersonaKey,
  TopPresetKey,
  UsPresetKey,
} from '../types/simulator';

export interface TopPreset {
  label: string;
  w: [number, number, number, number, number];
  locks: [boolean, boolean, boolean, boolean, boolean];
}

export interface UsPreset {
  label: string;
  w: [number, number, number, number];
}

export interface PersonaDef {
  label: string;
  currentAge: number;
  years: number;
  initWealth: number;
  monthlySave: number;
  saveGrowth: number;
  targetReal: number;
  topPreset: TopPresetKey;
  usPreset: UsPresetKey;
  events: LifeEvent[];
}

/* KOSPI = 0% (locked), TLT = 5% (locked), US = 75/50/25, SGOV = 10/20/30, Cash = remainder */
export const TOP_PRESETS: Record<TopPresetKey, TopPreset> = {
  agg: { label: '공격형', w: [75, 0, 5, 10, 10], locks: [false, true, true, false, false] },
  bal: { label: '균형형', w: [50, 0, 5, 20, 25], locks: [false, true, true, false, false] },
  safe: { label: '안정형', w: [25, 0, 5, 30, 40], locks: [false, true, true, false, false] },
};

export const US_PRESETS: Record<UsPresetKey, UsPreset> = {
  equal: { label: '균등배분', w: [25, 25, 25, 25] },
  core: { label: '시장균형', w: [50, 25, 10, 15] },
  growth: { label: '기술·성장', w: [25, 45, 25, 5] },
  div: { label: '배당위주', w: [30, 10, 0, 60] },
  half: { label: '지수+배당 5:5', w: [50, 0, 0, 50] },
  sp100: { label: 'S&P 100%', w: [100, 0, 0, 0] },
};

export const EVENT_TEMPLATES: Record<EventTemplateKey, LifeEvent> = {
  wedding: { on: true, icon: '💍', name: '결혼 비용', kind: 'outflow', mode: 'once', year: 2, endYear: 2, amount: 3000, infl: true },
  house: { on: true, icon: '🏠', name: '내집마련 자금', kind: 'outflow', mode: 'once', year: 3, endYear: 3, amount: 30000, infl: true },
  child: { on: true, icon: '👶', name: '자녀 양육비', kind: 'outflow', mode: 'monthly', year: 5, endYear: 11, amount: 75, infl: true },
  edu: { on: true, icon: '🎓', name: '자녀 교육비', kind: 'outflow', mode: 'annual', year: 14, endYear: 17, amount: 1200, infl: true },
  inflow: { on: true, icon: '💰', name: '목돈 유입', kind: 'inflow', mode: 'once', year: 10, endYear: 10, amount: 5000, infl: false },
};

export const PERSONAS: Record<PersonaKey, PersonaDef> = {
  starter: {
    label: '사회초년생 · 내집마련',
    currentAge: 28,
    years: 20,
    initWealth: 3000,
    monthlySave: 220,
    saveGrowth: 0.03,
    targetReal: 100000,
    topPreset: 'bal',
    usPreset: 'core',
    events: [
      { ...EVENT_TEMPLATES.wedding, on: true },
      { ...EVENT_TEMPLATES.house, on: true },
      { ...EVENT_TEMPLATES.child, on: false },
    ],
  },
  fire: {
    label: 'FIRE 조기은퇴 도전',
    currentAge: 32,
    years: 15,
    initWealth: 8000,
    monthlySave: 360,
    saveGrowth: 0.04,
    targetReal: 120000,
    topPreset: 'agg',
    usPreset: 'growth',
    events: [],
  },
  family: {
    label: '양육 · 30년 균형 노후',
    currentAge: 36,
    years: 30,
    initWealth: 5000,
    monthlySave: 200,
    saveGrowth: 0.03,
    targetReal: 120000,
    topPreset: 'bal',
    usPreset: 'core',
    events: [
      { ...EVENT_TEMPLATES.house, year: 5, endYear: 5, amount: 15000, on: true },
      { ...EVENT_TEMPLATES.child, year: 3, endYear: 9, amount: 75, on: true },
      { ...EVENT_TEMPLATES.edu, year: 16, endYear: 19, amount: 1200, on: true },
    ],
  },
  retire: {
    label: '목돈 안정·배당 운용',
    currentAge: 52,
    years: 20,
    initWealth: 35000,
    monthlySave: 100,
    saveGrowth: 0.02,
    targetReal: 100000,
    topPreset: 'safe',
    usPreset: 'div',
    events: [],
  },
};

export const ADV_HELP: Record<HelpKey, HelpContent> = {
  engine: {
    title: '수익률 생성 엔진 (모드 A / B / C)',
    meaning:
      '• 모드 A (정규분포): 입력한 기대수익·변동성·단일 상관계수(ρ) 기반 종 모양 난수\n• 모드 B (역사적 부트스트랩): 2005–2024년 실제 월간 수익률을 블록 단위로 복원추출\n• 모드 C (실증상관·꼬리위험 Student-t, 권장): 8×8 실제 자산 상관행렬(Cholesky) + 두꺼운 꼬리 분포(자유도 5) + 로그정규 복리로 위기 시 동반 급락과 보수적 기대수익을 동시에 반영',
    avg: '장기 전략 비교와 현실적 하방 위험(꼬리위험) 검증에는 모드 C(Student-t)를, 과거 위기 패턴 그대로 검증하려면 모드 B(부트스트랩)를 권장합니다.',
  },
  inflation: {
    title: '기대 물가상승률',
    meaning:
      '돈의 구매력이 매년 떨어지는 비율입니다. "실질(현재가치)" 금액 환산과 물가연동 지출 이벤트 계산에 쓰입니다.',
    avg: '한국은행 장기 물가안정목표 2.0% · 최근 20년 평균 ~2.2~2.5% (기본값 2.5%).',
  },
  rho: {
    title: '주식 간 상관계수 (ρ)',
    meaning:
      '한 주식이 오르거나 떨어질 때 다른 주식(S&P500·나스닥·SOXX·SCHD·코스피)이 얼마나 같은 방향으로 움직이는지 나타냅니다. 0이면 완전히 따로 놀고, 1에 가까울수록 동시에 움직입니다.',
    avg: '평상시 미국 대형주·기술주·배당주 간 상관계수는 평균 0.50~0.75 수준이며, 급락장에서는 0.85+로 높아집니다 (기본값 0.55).',
  },
  rebal: {
    title: '리밸런싱 방식 (3가지)',
    meaning:
      '• 적립식 매수: 매달 들어오는 저축액으로 목표 비중보다 부족한 자산만 우선 매수합니다.\n• 매년 12월 전체: 연말마다 매수·매도로 목표 비중을 칼같이 재조정합니다.\n• 리밸런싱 없음: 매달 적립금을 설정한 목표 비율 그대로 나눠 넣고 방치합니다 (고수익 자산 비중이 자연스럽게 커짐).',
    avg: '적립기에는 "적립식 매수"가 세금·수수료 없이 무난하며, 고성장 자산의 쏠림(Drift) 효과를 보고 싶을 땐 "리밸런싱 없음"과 비교해 보세요.',
  },
  block: {
    title: '부트스트랩 블록 길이',
    meaning:
      '역사 데이터에서 수익률을 뽑을 때 1개월씩 따로 뽑을지, N개월씩 연속으로 묶어 뽑을지 정합니다.',
    avg: '1개월은 독립적 변동성 반영, 3~12개월 블록은 실제 하락장·상승장이 몇 달씩 이어지는 추세(변동성 군집)와 MDD를 더 현실적으로 반영합니다.',
  },
  taxRate: {
    title: '세제 보너스 공제율',
    meaning:
      '메인 시뮬레이션은 세제혜택을 뺀 보수적 값으로 계산하되, 연금저축·IRP(연 900만 원 한도) 활용 시 추가로 기대되는 절세 보너스를 별도 카드로 보여줍니다.',
    avg: '총급여 5,500만 원 이하 16.5%, 초과 13.2%. 순수 투자 성과만 보려면 "미포함"을 선택하세요.',
  },
  divReinvest: {
    title: '배당금 처리 (재투자 vs 미재투자)',
    meaning:
      '• 배당 재투자: 매월 발생한 배당금을 포트폴리오에 다시 넣어 복리로 굴립니다(리밸런싱 모드일 땐 부족한 자산을 사는데 우선 사용).\n• 배당 미재투자: 배당금이 계좌 밖으로 인출·소비된다고 가정하고 순자산 복리에서 제외합니다.',
    avg: '자산 축적기에는 "배당 재투자"가 표준이며, 현금흐름 생활비 활용 시나리오는 "미재투자"로 비교해 보세요.',
  },
  divTax: {
    title: '배당 원천징수 (15.4%)',
    meaning:
      '• 미징수(세전): 연금저축·IRP·ISA 등 절세계좌에서 과세이연/비과세로 세전 배당이 전액 유지되는 경우입니다.\n• 15.4% 원천징수: 일반 위탁계좌처럼 배당 지급 시 배당소득세 15.4%를 떼고 계산합니다.',
    avg: '한국 일반계좌 배당 원천징수 세율은 지방소득세 포함 15.4%입니다.',
  },
  seed: {
    title: '난수 시드 (Seed)',
    meaning:
      '몬테카를로 난수 생성의 출발 번호입니다. 같은 시드와 같은 설정이면 언제 실행해도 100% 동일한 결과를 재현합니다.',
    avg: '다른 무작위 표본을 보고 싶을 때만 숫자를 바꿔보세요.',
  },
};
