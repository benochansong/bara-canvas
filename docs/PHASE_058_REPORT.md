# PHASE 058 · BARA CHROMA LUT Studio

## 1. 구현 결과와 검사 범위

5.8.0-alpha는 기존 057 색보정 시스템 위에 1D와 3D 색상 변환표를 제작·편집하고 다른 프로젝트에서 재사용하는 기능을 추가한다. 051–057 보고서와 준비 문서, 기존 조정·마스크·프로젝트 처리 경로를 확인했다. 아래 번호는 요청서 49절과 대응한다. COMPLETE는 기재한 범위에서 계산과 실행을 확인했다는 의미다.

| 번호  | 상태     | 실행 범위                                                                                |
| ----- | -------- | ---------------------------------------------------------------------------------------- |
| 01–05 | COMPLETE | 스튜디오 열기, 항등 표 생성, 크기 변경과 1D 선형·단조 보간                               |
| 06–15 | COMPLETE | 최근접, 삼선형, 사면체 6분기, 축·경계·사용자 도메인·범위 밖 값                           |
| 16–17 | PARTIAL  | 셰이퍼, sRGB, 선형 sRGB와 Display P3. 방송 신호 및 HDR 변환 미지원                       |
| 18–20 | COMPLETE | 생성, 057 색상 함수 변환, 제외 효과 표시, 묶음 내보내기                                  |
| 21–24 | PARTIAL  | 격자점, 곡선, 선택 영역 편집과 회전, 변위 선 및 단면 PNG. 표면은 점 표본으로 표현        |
| 25–29 | COMPLETE | 강도, 동일 입력 혼합, 순차 합성, 순서 변경, 크기 변경                                    |
| 30–31 | COMPLETE | 단일 표 CUBE의 가져오기·내보내기, 독립 로더 대조                                         |
| 32–34 | PARTIAL  | 균일 격자 3DL과 SPI 하위 형식. SPI 외부 상호운용성 미검증                                |
| 35–36 | PARTIAL  | 8비트 HALD 생성, 입력 및 재출력. 16비트 미지원                                           |
| 37–39 | PARTIAL  | 전후 표본 추정, 고정 매칭과 기술 변환. 장면 정렬 자동 검사와 확장 신호 변환 미지원       |
| 40–44 | COMPLETE | 창작용 표 138종, Silent Blade 8종, 즐겨찾기·최근·사용자 저장                             |
| 45–47 | COMPLETE | 현재 표본 실시간 비교, 전후 분할·격자와 색차 계산                                        |
| 48–49 | COMPLETE | 조정 레이어와 마스크 피복률 0·128·255의 합성                                             |
| 50–56 | COMPLETE | 전용 형식 3종, 바이너리 중복 제거, 이전 문서 열기, 새 문서 복구·실행 취소·다시 실행·취소 |
| 57–59 | COMPLETE | 비정상 데이터·불완전한 파일·크기 및 비유한 값 거부                                       |
| 60–61 | PARTIAL  | WebGL2와 WebGPU 출력 대조, WebGL2 손실과 복귀. WebGPU 장치 손실 강제 시험 미실행         |
| 62–64 | PARTIAL  | 언어 전환, 고해상도 화면과 대형 타일 처리, 단기 반복 메모리 관찰                         |
| 65    | COMPLETE | 빌드, 웹 패키지 압축 해제, Chrome 실제 문서·보정·라이브러리 확인                         |

## 2. 신규 파일

- `docs/HALD_CLUT.md`
- `docs/LUT_BAKING.md`
- `docs/LUT_COLOR_MANAGEMENT.md`
- `docs/LUT_COMPATIBILITY.md`
- `docs/LUT_CREATOR.md`
- `docs/LUT_EDITOR.md`
- `docs/LUT_ENGINE.md`
- `docs/LUT_FILE_FORMATS.md`
- `docs/LUT_INTERPOLATION.md`
- `docs/LUT_LIBRARY.md`
- `docs/LUT_PERFORMANCE.md`
- `docs/LUT_VALIDATION.md`
- `docs/PHASE_058_REPORT.md`
- `docs/PHASE_059_PREPARATION.md`
- `e2e/lut.spec.ts`
- `src/core/chroma/lut/bake.ts`
- `src/core/chroma/lut/baker.worker.ts`
- `src/core/chroma/lut/collection.ts`
- `src/core/chroma/lut/compute.ts`
- `src/core/chroma/lut/file.ts`
- `src/core/chroma/lut/gpu.ts`
- `src/core/chroma/lut/hald.ts`
- `src/core/chroma/lut/library.ts`
- `src/core/chroma/lut/model.ts`
- `src/core/chroma/lut/preview.ts`
- `src/core/chroma/lut/project.ts`
- `src/core/chroma/lut/sample.ts`
- `src/core/chroma/lut/thread.ts`
- `src/core/chroma/lut/validation.ts`
- `src/services/luts.ts`
- `src/tests/lut.test.ts`
- `src/workspace/lut/Cube.tsx`
- `src/workspace/lut/Library.tsx`
- `src/workspace/lut/Monitor.tsx`
- `src/workspace/lut/Panels.tsx`
- `src/workspace/lut/Studio.tsx`
- `src/workspace/lut/style.css`
- `src/workspace/lut/ui.tsx`

## 3. 수정 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/engines/adjust/color.ts`
- `src/engines/adjust/model.ts`
- `src/engines/file/project/limits.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/engines/selection/persistence.ts`
- `src/i18n/messages.ts`
- `src/services/grading.ts`
- `src/workspace/adjust/Editor.tsx`
- `src/workspace/adjust/chooser.tsx`
- `src/workspace/panels/layers/Panel.tsx`
- `src/workspace/theme/Dock.tsx`

## 4–6. 데이터와 보간, 색상 환경

[데이터 구조](LUT_ENGINE.md)는 Float32 삼중항과 독립 인스턴스로 구성된다. 같은 데이터는 프로젝트 바이너리 하나로 합친다. [보간](LUT_INTERPOLATION.md)은 빨강 축 우선, 최근접, 1D 선형과 단조 3차, 3D 삼선형과 사면체를 지원한다. [색상 관리](LUT_COLOR_MANAGEMENT.md)에서 전체 범위 sRGB로 정렬한 후 강도를 혼합한다. 외부 파일의 공간은 사용자가 확인한다.

## 7–9. 제작, 편집 및 변환 한계

[제작기](LUT_CREATOR.md)에서 항등·감마·보정·팔레트·그라디언트·참고 색감과 스택을 표로 변환한다. [편집](LUT_EDITOR.md)에서는 격자점, 명도·색도·색상각, 선택 범위와 곡선을 복사본에 적용한다. 057의 고정 색상 함수와 RGB·지각적 곡선은 변환할 수 있다. 입자, 비네팅, 할레이션, 블룸, 명료도·질감, 공간 창과 매트 이웃 연산 및 레이어 마스크는 [제외 규칙](LUT_BAKING.md)을 따른다.

## 10. 실제 제작 수량

[기본 창작용](LUT_LIBRARY.md)은 20개 분류의 130종과 057에서 변환한 Silent Blade 8종이다. 시그니처 34종을 포함한다. 9격자와 공통 시험색 3개로 138개의 서로 다른 출력 배열을 확인했다. 33격자로 138종 전체와 8종 전용 파일을 각각 작성하고 다시 읽어 원래 설정·데이터와 대조했다. 배포용 앱에서 138종을 일괄 가져오고 취소 후 재열기와 Crimson Blade 검색 및 선택을 확인했다.

## 11–12. 파일과 외부 호환

[형식 표](LUT_FILE_FORMATS.md)와 [독립 검사](LUT_COMPATIBILITY.md)에 지원 범위를 정리했다. Three.js 0.180.0에서 17·33·65격자 항등과 채널 교환 CUBE 최대 오차 0, Ancient Dawn 최대 오차 약 9.31 × 10⁻¹⁰을 확인했다. 3DL은 정수 등간격 옵션을 사용한 17격자에서 최대 오차 0.000244141이었다. .spi1d와 .spi3d는 자체 시험을 통과했다. [HALD](HALD_CLUT.md)는 무손실 8비트 RGB PNG를 사용한다.

## 13–14. 수치 검증

| 항목 | 결과                                                                                                 |
| ---- | ---------------------------------------------------------------------------------------------------- |
| A    | 17·33·65·129격자에서 두 보간 방식의 경계 및 표본이 소수점 6자리 비교를 통과했다.                     |
| B·C  | 입력 (0.2, 0.4, 0.8)의 R/B 교환은 (0.8, 0.4, 0.2), 반전은 (0.8, 0.6, 0.2)다.                         |
| D·E  | 선형 두 배 표에서 0.25 → 0.5, 1 → 2를 확인했다. 강도 0·50·100% 결과가 계산값과 일치했다.             |
| F    | 비선형 곱과 최솟값 기준으로 여섯 사면체, 동률과 축 경계를 검사했다.                                  |
| G    | 독립 작성한 CUBE, 지수 표기와 음수 도메인, 저장 후 읽은 표 및 RGBA 변환을 대조했다.                  |
| H    | 1,024색에서 17·33·65격자 순으로 MAE 0.002612·0.000857·0.000258, 최대 0.071968·0.037426·0.014845였다. |
| I·J  | 레벨 4·8 항등 HALD의 PNG 왕복과 알파 0·99·255 보존을 확인했다.                                       |

[오차 분석](LUT_VALIDATION.md)에 RMSE, 95백분위와 ΔE를 기록했다.

## 15–17. CPU, GPU와 메모리

[성능 측정](LUT_PERFORMANCE.md)에서 두 GPU 경로와 세 보간 조합의 CPU 대비 최대 차이는 채널당 1, 알파 차이는 0이었다. 512 정사각형부터 1080p·4K·8K·12000 × 8000까지 CPU 타일 처리 시간은 30.5·150.7·566.2·2296.7·6334.7ms였다. WebGL2의 1080p와 4K 처리량은 각각 초당 96.15회, 30.28회였다. 11회 열기와 닫기를 반복한 후 페이지 Worker는 0개였고 강제 GC 후 메인 힙은 16.04MB에서 16.48MB로 변했다.

## 18–19. 검증과 수정

- pnpm lint, qa:audit 및 build의 tsc --noEmit과 Vite 빌드가 통과했다. 정적 분석은 모듈 725개, 순환 0개, 양 언어 4,314개 키와 기존 Blending.tsx의 검토 항목 1개다.
- Vitest 61개 파일 1,553개와 선택한 Playwright Chrome 회귀 112개가 통과했다. LUT 전용은 단위 18개와 브라우저 9개다. 레이어·클리핑·선택·브러시·마스크·조정·필터·채널·명도·색상 관리·배색·팔레트·추출·그라디언트·테마·057 보정과 프로젝트 시나리오를 포함한다.
- 1280 × 720, 1366 × 768, 1920 × 1080 및 2560 × 1440 DPR 2에서 큐브 조작, 단면, 비교와 패널 스크롤을 확인했다. 라이브러리의 가져오기 식별자 검사, WGSL 컴파일 오류 및 정수 3DL 격자를 수정하고 재검사했다.
- package:web ZIP 139개 파일을 검사했다. 기존 Zod 주석 및 번들 크기 경고가 있다. 5.7의 PNG 888,227바이트가 이전 빌드와 일치했다. 5.8에서 Ancient Dawn 강도 65% 적용 후 저장한 프로젝트 8,309,725바이트를 다시 연 PNG 897,520바이트가 적용 직후와 일치했다. 더블클릭 후 10%로 변경했을 때 출력 변화도 확인했다.

## 20–21. 남은 범위

실시간 표시 프레임 보장, 장시간 메모리 검증, 모든 그룹·클리핑·벡터 마스크 조합과 독립 마스크를 가진 개별 스택 단계, 자동 영상 정렬, 카메라별 Log 및 HDR, 16비트 HALD, .lut·.csp·.mga는 완료 범위에 없다. 일부 효과·지표와 고유명은 영문이다. 고해상도 표의 텍스트 처리와 범위 편집은 메인 스레드를 오래 점유할 수 있다. 전후 이미지 추정의 오차는 입력 표본에서 계산한다. 정밀한 공간 보정 재현은 원본 문서를 이용한다.

## 22–24. 실행과 사용 및 다음 단계

Node 22.13 이상 및 pnpm 11.25에서 `pnpm install --frozen-lockfile`, `pnpm dev`로 실행한다. 문서를 열고 창 → LUT 스튜디오에서 룩을 선택한다. 강도와 보간을 조절하고 보정 전후를 확인한 뒤 적용한다. 창작 표는 Files에서 내보내며 레이어와 편집 설정을 보존하려면 문서도 함께 저장한다. [059 준비](PHASE_059_PREPARATION.md)에 스코프용 공통 이미지 표본과 신호 처리 단계를 정리했다.
