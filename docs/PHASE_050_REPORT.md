# PHASE 050 · 통합 안정화 작업 기록

## 변경 전

기준 main 2563e69. 별도 미추적 디렉터리 1개는 대상에서 제외했다. Windows, Node 24.22.3 및 pnpm 11.25.0. pnpm-lock.yaml, tsconfig, Vite, public, src, e2e, docs, Git 변경 이력과 001~049의 단계 보고서를 조사했다. AGENTS.md는 없었다. 외부 서비스 배포와 설치 프로그램은 범위에 없다.

- 기존 049 검증 기록에서 tsc와 Vite 빌드, ESLint, 53개 파일의 1,115개 Vitest, Chrome 선별 회귀 48건이 통과했다. 이는 수정 전 전체 브라우저 회귀 결과를 뜻하지 않는다.
- 기존 배포본을 Chrome의 새 컨텍스트 5개에서 실행했다. 첫 화면 중앙값 317.6 ms, P95 396.8 ms, 초기 JS 2,126,372 bytes, 초기 wasm 0건. 첫 번째 실행에서 문서 생성과 초기 레이어를 확인했다. 요청 실패와 콘솔 오류는 없었다.
- 040 당시의 펜 및 래스터 마스크 한계는 041~043 이후 갱신 대상이다. 전체 기능별 근거는 [감사 원장](PHASE_050_MASTER_AUDIT.md)에 연결한다.

## 재현 및 교정

Chrome에서 원본 그룹의 자식을 숨겼을 때 이전 마스크가 계속 255로 남는 현상을 재현했다. 참조한 그룹의 하위 목록도 확인하도록 수정했다. 새 검사에서 숨기기, Undo, Redo 순으로 255 → 0 → 255 → 0을 확인했다. A4 가로 전환 시 잘못된 72 PPI와 1×2048 미리보기 크기도 재현하고 수정했다. 브라우저와 단위 테스트로 각각 검증했다.

비활성 문자, 도형, 그레이디언트 도구를 새 픽셀 레이어 출력과 연결했다. 인치 단위 문서 생성, 한글 입력, 선택 강도 128, 활성 빈 선택, Undo/Redo 및 저장 후 전체 픽셀 비교가 통과했다. 적용 후 문자는 픽셀이다.

## A · 현황

001~049의 517개 동작을 [감사 원장](PHASE_050_MASTER_AUDIT.md)에서 판정했다. COMPLETE 462 · PARTIAL 42 · FOUNDATION ONLY 2 · UI ONLY 0 · MISSING 7 · FAIL 0 · NOT RUN 1 · BLOCKED 3. COMPLETE 비율 89.36%는 기능별 검증 비율이다.

## B · 문제와 수정 결과

같은 재현 원인과 대응을 공유하는 문제를 한 묶음으로 세었다. K1~K6은 기존에 남은 범위이며 기능 원장의 비완료 행은 이들과 중복된다. P0 발견 0, 수정 0. P1 발견 1, 수정 1. P2 발견 11, 수정 6. P3 발견 4, 수정 3. 남은 6개는 [재현과 대응](KNOWN_ISSUES.md)에 정리했다.

| 우선순위 | 재현과 원인                                                | 변경 및 근거                                                              |
| -------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| P1       | 소스 그룹 자식 숨김 후 마스크에 이전 알파가 남음           | 그룹의 자식 범위 비교, master50                                           |
| P2       | A4에서 가로 전환 시 프리셋 표시가 바뀌며 해상도 손실       | PPI 상태 독립, 3508×2480 및 300 PPI 확인                                  |
| P2       | 폭 1px 세로 이미지 미리보기에서 높이 축소 누락             | 두 축 크기와 긴 변 비율 사용, luma.test                                   |
| P2       | 세션 변경 뒤 이전 광도 초안 재노출 가능                    | 문서 버전 검사와 창 폐기, master50                                        |
| P2       | 도구 모음의 그레이디언트·문자·도형 비활성                  | 선택 강도에 맞춘 픽셀 레이어 삽입. 편집 모델 한계는 K1                    |
| P2       | 생성 단위 고정과 15분 자동 저장 선택 누락                  | 기존 이미지 단위 계산 재사용, 인쇄 크기와 복구 설정 확장                  |
| P2       | 원근이 없는 동일 크기 합성에도 4점 보간과 픽셀별 임시 할당 | 항등 변환 전용 복사와 수치 배열 루프. composite.test에서 기존 경로와 비교 |
| P3       | 패널 이동 후 키보드 초점 잔류와 긴 탭 경계                 | 제목 초점과 스크롤 표시, workflows50                                      |
| P3       | 한국어 합성 화면의 가로·세로 배율 영문 잔류                | 기존 이중 언어 레이블, 키 중복·누락 검사                                  |
| P3       | 메뉴 비활성 상태에 설명이 비어 있음                        | 특정 안내가 있으면 우선 사용. 문서·상태별 기본 안내와 2개 언어 순회 검사  |

## C–E · 검증

- [100항목 및 10개 작업](QA_TEST_REPORT.md) · [성능 측정](PERFORMANCE_REPORT.md) · [파일 호환성](FILE_FORMAT.md). 조건부 기능과 미실행 항목은 따로 관리한다.
- 개발 중 잘못된 테스트 이력 호출, 중복 접근성 이름, 버전 표시가 없는 투영 시료, 테스트 캔버스의 TypeScript 오류를 확인했다. 정식 이력 API와 변형 버전을 사용하고, 버튼 이름과 타입 검사를 고친 뒤 다시 실행했다. 제품 저장 검증은 완화하지 않았다.
- 최종 빌드는 분할 크기와 의존 패키지의 주석 경고를 출력했다. 외부 배포 없이 로컬 웹 ZIP을 해제하여 108개 항목을 원본과 비교했다. 5,190,843 bytes, SHA-256 `657002470557eae5050d012bdec03d429a7e22ef0a0a8c7c5d6ce2bed3e8ff1c`.
- Chrome 159.0.8154.112, Edge 159.0.4402.72, Chromium 161.0.8219.4, Firefox 162.0.1, WebKit 27.2에서 기본 작업 13단계씩 통과했다. 각 브라우저에서 049 예제 열기, 합성 모드 변경과 저장, 재열기, 새 문자 레이어 추가를 별도 확인했다. 해당 구간에서 포착한 콘솔·페이지 오류는 없었다.

## F · 변경 파일

기존 그리기·합성 엔진을 유지하고 전용 창을 필요할 때 불러온다. 미사용 import, 순서에 의존한 아이콘 배열, 중복 위치 보간과 일부 픽셀별 콜백을 정리했다. 삭제한 파일은 없다. 자료, 자동화 결과와 배포 ZIP은 Git에 추가하지 않았다.

### 수정 35개

- `CHANGELOG.md`
- `README.md`
- `docs/ALPHA_RELEASE_NOTES.md`
- `docs/ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `docs/PERFORMANCE_REPORT.md`
- `docs/USER_GUIDE_EN.md`
- `docs/USER_GUIDE_KO.md`
- `e2e/audit.mjs`
- `e2e/clipping-pixels.spec.ts`
- `e2e/integration-scenes.spec.ts`
- `package.json`
- `src/app/App.tsx`
- `src/core/document/presets.ts`
- `src/engines/composite/geometry.ts`
- `src/engines/composite/weights.ts`
- `src/engines/luma/engine.ts`
- `src/engines/luma/live.ts`
- `src/i18n/messages.ts`
- `src/services/storage/preferences.ts`
- `src/styles/base.css`
- `src/tests/composite.test.ts`
- `src/tests/luma.test.ts`
- `src/workspace/composite/Studio.tsx`
- `src/workspace/composite/Transform.tsx`
- `src/workspace/dialogs/DocumentDialogs.tsx`
- `src/workspace/layout/Studio.tsx`
- `src/workspace/layout/studio.css`
- `src/workspace/luma/Launch.tsx`
- `src/workspace/luma/state.ts`
- `src/workspace/menus/MenuBar.tsx`
- `src/workspace/tools/Options.tsx`
- `src/workspace/tools/Toolbar.tsx`
- `src/workspace/viewport/Start.tsx`

### 추가 14개

- `docs/FILE_FORMAT.md`
- `docs/PHASE_050_MASTER_AUDIT.md`
- `docs/PHASE_050_REPORT.md`
- `docs/PHASE_051_PREPARATION.md`
- `docs/QA_TEST_REPORT.md`
- `docs/RELEASE_READINESS.md`
- `docs/SHORTCUTS.md`
- `e2e/large50.spec.ts`
- `e2e/master50.spec.ts`
- `e2e/systems50.spec.ts`
- `e2e/workflows50.spec.ts`
- `src/workspace/composite/Launch.tsx`
- `src/workspace/tools/Artwork.tsx`
- `src/workspace/tools/artwork.css`

## G–H · 실행과 판정

[PowerShell 실행 명령](../README.md) · [사용 설명서](USER_GUIDE_KO.md) · [릴리스 판정](RELEASE_READINESS.md) · [다음 검증](PHASE_051_PREPARATION.md)

데스크톱 브라우저용 5.0.0-alpha로 판정했다. 네이티브 설치판과 상용 적합성, 외부 엔진 실행은 이 검증에 포함하지 않았다.
