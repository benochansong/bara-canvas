# PHASE 052 · Harmony Studio · 5.2.0-alpha

## 목표와 기존 상태

a4516b4에서 시작했다. 050 통합 결과와 051 보고서, 052 준비 문서와 실제 색상·브러시·렌더러·저장 코드를 점검했다. 051의 확장 sRGB, D50 Lab, OKLab, 색역 검사와 매핑, 보간, 색차, HEX와 CSS, 견본과 최근색, Color Picker를 재사용했다. 한 문서에서 배색을 설계하고 미리보기와 실제 변경을 구분하는 것이 목표다. 기존 채널과 이미지 편집 계산은 그대로 유지했다.

### 수정한 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/COLOR_ACCURACY_REPORT.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/commands/layers.ts`
- `src/core/document/model.ts`
- `src/engines/file/project/codec.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/i18n/messages.ts`
- `src/stores/chroma.ts`
- `src/workspace/chroma/Picker.tsx`
- `src/workspace/panels/Dock.tsx`

### 추가한 파일

- `docs/COLOR_HARMONY.md`
- `docs/PHASE_052_REPORT.md`
- `docs/PHASE_053_PREPARATION.md`
- `e2e/harmony-document.spec.ts`
- `e2e/harmony.spec.ts`
- `src/core/chroma/harmony/analysis.ts`
- `src/core/chroma/harmony/export.ts`
- `src/core/chroma/harmony/generator.ts`
- `src/core/chroma/harmony/history.ts`
- `src/core/chroma/harmony/model.ts`
- `src/core/chroma/harmony/presets.ts`
- `src/core/chroma/harmony/recolor.ts`
- `src/core/chroma/harmony/rules.ts`
- `src/core/chroma/harmony/wheel.ts`
- `src/tests/harmony.test.ts`
- `src/workspace/harmony/Library.tsx`
- `src/workspace/harmony/Properties.tsx`
- `src/workspace/harmony/Recolor.tsx`
- `src/workspace/harmony/Rules.tsx`
- `src/workspace/harmony/Scenes.tsx`
- `src/workspace/harmony/Studio.tsx`
- `src/workspace/harmony/Tools.tsx`
- `src/workspace/harmony/Wheel.tsx`
- `src/workspace/harmony/controls.tsx`
- `src/workspace/harmony/harmony.css`
- `src/workspace/harmony/wheel.worker.ts`

## 구현과 판정

- COMPLETE · [모델과 수학](COLOR_HARMONY.md). v1 ID, 핸들 2~16개, base, selected, 상대각과 반경, 역할과 비중, 각도 설정, 잠금, 색역과 버전 검증. 오른쪽 0°, 시계 방향, RGB와 HSV 공통 수학, HSL 명도, RYB 구간 보간 및 역변환, OKLCH의 sRGB 및 P3 경계와 절대·상대 반경을 구현했다.
- COMPLETE · 규칙 13개 항목. Tetradic과 Double은 동일한 두 보색 쌍을 사용한다. 후자는 그룹 편집이 중심이다. 연결 회전, 각도 스냅, 독립 편집, 잠금 우선, 상대·절대 명도와 채도 및 알파 동기화, 역할, 정규화 비율을 구현했다. 구체적인 수식과 예외는 위 문서에 있다.
- COMPLETE · 12가지 역할별 벡터 예시와 48개 고유 팔레트. 사용자 복사, 이름 수정, 검색과 분류, 최근, 즐겨찾기, 복제, 삭제, 팩 및 단일 파일 검증을 지원한다. 내장 프리셋은 읽기 전용이고 초기화는 목록 상태와 기본 즐겨찾기를 복원한다.
- COMPLETE · 결정론적 후보 생성과 색역·중복 검사, WCAG 대비, OKLCH 명도 제안, 색차표. 배경 합성 후 출력값으로 검사한다. Machado 계수, 출처 및 한계는 [분석 안내](COLOR_HARMONY.md)에 기록했다. 개인별 시각, 미적 품질 또는 접근성 전체를 보증하지 않는다.
- COMPLETE · CSS, JSON, HEX, RGB, HSL, OKLCH, SVG, PNG, 견본, .bharmony와 .bharmonypack. CSS는 역할별 변수로 만들고 SVG 텍스트는 이스케이프한다. 문서에는 harmonyV1을 선택적으로 저장한다. 임시 이력은 80단계이며 드래그마다 한 건만 쌓인다.
- PARTIAL · 문서 재배색은 잠금 해제한 선택 레이어의 색상 오버레이, 그라디언트, 테두리 등 스타일, 배경, 색상 조정 속성과 픽셀 선택 마스크 기반 그라디언트 맵을 지원한다. 독립 텍스트 글리프와 벡터 채움은 현행 문서 형식에 없다. 임의로 래스터화하지 않는다.
- PARTIAL · 기본, 확장, 크기 조절, 소형 모달과 영어·한국어 UI. 영구 도킹, 별도 OS 창은 없다. 일부 기술 약칭과 프리셋 고유명은 원문이다.
- FOUNDATION ONLY · BARA_CHROMA_COLORS v1 교환 제안. 외부 엔진과 영상 프로그램 실행 검증은 NOT RUN이다.

## 품질 확인

- pnpm, TypeScript, ESLint 및 qa:audit. 613개 모듈, 순환 0, 양 언어 메시지 키 4,300개씩, 기존 블렌딩 패널 검토 항목 1개. 새 패키지는 없다.
- Vitest 55개 파일 1,276건 통과. 이 중 배색 82건에 지정 항목 80개를 포함했다. Hue 예제는 정수 각도 반올림과 화면 역변환 소수 8자리, RYB 역변환 소수 9자리, 경계 안쪽 0.000001 및 바깥 0.00001, PNG 바이트는 정확 일치 기준이다.
- A~G에서 로고 저장과 재시작, 게임 HUD 역할과 출력 값, 건축 배색과 견본, 실내와 시드 후보, 캐릭터 피부 보호, 보석과 이중 보색, 색각 미리보기와 취소를 검사했다. H는 래스터 도형 두 개의 편집 가능한 오버레이 및 선을 매핑하고 실제 픽셀, 취소, 한 건의 이력과 Undo/Redo 및 마스크 프로젝트 재열기를 확인했다.
- I에서 Chrome 배율 1.25로 1280×720, 1366×768, 1920×1080, 2560×1440, 3840×2160에서 비율과 캔버스 폭을 검사하고 화면을 기록했다. 16개 조절점, 모드와 언어 전환, 드래그 취소, 반복 열기를 검사했다. 물리적 펜, 실제 다중 모니터와 ICC 계측은 NOT RUN이다.
- 단일 실행에서 OKLCH 160/240/320/480/640/1024px 래스터 생성이 각각 68/25.8/41.9/106.6/178.5/446.5ms였다. 첫 호출에는 경계 테이블 생성이 포함된다. 핸들 2/3/5/8/12/16개 100회 회전은 1.2/1.1/1.4/1.1/1.7/2.7ms였다. OKLCH 1,000개 변환 0.9ms, 색역 매핑 27.1ms였다. 드래그 이벤트에서 목록 갱신까지 33.8ms, 키 입력 16회 평균 26.65ms, SVG 변경 26.73ms, 프레임 간격 33.59ms였다. JS 힙은 72,562,782에서 54,681,270바이트로 측정됐다. 병행 테스트와 메모리 회수 영향을 포함하므로 일정 FPS 또는 누수 부재를 의미하지 않는다.
- 영문 OKLCH 줄바꿈과 과대 체크박스, 중복된 출력 동작명, 크기 계산 반올림, 적용 키 오류를 고쳤다. 테스트에서도 중복 체크박스 선택과 렌더링 공백 차이를 수정하고 재검사했다.

## 출고 결과

- 개발 서버 Chrome Playwright 65/65 통과. 이번 단계 A~I 9개와 색상·선택·브러시·필터·조정·채널·마스크·합성·파일 등 회귀 56개다. 저장소 전체 E2E 실행은 NOT RUN이다.
- 프로덕션 빌드와 웹 패키지 생성 완료. Zod 주석 및 500kB 초과 청크 경고가 남는다. 로컬 ZIP은 5,284,801바이트, 파일 112개다.
- Chrome으로 5.1과 5.2 ZIP의 실제 앱을 열어 051 North Cape 예제의 PNG 629,268바이트가 동일함을 확인했다. 5.2에서 배색 6개를 문서에 저장하고 051 측정점 3개 유지 및 재열기 후 PNG 바이트 일치도 확인했다. 프로덕션 콘솔·페이지·HTTP 오류 0건이다.
- 5.2.0-alpha 버전을 생성했다. 알려진 제한은 [KNOWN_ISSUES](KNOWN_ISSUES.md), 다음 작업은 [053 준비](PHASE_053_PREPARATION.md)에 기록했다. 로컬 검증용 ZIP, 화면 및 예제는 공개 커밋에 포함하지 않았다.
