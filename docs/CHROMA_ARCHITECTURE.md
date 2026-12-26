# BARA CHROMA · 051 구조

## 059 · Scope Studio

문서 읽기 및 ROI는 services/scopes와 extract/source가 맡는다. core/chroma/scopes는 신호 변환, 가중 집계와 워커, workspace/scopes는 모니터·내보내기를 담당한다. 자세한 내용은 [입력 계약](SCOPE_SIGNAL_PROCESSING.md)을 참조한다.

## 058 · LUT Studio

src/core/chroma/lut의 표 정의와 CPU 표본기는 UI 및 파일 표현과 분리된다. 네이티브와 프로젝트에는 Float32 리틀엔디언으로 저장하고 공통 조정 레이어 경로가 마스크와 혼합을 담당한다. WebGL2, WebGPU는 가능한 경우 축소 미리보기에 사용한다. 057 색상 함수는 [변환 규칙](LUT_BAKING.md)을 거쳐 표로 변환한다. [059 준비](PHASE_059_PREPARATION.md)는 표본의 신호 단계를 정의한다.

## 057 · Color Studio

색보정의 순수 함수와 버전 계약은 src/core/chroma/grade에 있다. 조정 레이어에서 512픽셀 타일을 처리하고 Studio는 취소 가능한 작업자에서 축소 합성을 계산한다. UI와 파일 저장은 색상 계산과 분리된다. [처리 순서](COLOR_GRADING_PIPELINE.md)와 [LUT 분리 기준](PHASE_058_PREPARATION.md)을 참조한다.

## 056 · Theme Studio

문서의 themeBook은 토큰, 테마, 공유 그라디언트와 참조를 저장한다. Resolver와 Index가 계산한 결과를 기존 레이어 필드에 반영하고 실제 그라디언트 채우기가 변경되면 작업자에서 비트맵을 재생성한다. 미리보기 임시 리소스는 종료 시 해제한다. 구조와 한계는 [글로벌 색상](GLOBAL_COLOR.md), [그래프](TOKEN_DEPENDENCY_GRAPH.md), [상속](THEME_INHERITANCE.md)에 정리했다.

## 055 · Gradient Editor

`core/chroma/gradient`의 정의와 샘플러는 051 색 변환과 052 조화, 053 팔레트, 054 분석기의 결과를 받는다. 정의는 불변 스냅샷이다. 편집기가 객체를 교체하면 룩업 테이블과 메시 캐시는 영향을 받는 참조만 무효화한다. 새 정의는 기존 조정·스타일의 선택적 확장과 래스터 레이어의 편집 가능 필드에 연결된다.

편집 상태는 React, 열림과 전달값은 Zustand, 사용자 보관함은 IndexedDB, 프로젝트 보관함과 레이어 적용은 문서 명령에 속한다. 작업자가 계산을 마친 후 세션과 원본을 확인하고 문서를 교체한다. 구형 파일은 기존 샘플러를 유지한다. [구조](GRADIENT_ENGINE.md) · [보간](GRADIENT_INTERPOLATION.md)

## 054 · Image Color Analyzer

- source는 문서 렌더러와 기존 파일 검사·디코더를 사용한다. runner는 작업별 워커를 생성해 새로 할당한 최대 128행의 복사본을 보내고 응답 후 다음 띠를 읽는다. 중단·오류·성공 시 워커를 종료하고 소유한 비트맵을 닫는다.
- settings, sampling, engine, cluster는 051 계산을 공유한다. map은 Color Range의 경계 함수를 쓰며 축소 미리보기와 문서 좌표 계산을 구분한다. interpret와 report는 배색·팔레트와 보고서로 연결한다.
- 캐시는 버전, 입력 ID와 수정 상태, 레이어 집합, 영역·마스크와 설정을 키로 최대 5건을 보관한다. 문서 상태 변경 또는 모달 종료 시 비운다. 비동기 요청은 작업 순번과 워커 ID로 구별한다. 원본을 제외한 기록은 별도 키 bara.analysis.1에 둔다. 053의 팔레트 및 프로젝트 스키마는 그대로 사용한다.
- [사용](IMAGE_COLOR_ANALYSIS.md) · [추출](COLOR_EXTRACTION.md) · [군집](COLOR_CLUSTERING.md) · [특성](COLOR_FINGERPRINT.md) · [측정](COLOR_ANALYSIS_PERFORMANCE.md)

## 053 · Color Library

The [palette engine](../src/core/chroma/palette) keeps floating-point color identity, nested groups and stable IDs separate from views. User snapshots use revision-checked IndexedDB transactions. Project palettes go through the existing document command and native codec. Read-only collections and role-based scene rendering share the 051 and 052 math. Comparisons move to a cancellable worker above 299 candidates. The grid renders visible rows and overscan. [Storage and workflow](COLOR_LIBRARY.md) describes the persistence boundaries.

## PHASE 052 · Harmony

[src/core/chroma/harmony](../src/core/chroma/harmony) owns versioned settings, geometry, protected channel edits, the local timeline, contrast and vision simulation, deterministic suggestions, presets, exports and immutable recoloring. [Harmony Studio](../src/workspace/harmony/Studio.tsx) uses the existing Chroma editor and library. A dedicated worker generates fixed wheel rasters with a bounded gamut table. SVG and DOM controls render independently. Only explicit application creates a document command. The optional harmonyV1 feature carries raw values and IDs. See [Color Harmony](COLOR_HARMONY.md).

BARA CANVAS의 색상 연산은 src/core/chroma에 두고 React 입력은 src/workspace/chroma로 분리한다. TypeScript, Zustand, Vite, Canvas 2D, Worker, Vitest, Playwright를 사용한다. 이 경로에서 GPU나 새 외부 의존성을 요구하지 않는다.

| 모듈                 | 역할                                                                             |
| -------------------- | -------------------------------------------------------------------------------- |
| transfer             | 부호 보존 sRGB 디코딩과 인코딩, 256항목 Float64 전달표, 휘도와 명도              |
| math                 | 확장 sRGB 원색, 모델별 좌표와 RGB 공간 구분, 백색점·행렬·변환·매핑               |
| mix                  | 색차, 색조 경로, 두 색상과 다중 정지점 보간                                      |
| text                 | 형식별 출력과 허용된 토큰의 파싱. JSON은 모델·공간·값·알파 검증                  |
| sample, config       | 최대 101×101 문서 영역을 요청하고 합성 전후와 채널, 투명도, 평균 정책을 구분     |
| profile              | 프로젝트의 선택적 chromaV1 데이터, 합성 결과에 적용되는 전달 함수와 측정점       |
| batch, chroma.worker | Float32 순환 시험, 128행씩 전송하는 휘도 또는 데이터 R 히스토그램                |
| stores/chroma        | 브라우저 저장소 bara.chroma.1과 메모리 전용 UI 상태 분리                         |
| workspace/chroma     | 필드, 입력, 견본, 스포이트, 분석 및 문서 설정. 드래그로 편집 중인 값은 로컬 초안 |

## 이전 계산 계통

- 013~015 혼합과 레이어 스타일은 비선형 합성 및 효과 버전을 유지했다. 원래의 8비트 정지점과 알파 해석은 자동 변환하지 않는다. 새 도형과 그레이디언트는 적용 시 픽셀로 확정된다.
- 024와 026은 D65 근사 행렬 Lab과 기존 CIE76·CIEDE2000 기준을 유지한다. 새 선택 지표는 OKLab 거리 ×100이다. 마술봉은 별도 임곗값, 색상 범위는 편집 중 공간별 퍼지 값과 독립적인 반경 환산을 쓴다. 붓의 HEX와 퍼센트 알파는 적용 시에만 양자화한다. 마스크 전용 무채색과 저장된 잉크는 계속 구분한다.
- 031~034의 전경·배경과 D·X, 038의 색상 표본 및 구형 0~255 HSV 경로를 확인했다. 045의 노출·그레이디언트와 046의 필터에 공통 전달표를 연결하고 기존 연산 순서와 버전은 유지했다. 채널별 곡선, HSL 보정, 알파 가중 블러, 재표본화는 각 작업의 고유 정책을 따른다.
- 047의 채널·패킹·데이터 PNG는 CHROMA 색상 변환을 거치지 않는다. 048의 relative는 디코딩한 RGB의 0.2126, 0.7152, 0.0722 가중합이다. luma는 인코딩된 성분의 가중합, lightness는 최솟값과 최댓값의 평균, perceptual은 상대 휘도를 다시 인코딩한 값이다. 049의 매칭과 융합 가중치도 같은 계수를 공유한다.
- 050 프로젝트에 chroma가 없으면 변환을 생략한다. 색상 공간과 점을 쓴 문서는 document.json 및 필수 기능 chromaV1로 식별한다. 입력 파일과 레이어 리소스를 직접 덮어쓰지 않는다. Command의 이전·이후 상태와 렌더 캐시 무효화에 참여한다. 기존 레이어별 색상 인자는 기존 스키마와 처리 버전을 유지한다.

## 실행 경계

색상 필드는 고정 축, 좌표 공간, 정밀도, 경고 상태가 바뀔 때 갱신하며 픽셀 선택은 좌표로 역산한다. 해칭은 미리보기 안에서만 그린다. 히스토그램은 탭 세션, 문서 ID, 상태 키와 리비전을 검사하고 Worker를 종료한다. 창 닫기 및 작업 변경 시 진행 중인 결과를 버린다. 모니터 자체의 색상 보정은 수행하지 않는다.
