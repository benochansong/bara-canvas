# PHASE 054 · 이미지 색상 분석기 · 5.4.0-alpha

## 구현 결과

053 기준 소스와 051–053 결과, 054 준비 문서, CHROMA 구조 및 색상·배색·팔레트 문서와 기능표를 확인했다. 기존 합성기, 파일 파이프라인, 051 색 계산, 052 조화 규칙, 053 라이브러리를 사용한다.

| 상태     | 범위                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COMPLETE | 문서 합성, 레이어, 그룹과 다중 레이어, 8비트 선택·마스크, 사용자 사각형, 로컬 파일, 시드 샘플링과 전수 분석                                                   |
| COMPLETE | 가중 K-Means++, Median Cut, Histogram, 자동 선택, 유효 비중·최빈색·평균·중앙·실제 픽셀, 알파 처리와 빈 결과                                                   |
| COMPLETE | 분포 차트, 명도와 휘도, HSV S와 색도, 색상각, 상대 온감, 국소 대비, 조화 후보, 공간 특성과 A/B 비교                                                           |
| COMPLETE | 위치 지도, 다중 색 선택 및 실행 취소, 팔레트와 프로젝트 저장, 배색 전달, 순차 대기열, 기록, JSON·CSV·PNG·SVG                                                  |
| PARTIAL  | 프로파일과 외부 파일은 디코더가 제공하는 sRGB8과 첫 애니메이션 프레임에 한정한다. 결과와 지도 해상도에 각각 한도가 있다                                       |
| PARTIAL  | 영화·게임·건축·제품·브랜드는 사용자가 지정한 영역의 역할 제안과 통계다. 완전 자동 객체 분할, 물성 측정 기능은 없다. 기존 스타일의 오버레이·획만 직접 편집한다 |
| PARTIAL  | 영어·한국어 주요 UI와 접이식 모달을 제공한다. 일부 설정, 역할과 오류 코드는 영문이다. 보고서 8종은 공통 배치를 사용한다. PDF와 영구 도킹은 제공하지 않는다    |
| NOT RUN  | 모든 파일 형식·프로파일·브라우저 조합, OS 자원 고갈, 실제 외부 편집기 가져오기, 전체 Playwright 모음                                                          |

## 수치 검증 및 알고리즘

- [표본 및 통계](COLOR_EXTRACTION.md)와 [군집 계산](COLOR_CLUSTERING.md)에 세부 계산을 기록했다. 각 표본은 담당 면적, 영역 coverage, 알파 정책으로 가중한다. 기본 방법은 지각 거리가 가까운 색을 묶되 작은 고유색 집합은 직접 쓴다. 원본 비율은 실수로 유지한다. [지문과 비교](COLOR_FINGERPRINT.md)는 색의 비중을 사용한다.
- A–C 전수 계산에서 단색 빨강 100%, 빨강·파랑 75 / 25%, 빨강·파랑·초록·흰색 40 / 30 / 20 / 10%가 일치했다. 네 색은 요청 수 64로 세 알고리즘과 Smart 모두 확인했다. 75 / 25의 선형 평균은 #E10089다.
- D–E 숨은 RGB가 결과에서 제외되고 완전 투명·빈 마스크 결과가 비었다. 불투명 빨강 비중은 255 / 383, 파랑은 128 / 383으로 검증했다. 선택과 알파가 각각 128인 단일 위치의 가중치는 (128 / 255)²다.
- F–G 256단계 그라디언트에서 동일 시드의 8개 결과와 대표 픽셀 좌표를 확인했다. 흑백의 무채색 비율은 1, 대표 각도는 미정이고 선형 Y RMS는 0.5였다. 전수 비중은 지정값과 직접 비교하고 부분 알파는 소수 9자리, 표본은 409×355 분할 영상의 좌측 비율 오차 2%p 미만을 기준으로 했다. 모든 이미지에 같은 오차를 보증하지 않는다.
- H 및 해상도별 측정은 [시간·메모리 기록](COLOR_ANALYSIS_PERFORMANCE.md)에 있다. 회귀 실행의 생성 픽셀 512² / 1080p / 4K / 8K / 12,000×8,000은 각각 213 / 209 / 279 / 405 / 842ms였다. 메인 JS 힙 관측 상한은 41.24–48.73MB였다. PNG 디코딩을 포함한 1080p와 4K는 258 / 372ms였다. 기존 문서 한도 밖의 12,000폭 검사는 워커에 생성 픽셀을 공급했다.

## 실행 검사와 수정

- Vitest 57파일 1,387건 중 신규 57건이다. Chrome 선별 통합 검사 77건 중 6건이 이번 단계다. 01–06 입력과 레이어·마스크, 24–26 지도·선택·배색, 30 및 35–40 참고·대기열·중단·캐시·저장, 43–49 보고서·언어·이력·오류·해제는 브라우저에서 검증했다. 07–23과 27–29, 31–34, 41–42는 계산과 변환을 중심으로 검사했다. 50은 로컬 배포본에서 확인했다.
- 1280×720, 1366×768, 1920×1080, 2560×1440의 패널 폭과 별도 DPR 1.25 환경을 검사했다. 1280 화면에서 잘리던 슬라이더 이름과 보고서의 짧은 역할명이 생략되는 문제를 수정했다. 합성된 알파와 별도 마스크의 가중치, 출력용 팔레트 타입, HSV 단위, CSV 수식 방지 및 SVG 이스케이프를 확인했다.
- 단독 타입 검사와 빌드의 tsc, ESLint, 구조 검사에서 오류가 없었다. 651개 모듈, 순환 0개, 영어·한국어 키 각 4,303개다. 기존 블렌딩 검토 항목 하나와 Zod 주석, 대형 청크 빌드 경고가 남는다.

## 패키지와 이전 문서

웹 패키지 5.4.0-alpha는 121개 파일과 5,425,721바이트다. 로컬에서 압축을 풀어 5.3.0-alpha와 같은 053 North Cape 문서를 열었다. 양쪽에서 내보낸 PNG와 054 팔레트 저장 후 다시 연 PNG는 모두 629,268바이트이며 바이트 단위로 일치했다. 053 팔레트의 6색, 배색 6색과 측정점 3개가 보존됐고 새 프로젝트 팔레트 8색도 확인했다. 콘솔·페이지·HTTP 오류는 없었다.

예제는 850×520에서 49,764개 위치를 표본으로 사용했다. 처음에는 기본 20회로 수렴하지 않아 반복 한도 도달 안내를 추가했다. 최종 예제는 상한을 100회로 올려 31회에 수렴했다. 평균 소요 시간이 아닌 이 한 건의 분석 시간은 656.4ms였다. 최종 8색 보고서는 JSON, PNG와 SVG로 저장했다.

## 실행과 후속 단계

Node 22.13 이상, pnpm 11.25.0 환경에서 pnpm install --frozen-lockfile 후 pnpm dev를 실행한다. Window → Image Color Analyzer를 열고 대상을 지정한 뒤 Extract Colors를 누른다. Ctrl로 여러 색을 고르고 Color Map에서 시각화한다. Save to project는 문서 이력에 기록된다. [사용 안내](IMAGE_COLOR_ANALYSIS.md)와 [055 준비](PHASE_055_PREPARATION.md)를 참고한다. 055에서 정밀 색, 알파와 비중을 재사용할 수 있다.

## 새 파일 28개

- `docs/COLOR_ANALYSIS_PERFORMANCE.md`
- `docs/COLOR_CLUSTERING.md`
- `docs/COLOR_EXTRACTION.md`
- `docs/COLOR_FINGERPRINT.md`
- `docs/IMAGE_COLOR_ANALYSIS.md`
- `docs/PHASE_054_REPORT.md`
- `docs/PHASE_055_PREPARATION.md`
- `e2e/extract.spec.ts`
- `src/core/chroma/extract/cluster.ts`
- `src/core/chroma/extract/engine.ts`
- `src/core/chroma/extract/extract.worker.ts`
- `src/core/chroma/extract/interpret.ts`
- `src/core/chroma/extract/map.ts`
- `src/core/chroma/extract/report.ts`
- `src/core/chroma/extract/runner.ts`
- `src/core/chroma/extract/sampling.ts`
- `src/core/chroma/extract/settings.ts`
- `src/core/chroma/extract/source.ts`
- `src/tests/extract.test.ts`
- `src/workspace/extract/Charts.tsx`
- `src/workspace/extract/Controls.tsx`
- `src/workspace/extract/Export.tsx`
- `src/workspace/extract/Insights.tsx`
- `src/workspace/extract/Library.tsx`
- `src/workspace/extract/Records.tsx`
- `src/workspace/extract/Studio.tsx`
- `src/workspace/extract/extract.css`
- `src/workspace/extract/jobs.ts`

## 수정 파일 10개

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/i18n/messages.ts`
- `src/stores/chroma.ts`
- `src/workspace/panels/Dock.tsx`
