# Personal Wealth Simulation — 개인 자산 시뮬레이터

한국 개인 투자자를 위한 **몬테카를로(정규분포) · 역사적 블록 부트스트랩** 기반 포트폴리오 자산배분, 생애 현금흐름, 배당, 스트레스 테스트 시뮬레이터입니다.

## 주요 특징

- **모듈형 아키텍처**: Vite + React 19 + TypeScript + Tailwind CSS v4 + Chart.js + PapaParse
- **순수 계산 엔진 분리**: DOM 비의존 `src/engine/` 및 `src/data/` 계층 + Vitest 단위/골든 패리티 테스트
- **데스크탑 / 모바일 전용 셸**: 동일 상태·공유 URL(`#s=`)을 유지하며 화면 폭 또는 수동 전환(`?view=mobile` / `?view=desktop`)으로 전용 `DesktopShell`과 앱 스타일 `MobileShell`(하단 4탭 · 상단 고정 Mini KPI · BottomSheet) 전환
- **오프라인 PWA 지원**: `vite-plugin-pwa` 기반 홈 화면 설치 및 오프라인 캐싱 (`base: './'`, GitHub Pages 호환)
- **로컬 우선 저장**: `localStorage`(`PWS_STATE_V1`), URL 해시 공유(`#s=`), JSON 내보내기/불러오기

## 실행 및 검증

```bash
npm install          # 의존성 설치
npm run dev          # 개발 서버 실행
npm run typecheck    # TypeScript 타입 검사
npm test             # Vitest 단위 및 레거시 패리티 테스트
npm run build        # 프로덕션 빌드 및 PWA 자산 생성 (dist/)
npm run preview      # 빌드 결과 프리뷰
```

## 문서

- [SPEC.md](./SPEC.md): Phase 1 상세 명세, 모바일 UX 매트릭스, Phase 2–5 고도화 로드맵
- [AGENTS.md](./AGENTS.md): 디렉토리 구조, 핵심 불변식(수치 재현성·비중 100%·하위 호환성), 작업 규칙
