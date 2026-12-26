# PHASE 051 · BARA CHROMA · 5.1.0-alpha

## 01~05 · 목표, 조사 및 변경

5d27494에서 시작했다. 050 감사·QA·파일 명세·준비 기록과 현재 소스를 확인했다. 별도 미추적 폴더는 변경하지 않았다. 기존 선택·브러시·광도 기준 검사 112건과 브라우저 5건이 통과했다. 이전 Lab은 D65, 새 Lab은 D50이다. 기존 효과의 바이트 범위와 보간, 마스크 및 채널 의미를 유지하는 방식으로 공통 계산을 추출했다.

### 수정 37개

- `CHANGELOG.md`
- `README.md`
- `docs/ALPHA_RELEASE_NOTES.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `docs/USER_GUIDE_EN.md`
- `docs/USER_GUIDE_KO.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/commands/layers.ts`
- `src/core/document/model.ts`
- `src/engines/color/polar.ts`
- `src/engines/color/space.ts`
- `src/engines/composite/matching.ts`
- `src/engines/composite/weights.ts`
- `src/engines/file/importer.ts`
- `src/engines/file/project/codec.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/engines/healing/model.ts`
- `src/engines/luma/math.ts`
- `src/engines/range/membership.ts`
- `src/engines/range/settings.ts`
- `src/engines/render/canvas.ts`
- `src/engines/render/compositor.ts`
- `src/engines/render/regions.ts`
- `src/engines/wand/settings.ts`
- `src/i18n/messages.ts`
- `src/stores/brush.ts`
- `src/workspace/brush/Controls.tsx`
- `src/workspace/brush/Overlay.tsx`
- `src/workspace/brush/Picker.tsx`
- `src/workspace/dialogs/Library.tsx`
- `src/workspace/panels/Dock.tsx`
- `src/workspace/range/Controls.tsx`
- `src/workspace/tools/Artwork.tsx`
- `src/workspace/viewport/Canvas.tsx`

### 추가 27개

- `docs/CHROMA_ARCHITECTURE.md`
- `docs/COLOR_ACCURACY_REPORT.md`
- `docs/COLOR_MANAGEMENT.md`
- `docs/PHASE_051_REPORT.md`
- `docs/PHASE_052_PREPARATION.md`
- `e2e/chroma-scale.spec.ts`
- `e2e/chroma-scenes.spec.ts`
- `e2e/chroma.spec.ts`
- `src/core/chroma/batch.ts`
- `src/core/chroma/config.ts`
- `src/core/chroma/math.ts`
- `src/core/chroma/mix.ts`
- `src/core/chroma/profile.ts`
- `src/core/chroma/sample.ts`
- `src/core/chroma/text.ts`
- `src/core/chroma/transfer.ts`
- `src/stores/chroma.ts`
- `src/tests/chroma.test.ts`
- `src/workers/chroma.worker.ts`
- `src/workspace/chroma/Analysis.tsx`
- `src/workspace/chroma/Inspector.tsx`
- `src/workspace/chroma/Library.tsx`
- `src/workspace/chroma/Picker.tsx`
- `src/workspace/chroma/Preferences.tsx`
- `src/workspace/chroma/controls.tsx`
- `src/workspace/chroma/sampling.ts`
- `src/workspace/chroma/studio.css`

## 06~20 · 엔진과 기능 판정

[구조](CHROMA_ARCHITECTURE.md) · [색상 관리](COLOR_MANAGEMENT.md) · [정확도](COLOR_ACCURACY_REPORT.md)

| 상태            | 대상                                                               | 근거 및 경계                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| COMPLETE        | RGB·RGBA·HEX, HSL·HSV/HSB·HWB, 선형 RGB, XYZ, Lab·LCH, OKLab·OKLCH | Number, 확장 좌표, sRGB와 P3 수치 변환, Bradford D50·D65, 8·16비트 숫자 정규화                                                                                                 |
| COMPLETE        | 색역 및 색차                                                       | 선형 성분 검사 후 채널 제한, 크로마 감소 및 색조 유지. RGB, CIE76, CIEDE2000, OKLab 거리                                                                                       |
| COMPLETE        | 보간과 알파                                                        | 8개 보간 공간, 색조 4경로, 알파 가중과 일반 보간. 알파 0 분리                                                                                                                  |
| COMPLETE        | 기본 선택과 분석                                                   | 필드 5종, 숫자, 다중 형식, 전경·배경, 최근 색상 및 기본 견본, 샘플링, 전후 측정과 이력                                                                                         |
| COMPLETE        | 데이터 PNG와 기존 문서                                             | ORM의 독립 원시 데이터 경로 유지, optional chroma 데이터와 requiredFeatures 검증                                                                                               |
| PARTIAL         | 프로파일과 레이어                                                  | 문서 최종 합성의 sRGB·선형 sRGB 작업 좌표와 미리보기. 개별 레이어 연산 버전은 유지한다. 채우기·획은 래스터 출력이다. 모든 스타일·필터 조합의 색상 편집을 독립 검증하지 않았다. |
| PARTIAL         | 선택·샘플링                                                        | OKLab 선택 지표와 기존 기준 공존. 전용 측정점 32개, 최대 101×101. 모든 소스·모드·크기의 조합과 기기별 지연은 미측정                                                            |
| FOUNDATION ONLY | 후속 색상환                                                        | 각도·색역 반경·경로·거리·견본 인터페이스를 준비했다.                                                                                                                           |
| MISSING         | 완전한 ICC·CMYK 인쇄, HDR, 16비트 파일 편집                        | 프로파일 감지와 16비트 좌표 숫자 입력까지만 제공                                                                                                                               |
| NOT RUN         | 디스플레이 측색·외부 게임 엔진                                     | 별도 하드웨어와 런타임이 필요하다.                                                                                                                                             |

## 21~23 · 실제 실행

Node 24.22.3, pnpm 11.25.0, Windows, Chrome. pnpm list로 26개 패키지 확인. TypeScript, ESLint, AST 검사, Vite 빌드와 로컬 ZIP 압축 해제를 수행했다. Vitest 54파일 1,194건, Chrome 선별 회귀 56건 통과. [핵심 기준 80개와 측정표](COLOR_ACCURACY_REPORT.md)는 이 시험과 중복된다. 050의 전체 브라우저 집합과 구별한다.

| 시나리오 | 실제 결과                                                                                                                                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A        | 색상 취소와 적용, 키보드 HEX, RGB, HSV, 빨강 붓 픽셀 및 프로젝트 왕복 일치                                                                                                                                                                                                              |
| B        | #3366CC를 9개 좌표 모드에서 확인. 원색 유지, 필드 키 조절, 1280×720~3840×2160 다섯 해상도와 두 언어 확인                                                                                                                                                                                |
| C        | 생성한 외벽 PNG에 점 3개, 선택과 노출. 156·96·63 → 113·68·44, ΔE00 12.0889, Undo와 PNG·저장 결과 일치                                                                                                                                                                                   |
| D        | 투명 1024²에 채우기 #00CCFF와 12px 획 #7B42FF. 경로를 픽셀로 확정해 PNG 재판독. CSS·정규화·견본은 B에서 별도 확인. 독립 벡터 도형은 미지원                                                                                                                                              |
| E        | 생성한 금속 링 PNG의 밝은 곳·중간톤·그림자. 밝은 점 L* 94.65 → 71.77, ΔE00 15.6337, 저장 및 이력 복원                                                                                                                                                                                   |
| F        | OKLCH C 0.54에서 경고와 매핑된 출력 확인                                                                                                                                                                                                                                                |
| G        | 숨은 RGB가 있는 데이터 PNG의 설정 변경 전후 바이트 일치. 별도 channels-scenes에서 ORM 패킹, 네이티브 저장과 복원                                                                                                                                                                        |
| H        | Chrome에서 실제 5.0.0과 5.1.0 웹 ZIP을 풀어 045~050 North Cape 예제 6건의 PNG를 비교했다. 각 파일이 바이트까지 일치했고 5.1.0 저장·재열기 후에도 일치했다. 050 사본에 측정점 3개를 저장했다. 이 검사는 최종 합성 비교이며 각 레이어의 숨겨진 채널 데이터까지 개별 대조한 범위는 아니다. |
| I        | 4K·8K Worker 히스토그램, 취소, 오래된 결과 무시, 이력 왕복. 반복 선택기 입력은 작은 문서에서 별도 확인                                                                                                                                                                                  |

## 24~28 · 수정과 판정

- 역행렬의 흰색 경계 초과, 길이가 변하는 HEX 입력의 알파 오염, CSS 전역 규칙으로 가려지는 환경 설정 미리보기와 입력란, 중복된 취소 버튼 이름을 교정했다. 브라우저 화면과 재시험에서 확인했다.
- 웹 패키지 109항목, 5,223,848바이트. SHA-256 `463507c87c64a1f8ced07d215eb15115b4c10ca44e2ef82d8e34bc7c76f86071`. 큰 청크와 종속성 주석 경고가 남는다.
- [알려진 제한](KNOWN_ISSUES.md) · [052 준비](PHASE_052_PREPARATION.md). 목표 웹 알파 버전으로 빌드했다. 사용자의 프로젝트를 외부 서비스에 전송하지 않았다.
