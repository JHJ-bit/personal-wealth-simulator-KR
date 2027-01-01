# AGENTS.md — Personal Wealth Simulator KR

이 문서는 이 리포지토리에서 작업하는 모든 AI 에이전트(원격 Orchestrator 포함)와 개발자를 위한 핵심 가이드입니다. 변경 작업을 시작하기 전에 `SPEC.md`와 이 문서의 불변식(Invariants)을 먼저 확인하세요.

## 1. 프로젝트 개요

- **이름**: Personal Wealth Simulation — 한국 개인 자산 시뮬레이터 (`personal-wealth-simulator-KR`)
- **목적**: 한국 개인 투자자를 위한 몬테카를로(정규분포) 및 역사적 블록 부트스트랩 기반 포트폴리오·생애 현금흐름·배당·물가·위기 스트레스 테스트 시뮬레이터
- **기준 단위**: 내부 계산 및 상태 저장 금액은 모두 **만원** 단위 (`HOUSEHOLD_BENCHMARK_MAN = 49799`, 2026 가계금융복지조사 평균 순자산 4억 9,799만 원)
- **배포 모델**: 정적 웹 + PWA (`base: './'`, GitHub Pages 호환), 데이터는 기기 `localStorage` · URL 해시(`#s=`) · JSON 파일로 관리

## 2. 기술 스택 및 디렉토리 구조

- **Frontend**: Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 (`@tailwindcss/vite`)
- **Visualization & Data**: Chart.js (`chart.js/auto`), PapaParse, `lucide-react`
- **PWA**: `vite-plugin-pwa` (Workbox 오프라인 캐시 + `manifest.webmanifest`)
- **Testing**: Vitest

```text
personal-wealth-simulator-KR/
├── AGENTS.md                   # 에이전트 작업 규칙 및 불변식 (본 문서)
├── SPEC.md                     # 제품·엔진·모바일·로드맵 상세 명세서
├── README.md                   # 프로젝트 소개 및 실행 가이드
├── index.html                  # Vite 엔트리 HTML
├── vite.config.ts              # Vite + Tailwind v4 + PWA 설정 (base: './')
├── tsconfig.json               # TypeScript strict 설정
├── public/icons/               # PWA 아이콘 (icon.svg, 192px, 512px)
└── src/
    ├── main.tsx                # 앱 진입점 및 Shell 선택자
    ├── App.tsx                 # SimulatorProvider + Desktop/Mobile 자동·수동 전환
    ├── index.css               # Tailwind v4 (@custom-variant dark), 공통 스타일
    ├── types/
    │   └── simulator.ts        # 전체 도메인 타입 정의
    ├── data/
    │   ├── assets.ts           # ASSET_DEFS(8종), TOP_GROUPS(5), US_ETFS(4)
    │   ├── presets.ts          # TOP_PRESETS, US_PRESETS, EVENT_TEMPLATES, PERSONAS, ADV_HELP
    │   ├── strategies.ts       # STRATEGY_PRESETS (16종 큐레이션 전략)
    │   ├── historicalAnchors.ts# 2005–2024 연간 수익률 앵커 및 주요 위기 충격
    │   └── historicalDb.ts     # buildHistoricalDB, calcSeriesStats, 포트폴리오 시계열
    ├── engine/                 # 순수 계산 모듈 (DOM / window / React 의존 금지)
    │   ├── prng.ts             # mulberry32, hashSeed, strHash, makeNormal
    │   ├── correlation.ts      # 실증 8×8 상관행렬, Shrinkage, Cholesky, 공분산 σ
    │   ├── rebalance.ts        # allocateBuy, withdrawPortfolio, rebalanceLocked
    │   ├── metrics.ts          # 단일 자산 / 미국 조합 / 포트폴리오 요약 지표
    │   ├── model.ts            # prepareSimModel (모드 A/B/C 모델 생성)
    │   ├── monteCarlo.ts       # simulateSinglePath, Sync/Async 실행, summarizeBuffers
    │   ├── goalSolver.ts       # 목표 순자산 역산 이분탐색 솔버, 완화 레버, 감내 위험
    │   ├── strategyEvaluator.ts# 16전략 + 현재 포트폴리오 정적/비동기 MC 평가
    │   ├── whatIf.ts           # 저축 ±10% 민감도, 배당 2×2 조합
    │   └── __tests__/          # Vitest 단위·회귀 테스트 (레거시 골든 패리티 포함)
    ├── utils/
    │   ├── format.ts           # fmtComma, parseDigits, fmtMan, fmtAxisMan, fmtPct, heatCellBg
    │   ├── csv.ts              # 연간/월간 CSV 생성, PapaParse 커스텀 CSV 파싱
    │   └── persistence.ts      # PWS_STATE_V1, #s= 해시 인코딩/디코딩, sanitizeState
    ├── state/
    │   ├── defaults.ts         # makeDefaultState (currentAge 기본 35세 포함)
    │   ├── SimulatorContext.tsx# 공용 상태, Undo/Δ 변화량, 비교함(최대 3개), 2단계 자동 정밀 보정(1k→5k)·10k 검증
    │   └── __tests__/          # 상태 호환성·CSV 파싱 테스트
    ├── components/
    │   ├── common/             # CommaNumberInput, DecimalNumberInput, QuickStepChips, CurrentAgeBar, UndoDeltaBar, Toast
    │   ├── charts/             # ChartCanvas, FanChart, StackAssetChart, DividendChart, DistributionChart, RawGrowthChart, StrategyFrontierChart, StrategyCompareChart
    │   ├── controls/           # GoalSavingsForm, PortfolioEditor, InlineQuickTuner, AdvancedSettingsPanel, LifeEventsEditor
    │   └── results/            # KpiCards, StressTestBar, EventTimeline, YearlyQuantileTable, WhatIfPanels, ExpectedReturnGuide, StrategyDetailContent, StrategyCompareContent, GoalStrategyFinder, RawDataSheet
    └── shells/
        ├── desktop/            # DesktopShell (① 목표·기대수익 진단 / ② 전략 실험실 Sticky 워크벤치 / ③ 역사 데이터 + FloatingPopover)
        └── mobile/             # MobileShell (5탭 BottomNav: 목표·진단 / 시뮬 결과 + 인라인 퀵튜너 / 포트폴리오 / 이벤트·설정 / 데이터 + MiniKpiStrip + BottomSheet)
```

## 3. 개발 및 검증 명령어

```bash
npm install          # 의존성 설치
npm run dev          # 로컬 개발 서버 실행
npm run typecheck    # TypeScript 타입 검사 (tsc --noEmit)
npm test             # Vitest 단위·회귀 테스트 실행
npm run build        # 프로덕션 빌드 + PWA 자산 생성 (dist/)
npm run preview      # 빌드 결과물 프리뷰 서버
```

## 4. 핵심 불변식 (절대 깨면 안 되는 규칙)

1. **금융·수치 재현성 (Deterministic Parity)**
   - `mulberry32`, `hashSeed`, `strHash`, `makeNormal` 및 모드 A(`parametric`)·모드 B(`bootstrap`)의 난수 호출 순서와 수식을 임의로 변경하지 마세요.
   - 모드 C(`fat_tail`) 추가·수정 및 공유 경로(CRN) 평가기(`strategyEvaluator.ts`) 변경 시에도 모드 A/B 기존 골든 패리티 테스트(`simulation.test.ts`)는 수정 없이 100% 통과해야 합니다.
   - 동일 `seed`·동일 설정에서는 항상 동일한 결과가 나와야 합니다.
   - 엔진 수식을 의도적으로 수정할 경우 반드시 `SPEC.md`를 먼저 갱신하고 테스트 기준값을 함께 업데이트하세요.
2. **저장 상태 및 공유 URL 하위 호환성**
   - `localStorage` 키 `PWS_STATE_V1` 및 URL 해시 `#s=<base64-json>` 포맷의 하위 호환성을 유지하세요.
   - 새 상태 필드는 반드시 선택적(optional)이거나 기본값을 제공하고, `sanitizeState()`에서 누락·구버전 데이터를 안전하게 보정하세요.
   - 셸 선택 키는 `PWS_SHELL_MODE`(`auto` | `desktop` | `mobile`), 테마 키는 `PWS_THEME`(`light` | `dark`)입니다.
3. **비중 합계 100% 및 잠금 불변식**
   - `topWeights`(5개)와 `usWeights`(4개)는 항상 정수 1% 단위이며 합계가 **정확히 100%**여야 합니다.
   - 잠긴 자산(`locks[i] === true`)은 리밸런싱 시 절대 변경되면 안 됩니다.
   - 슬라이더 드래그 중에는 반드시 드래그 시작 스냅샷(`useRef`)을 기준으로 `rebalanceLocked`를 호출해 반올림 누적을 방지하세요.
4. **엔진과 UI의 완전 분리**
   - `src/engine/` 및 `src/data/` 내부에서는 `document`, `window`, `localStorage`, React 훅을 절대 참조하지 마세요.
   - 이 계층은 Node/Vitest 환경 및 향후 Web Worker 이전 시 수정 없이 동작해야 합니다.
5. **Desktop / Mobile Shell 기능 동등성**
   - 새로운 입력 항목, 지표, 차트, 액션을 추가할 때는 반드시 `DesktopShell`과 `MobileShell` 모두에서 접근 가능하도록 구현하세요.
   - 로직과 UI 블록은 `SimulatorContext`와 `src/components/`에 작성하고 셸 컴포넌트는 레이아웃·내비게이션·오버레이 방식(Popover vs BottomSheet)만 담당합니다.

## 5. UI / UX 및 디자인 규칙

- **숫자 가독성**: 모든 금액·비율·확률·테이블 수치는 `.tabular`(`font-variant-numeric: tabular-nums`)를 적용하고, 한국어 금액 표기는 `fmtMan`(`억 / 만 원`)을 사용하세요.
- **색상 팔레트**: 다크 모드에서 보라색/바이올렛 강조색을 지양하고, **코발트 블루(`blue-600/700`) / 스카이(`sky-400`) + 슬레이트 + 에메랄드/로즈** 금융 팔레트를 사용하세요.
- **Tailwind CSS v4 다크 모드**: `src/index.css`에 `@custom-variant dark (&:where(.dark, .dark *));` 선언을 반드시 유지하세요.
- **모바일 셸(`MobileShell`) 원칙**:
  - 주요 터치 타겟 높이/너비 최소 `44px` 확보
  - 639px 이하 입력 요소(`input`, `select`, `textarea`) 글자 크기 `16px` 유지 (iOS 자동 줌 방지)
  - 페이지 전역 가로 스크롤 금지 (`scrollWidth <= innerWidth`), 넓은 표만 내부 `overflow-x-auto` + 첫 열 sticky 처리
  - 편집 탭(`포트폴리오`, `이벤트·설정`)에서는 상단 고정 `MiniKpiStrip`으로 실시간 결과 확인 가능하게 유지
  - 자산 상세(`ⓘ 상세`)·도움말(`?`)·유틸리티 메뉴는 hover가 아닌 슬라이드업 `BottomSheet`으로 제공

## 6. 작업 워크플로우

1. 작업 전 `SPEC.md`의 해당 섹션과 관련 기존 테스트를 확인합니다.
2. 작은 단위로 변경하며 기존 주석·문서 중 작업과 무관한 부분은 보존합니다.
3. 변경 후 항상 아래 검증 세트를 통과시킵니다:
   ```bash
   npm run typecheck && npm test && npm run build
   ```
4. UI 변경 시 데스크탑(1440×900, `?view=desktop`) 및 모바일(390×844, `?view=mobile`) 화면에서 라이트/다크 모드와 가로 오버플로우 여부를 확인합니다.
5. `git push` 등 원격 반영은 사용자가 명시적으로 요청한 경우에만 수행합니다.
