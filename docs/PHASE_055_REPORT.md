# PHASE 055 · 전문가용 그라디언트 엔진 · 5.5.0-alpha

## 1. 구현 결과

054 소스, 051–054 단계 보고서, 055 준비 문서, 기존 그라디언트·CHROMA·레이어·파일·이력 경로를 검토했다. 기존 색상 모델과 조정·스타일·선택·마스크·벡터·작업자 시스템에 편집 가능한 정의를 연결했다. 이 버전은 알파 범위다.

| 상태     | 기능과 근거                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| COMPLETE | G와 툴바, 전용 캔버스의 축 드래그, 독립 색·불투명도, 다중 선택, 잠금, 중간점, 보간, 실행 취소와 취소                                       |
| COMPLETE | 15가지 형태와 9가지 색상 공간, 네 가지 색상각 경로, Straight/Premultiplied, 곡선과 확장, 시드 기반 노이즈                                  |
| COMPLETE | 편집 가능한 Fill과 래스터화, Raster, 조정 맵, 오버레이, 획, 레이어 마스크, 선택 영역의 기본 적용 및 이력                                   |
| COMPLETE | 팔레트, 조화, 이미지 경로와 대표색 생성, 기본 171개, 사용자 및 프로젝트 저장, 원본·팩, PNG                                                 |
| COMPLETE | 프로젝트 저장·복원과 재편집, 5.4 예제 비교, 4K·8K 선형 PNG 재디코딩, 프로덕션 빌드와 ZIP 검증                                              |
| PARTIAL  | 자유형 점과 실제 곡선 경로는 동작한다. 경로 내부의 임의 색상 포인트와 공간 가속은 남아 있다.                                               |
| PARTIAL  | 실제 곡선 메시와 핸들 조작, 행·열 분할, AA와 패치 캐시가 동작한다. 모든 화소의 국소 갱신과 전역 자기 교차의 엄밀한 증명은 제공하지 않는다. |
| PARTIAL  | 좌표 모드, 마스크별 작업 흐름, 벡터 경로 추적, 디더, 외부 파일 교환, 번역과 접근성, 실시간 성능은 아래 제한을 따른다.                      |
| NOT RUN  | 모든 기존 E2E 파일 전수 실행, 타 브라우저·외부 디자인 도구 확인, 과부하·GPU 장애 주입, 장시간 메모리 검사                                  |
| MISSING  | Adobe GRD 전용 파서와 SCSS/JavaScript/TypeScript/Canvas 코드 전용 생성기, GPU 전용 메시 렌더러                                             |

## 2. 신규 파일 30개

- `docs/FREEFORM_GRADIENT.md`
- `docs/GRADIENT_EDITOR.md`
- `docs/GRADIENT_FILE_FORMATS.md`
- `docs/GRADIENT_INTERPOLATION.md`
- `docs/GRADIENT_LIBRARY.md`
- `docs/GRADIENT_PERFORMANCE.md`
- `docs/MESH_GRADIENT.md`
- `docs/PHASE_055_REPORT.md`
- `docs/PHASE_056_PREPARATION.md`
- `e2e/gradient.spec.ts`
- `src/core/chroma/gradient/bridge.ts`
- `src/core/chroma/gradient/curve.ts`
- `src/core/chroma/gradient/field.ts`
- `src/core/chroma/gradient/files.ts`
- `src/core/chroma/gradient/geometry.ts`
- `src/core/chroma/gradient/gradient.worker.ts`
- `src/core/chroma/gradient/library.ts`
- `src/core/chroma/gradient/mesh.ts`
- `src/core/chroma/gradient/model.ts`
- `src/core/chroma/gradient/presets.ts`
- `src/core/chroma/gradient/render.ts`
- `src/core/chroma/gradient/worker.ts`
- `src/services/gradients.ts`
- `src/tests/gradient.test.ts`
- `src/workspace/gradient/Canvas.tsx`
- `src/workspace/gradient/Options.tsx`
- `src/workspace/gradient/Shelf.tsx`
- `src/workspace/gradient/Studio.tsx`
- `src/workspace/gradient/edit.ts`
- `src/workspace/gradient/gradient.css`

## 3. 수정 파일 31개

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/GRADIENT_ENGINE.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/chroma/mix.ts`
- `src/core/commands/layers.ts`
- `src/core/document/model.ts`
- `src/core/layer/model.ts`
- `src/core/layer/registry.ts`
- `src/engines/adjust/color.ts`
- `src/engines/adjust/model.ts`
- `src/engines/file/project/codec.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/engines/render/compositor.ts`
- `src/engines/styles/fills.ts`
- `src/engines/styles/model.ts`
- `src/engines/styles/shading.ts`
- `src/engines/vector/bezier.ts`
- `src/i18n/messages.ts`
- `src/services/brush.ts`
- `src/workspace/adjust/Editor.tsx`
- `src/workspace/extract/Library.tsx`
- `src/workspace/panels/layers/Panel.tsx`
- `src/workspace/panels/styles/Advanced.tsx`
- `src/workspace/panels/styles/Editor.tsx`
- `src/workspace/tools/Toolbar.tsx`

## 4. 지원 유형

Linear, Radial, Angular, Conic, Reflected, Diamond, Square, Elliptical, Polygon, Spiral, Star, Wave, Noise, Freeform, Mesh를 렌더링한다. Angular와 Conic은 공유하는 극각 계산을 사용한다. [기하와 합성](GRADIENT_ENGINE.md)에 공식을 기록했다.

## 5. 보간 알고리즘

신규 기본값은 OKLab과 Premultiplied다. sRGB, Linear RGB, Display P3, Lab, LCH, OKLab, OKLCH, HSL, HSV와 네 가지 색상각 경로를 제공한다. 중간점 다음에 구간별 easing과 평활화를 적용한다. 색상 알파와 별도 불투명도 곡선을 곱한다. [색상 계산과 보간](GRADIENT_INTERPOLATION.md)에 세부 규칙이 있다.

## 6. 자유형 편집

점과 직선·3차 Bézier 경로를 함께 배치한다. IDW, Gaussian, RBF를 지원하고 곡선을 평탄화해 누적 길이와 거리를 구한다. Chrome에서 경로 추가, 이동과 제어점 조작, 실제 화소 출력을 확인했다. [자유형 구현](FREEFORM_GRADIENT.md)

## 7. 메시 편집

2–16행과 2–16열의 노드를 지원한다. 공유 곡선과 Coons 패치, de Casteljau 분할, 정점 색 혼합, 네 부분 표본으로 렌더링한다. Chrome에서 노드, 핸들, 행과 열을 바꾼 뒤 저장했다. [메시 구현](MESH_GRADIENT.md)

## 8. 프리셋

20개 분류와 171개 프리셋을 스키마로 검증했다. 각 분류는 8개 이상이며 64×36 RGBA 출력 171개가 모두 달랐다. [분류와 보관함](GRADIENT_LIBRARY.md)

## 9. 파일 형식

.bgradient와 .bgradientpack 및 원본 JSON은 v1 스키마를 보존한다. PNG는 전체 문서 크기 출력과 중앙행 추출을 지원한다. CSS와 SVG는 HEX 중심의 제한된 가져오기와 65개 표본 내보내기를 제공한다. GGR은 고정색 선형 RGB의 중앙 중간점만 지원한다. [상세 범위와 형식 출처](GRADIENT_FILE_FORMATS.md)

## 10. 색상 정확도

| 필수 검사 | 결과                                                                                                  |
| --------- | ----------------------------------------------------------------------------------------------------- |
| A         | 흑백 중앙의 8비트 sRGB 직접 보간 128, 선형 RGB 보간 후 188                                            |
| B         | 불투명 빨강 → 투명 검정의 80% 지점에서 RGB (255, 0, 0), 독립 페이드까지 적용한 알파 0.04              |
| C         | HSL 350° → 10° 최단 경로 중앙이 0°에서 0.00001° 이내, 긴 경로 중앙 180°                               |
| D         | 25% 중간점에서 0.5, 양 끝 0과 1                                                                       |
| E         | −1.25, −0.25, 0.25, 1.25에서 Repeat는 0.75, 0.75, 0.25, 0.25이고 Reflect는 0.75, 0.25, 0.25, 0.75     |
| F         | 구부린 공유 경계의 101개 위치·색 일치, 불투명 메시의 표본과 렌더링 버퍼에 투명 틈 없음                |
| G         | 15개 유형의 원본과 팩 복원, 단일 파일 RGBA 일치. 반투명 메시 프로젝트의 합성 RGBA와 프로덕션 PNG 일치 |

## 11–12. 성능과 메모리

단일 Playwright 작업자 실행에서 기본 선형 512², 1080p, 4K, 8K, 12000×8000 스트림은 각각 72, 174, 483, 1770, 4825 ms였다. 4K와 8K PNG 생성 및 재디코딩은 각각 546, 1961 ms였다. 96 MP는 블록 전송까지만 확인했다. 메인 JS 힙의 관찰 최고치는 64.9 MiB였다. 워커와 그래픽 메모리를 포함한 전체 사용량은 측정하지 않았다.

실제 편집기에서 포인터를 50회씩 이동해 선형 초당 68.1회, 10×10 메시 45.2회 갱신을 기록했다. 4개 작업자를 사용한 최종 병렬 회귀 실행에서는 각각 38.8, 29.7로 하락했다. 항상 60·30 FPS를 유지한다는 보장은 없다. [측정 조건](GRADIENT_PERFORMANCE.md)

## 13. 자동화 및 통합 검증

- `pnpm typecheck`, `pnpm lint`, `pnpm qa:audit` 통과. 669개 모듈, 소스 순환 0건, 양 언어 메시지 키 각 4304개다. 기존 Blending 패널 1건은 수동 검토 목록에 남는다.
- `pnpm test --maxWorkers=3`에서 58개 파일의 1459개 테스트 통과. 이 중 그라디언트 단위 검사는 72개다.
- Chrome의 선택 회귀 86개 통과. gradient, extract, palette, harmony, chroma, brush, master, selection, adjustment, filter, smart, channels, luminosity, composite, clipping, projects, integration, workflows 계열을 실행했다. 별도로 gradient와 master50의 13개를 단일 작업자에서 재실행했다. 이 수치는 합산하지 않는다.
- 요구 사례 01–35는 수치·형태·시드·곡선·메시 단위 검사와 실제 포인터 조작으로, 36–48은 문서·보관함 통합으로, 49–56은 가져오기·내보내기·저장·이력으로 확인했다. 57–60은 이전 패키지와 출력 비교, 언어 전환, 크기별 렌더링과 빌드로 확인했다.
- 편집기 1280×720, 1366×768, 1920×1080, 2560×1440과 DPR 1.5에서 확인했다. 영·한 전환과 끝점 좌표 오차 2 CSS px 미만, 패널 가로 넘침을 검사했다.
- `pnpm build`와 `pnpm package:web` 통과. 로컬 ZIP은 126개 파일, 5,579,880바이트다. 054에도 존재한 Vite formats ↔ geometry 청크 경고, 500 kB 초과 청크와 Zod 주석 경고가 남는다.
- 이전 ZIP과 새 ZIP에서 054 North Cape를 열어 내보낸 PNG는 629,268바이트로 동일했다. 054 팔레트에서 메시를 만들고 노드 알파를 65%, 레이어 불투명도를 55%로 조절했다. 7,791,666바이트 프로젝트의 정의와 문서 견본이 일치했다. 저장 전후 PNG는 각각 572,513바이트로 동일했고 다시 열어 Freeform으로 편집했다.

## 14. 발견한 문제와 수정

- 점과 중간점에 적용되던 전역 버튼 최소 높이를 제거하고 보관함 이름의 잘림을 수정했다.
- 이동 중 저해상도 표본과 최종 표본을 분리하고 준비 표시를 추가했다. 실행 취소 후 전체 설정이 일치했다. 반투명 미리보기 읽기 차이는 RGB 최대 1, 알파 0으로 관찰됐다.
- 첫 프로덕션 검증에서 반투명 메시의 재개방 후 PNG가 달라졌다. 처음 적용할 때 프로젝트와 같은 PNG 자산을 생성해 같은 방식으로 디코딩하도록 수정했다. 픽셀 단위 회귀를 추가하고 배포 ZIP에서도 다시 검증했다.
- 프리셋 팩 수량 검사는 가져온 사본도 사용자 보관함에 추가되는 정책을 반영했다. 팔레트 입력은 깊은 복사로 원본과 분리했다.

## 15–16. 미완성 기능과 제한

공간 혼합은 전용 OKLab 규칙을 쓴다. 자유형 경로 색은 양 끝에서 지정한다. 여러 벡터 부분 경로의 실시간 추적, GPU 가속, 모든 모드의 국소 화소 갱신은 지원하지 않는다. Blue Noise는 고주파 근사, Error Diffusion은 순차 버퍼용이다. Map은 1차원 곡선을 사용한다. Quick Mask는 선택을 통해 연계한다. 필터 스택 마스크, 벡터 Path, 문서 고정 변형의 모든 조합을 따로 검증하지 않았다.

전용 편집 캔버스에서 조작하며 메인 뷰포트 위에 직접 핸들을 그리지 않는다. 일부 고급 제어 이름과 오류는 영어다. Layer, Object, Normalized는 일반 채우기에서 같은 로컬 사각형을 공유한다. 출력은 sRGB 8비트이고 문서 한 변은 최대 8192다. 세부 제한은 [알려진 문제](KNOWN_ISSUES.md)에 기록했다.

## 17–18. 실행과 사용

Node 22.13 이상에서 `pnpm install --frozen-lockfile`, `pnpm dev`로 실행한다. ZIP 사용 시 압축을 풀고 app 폴더가 보이는 위치에서 `python -m http.server 4173 --bind 127.0.0.1 --directory app`을 실행해 로컬 4173 포트를 연다.

문서를 열고 G를 누른다. 가운데 축이나 오른쪽 노드를 조절하고 Apply를 누른다. 재편집은 레이어 썸네일을 두 번 클릭한다. Generate에서 이미지와 팔레트, Library에서 보관함, Files에서 파일을 관리한다. [사용 안내](GRADIENT_EDITOR.md)

## 19. 다음 단계 준비

[056 준비 문서](PHASE_056_PREPARATION.md)에 글로벌 색상, 토큰 ID, 링크와 캐시 무효화, 이력과 기존 문서 호환 조건을 정리했다. 현재 정의는 독립 값으로 저장된다.
