# PHASE 056 · BARA CHROMA Theme Studio

5.6.0-alpha에서 실제 편집과 프로젝트 호환성을 확인했다. 검증한 단위와 남아 있는 범위를 분리해 기록한다.

## 1. 기능별 상태

| 상태            | 범위                                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COMPLETE        | 글로벌 색상·변수·Primitive / Semantic / Component, 별칭·파생색·스케일, 의존 관계 탐색 및 순환 방지                                                       |
| COMPLETE        | 실제 속성의 연결·해제·교체, 개별 재정의, 선택 레이어와 그룹 테마, 활성·기본·상속 테마, 라이트·다크·고대비 및 자동 변환                                   |
| COMPLETE        | 색상점·자유형·메시 연결과 재계산, 다중 매핑의 비파괴 색상 교체, 원본·이력 보존                                                                           |
| COMPLETE        | 기본 프리셋 75개, 문서 및 전용 테마 파일 왕복, 이전 문서 출력과 재편집, 프로덕션 빌드                                                                    |
| PARTIAL         | 공유 그라디언트 편집은 주요 매개변수에 한정한다. 세밀한 형상 편집은 055 편집기를 사용한다.                                                               |
| PARTIAL         | 실시간 일괄 재배색, 매핑·일치 마스크, 접근성 검사, 브랜드 버전 비교, 사용 현황·정리, 외부 파일, 게임·웹 장면과 한국어 지원. 아래의 검증 한계를 참조한다. |
| PARTIAL         | 대형 문서 최적화. 1만 참조는 목표를 충족했지만 알파 슬라이더 프레임 목표에는 미달했다.                                                                   |
| FOUNDATION ONLY | 아트보드는 범위 형식만 준비됐다. 독립 텍스트·도형은 편집 엔진이 없어 직접 연결 대상에 포함되지 않는다.                                                   |

## 2. 신규 파일

- `docs/BRAND_THEME.md`
- `docs/COLOR_REPLACEMENT.md`
- `docs/COLOR_VARIABLES.md`
- `docs/DESIGN_TOKENS.md`
- `docs/GLOBAL_COLOR.md`
- `docs/LIVE_RECOLOR.md`
- `docs/PHASE_056_REPORT.md`
- `docs/PHASE_057_PREPARATION.md`
- `docs/THEME_FILE_FORMATS.md`
- `docs/THEME_INHERITANCE.md`
- `docs/THEME_MANAGER.md`
- `docs/THEME_PERFORMANCE.md`
- `docs/TOKEN_DEPENDENCY_GRAPH.md`
- `e2e/theme.spec.ts`
- `src/core/chroma/theme/catalog.ts`
- `src/core/chroma/theme/files.ts`
- `src/core/chroma/theme/graph.ts`
- `src/core/chroma/theme/library.ts`
- `src/core/chroma/theme/model.ts`
- `src/core/chroma/theme/properties.ts`
- `src/core/chroma/theme/replace.ts`
- `src/core/chroma/theme/scale.ts`
- `src/services/themes.ts`
- `src/tests/theme.test.ts`
- `src/workspace/theme/Dock.tsx`
- `src/workspace/theme/Manager.tsx`
- `src/workspace/theme/Preview.tsx`
- `src/workspace/theme/Recolor.tsx`
- `src/workspace/theme/Studio.tsx`
- `src/workspace/theme/Tokens.tsx`
- `src/workspace/theme/studio.css`
- `src/workspace/theme/ui.tsx`

## 3. 수정 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/commands/layers.ts`
- `src/core/document/model.ts`
- `src/engines/adjust/color.ts`
- `src/engines/adjust/model.ts`
- `src/engines/file/project/codec.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/i18n/messages.ts`
- `src/workspace/adjust/Editor.tsx`
- `src/workspace/adjust/chooser.tsx`
- `src/workspace/panels/Dock.tsx`

## 4–8. 데이터와 실제 객체

[글로벌 색상](GLOBAL_COLOR.md)과 [색상 변수](COLOR_VARIABLES.md)는 프로젝트 소속 ID, 색 공간, 확장 sRGB, 알파 및 원본 스냅숏을 기록한다. [디자인 토큰](DESIGN_TOKENS.md)의 기본값과 재정의는 공통 파생식을 사용한다. [의존 그래프](TOKEN_DEPENDENCY_GRAPH.md)는 ID를 순방향·역방향으로 색인한다. [상속](THEME_INHERITANCE.md)은 개별 값 → 레이어와 가까운 그룹 → 문서 → 원색 → 대체값 순서다.

배경, 색상 오버레이, 그림자, 광선, 경사, 획, 사진 필터, 색상 교체 조정, 그라디언트 채우기·맵·스타일에 적용한다. 독립 단색 채우기 대신 이 프로젝트에서 실제로 지원하는 색상 오버레이를 사용한다. 일반 픽셀은 참조로 자동 변환하지 않는다.

## 9–11. 콘텐츠와 형식, 정확도

15개 분류 × 5개로 75개를 구성하고 조합 중복을 검사했다. 시그니처 22개를 대시보드 장면으로 렌더링하고 각각 캡처했다. 브랜드 예제 3종은 공식 색상 규격으로 취급하지 않는다.

[파일 형식별 표](THEME_FILE_FORMATS.md)에는 .btheme, .bthemepack, .btokens, 정적 JSON·CSS·SCSS·JS·TS·Tailwind, DTCG 부분 형식과 게임용 배열 출력이 있다. 원본 ID 충돌과 재배치, 상위 버전 거부, 외부 색상값 7종과 표기법 7종 조합의 첫 견본 8비트 RGBA 일치를 확인했다. 모든 색의 무손실 보장을 의미하지 않는다.

## 12–14. 성능과 메모리

[측정 방법과 원자료 요약](THEME_PERFORMANCE.md). 1만 참조 5.2ms, 준비된 5만 참조 13.1ms, 22개 테마 추가 후 DOM 슬라이더 39.64 FPS. JS 힙은 48.1MB에서 99.5MB로 변했다. 1만 객체는 합성 그래프이며 실제 문서 테스트와 구분했다.

## 15–16. 실행 및 수정 기록

- 타입 검사와 린트 통과. 정적 검사 모듈 685개, 순환 0개, 양 언어 4,308개 키, 기존 검토 대상 1개.
- Vitest 59개 파일 1,478개 통과. 그중 Theme Studio 18개. 선택한 Chrome 통합·회귀 95개 통과. 테마 9개와 레이어·선택·브러시·마스크·필터·채널·색상·팔레트·분석·그라디언트·복구 시나리오를 포함한다.
- A는 실제 레이어 100개와 독립 레이어 1개에서 영향 범위와 한 번의 실행 취소를 확인했다. B·C는 3단계 별칭과 순환 거부, D·F는 범위 우선순위와 연결 해제 후 표시 유지, E는 자유형·메시·색상점 및 실제 4×4 메시의 여섯 번째 노드 재편집을 확인했다.
- G는 소스 없는 스냅숏이 포함된 프로젝트와 배포용 예제를 다시 열었다. H는 원본 리소스가 같은 상태에서 RGB (237, 87, 78)이 (0, 0, 255)로 변경되고 조정 숨김 후 원본이 돌아왔다.
- 1280×720, 1366×768, 1920×1080, 2560×1440 DPR 2를 검사했다. 폼 레이블을 명시하고 기존 대화상자 여백 간섭을 제거했다. 가상 목록은 경로 필터로 검사하도록 수정했다.
- Vite 빌드 및 웹 ZIP 130개 파일 검증 완료. Zod 주석 및 큰 번들 경고는 남는다. 5.5 예제 PNG 572,513바이트는 이전 빌드와 일치했다. 5.6 예제 7,762,549바이트를 저장하고 다시 연 PNG 569,035바이트가 변경 직후와 바이트 단위로 일치했다. 색상 재편집 후 PNG 변화도 확인했다.

## 17–18. 한계와 미실행 범위

제시한 60개 항목 모두에 독립적인 UI 검사를 실행한 것은 아니다. 브랜드 충돌 양방향 처리, 라이브러리 쓰기 실패와 장기 반복 메모리, 일부 잠금 조합 및 외부 편집 중 동시 변경은 별도 검증이 남았다. 색상 교체는 조정 레이어에 통합하며 독립 Smart Filter 항목은 없다. 일부 역할과 템플릿 명칭은 영문이다. 여러 템플릿이 같은 구도를 사용하며 접근성 평가는 표본 기반이다. 세부 제약은 [알려진 문제](KNOWN_ISSUES.md)를 참조한다.

## 19–21. 실행과 사용법, 다음 단계

Node 22.13 이상과 지정된 pnpm에서 `pnpm install --frozen-lockfile`, `pnpm dev`로 실행한다. 문서를 열고 창 → 테마 스튜디오에서 토큰을 선택한다. 연결된 색상에서 속성 체크 후 연결하고 [테마 관리자](THEME_MANAGER.md)에서 미리보기를 비교한다. [재배색](LIVE_RECOLOR.md), [래스터 색상 교체](COLOR_REPLACEMENT.md), [브랜드](BRAND_THEME.md)는 해당 탭을 사용한다. 적용은 한 단계로 기록하고 Esc는 문서 초안을 취소한다. [057 준비](PHASE_057_PREPARATION.md)에 보정 파이프라인과 검증 조건을 정리했다.
