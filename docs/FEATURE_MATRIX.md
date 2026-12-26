# BARA CANVAS 기능 검증표 · 5.9.0-alpha

## 059 · Scope Studio

- COMPLETE · SDR 신호 계산과 Scope Studio, 데이터 기반 파형·색차·히스토그램·색도, 선택·마스크 연결과 보고서.
- PARTIAL · 실시간 성능, GPU 범위, 원본 단계 및 일부 전문 용어 번역. HDR은 FOUNDATION ONLY다. [059 보고서](PHASE_059_REPORT.md) 참고.

## 058 · LUT Studio

- COMPLETE · CPU 기반 표본기, 최근접·삼선형·사면체 보간, 강도, 셰이퍼, 스택, 비교, 네이티브 파일과 프로젝트 재편집, 138개 창작용 LUT.
- PARTIAL · 외부 형식 하위 집합, 기술 변환 공간, GPU 적용 범위, 추정과 광색역 정밀도, 일부 화면 번역. [058 보고서](PHASE_058_REPORT.md) 참고.

## 057 · Color Studio

- COMPLETE · 기본 보정, 휠 8개, RGB 및 지각적 곡선, 마스크 기반 부분 보정, 스택과 버전, 83개 룩 및 전용 파일.
- PARTIAL · 정밀도, 매칭 입력, 매트·공간 효과, 대형 미리보기 목표, 세부 조작 및 번역. [057 보고서](PHASE_057_REPORT.md)에 검증한 범위를 기록했다.

## 056 · Theme Studio

- COMPLETE · 연결과 해제, 별칭과 파생색, 75개 테마, 비파괴 색상 교체, 문서 저장 및 이력.
- PARTIAL · 개체별 지원, 외부 파일, 전용 템플릿, 대규모 미리보기와 현지화.
- FOUNDATION ONLY · 아트보드별 범위. [검사 결과](PHASE_056_REPORT.md) 참조.

## 055 · Gradient Editor

| 상태     | 기능                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------- |
| COMPLETE | 15개 유형 렌더링, OKLab 기본 보간, 독립 알파, 중간점과 9개 easing, 5개 확장 방식                                 |
| COMPLETE | 캔버스 편집, 노드와 핸들, 채우기 재편집, 래스터화, 맵, 오버레이, 획, 레이어 마스크와 선택 영역                   |
| COMPLETE | 팔레트·조화·이미지 생성, 171개 견본, IndexedDB와 문서 보관함, 원본·팩, PNG                                       |
| PARTIAL  | 자유형 경로 중간색, 메시의 변경 영역 갱신, 복수 경로 추적, 객체별 좌표 차이, 교환 형식, 전체 UI 번역과 속도 목표 |
| NOT RUN  | 외부 응용 프로그램 호환성, 장시간 메모리 검사와 GPU 장애 복구                                                    |

[055 보고서](PHASE_055_REPORT.md) · [사용법](GRADIENT_EDITOR.md)

## 054 · Image Color Analyzer

| 상태     | 범위                                                                                                           |
| -------- | -------------------------------------------------------------------------------------------------------------- |
| COMPLETE | 현재 문서·레이어·선택·마스크·파일 분석, 3종 군집과 자동 선택, 가중 면적 통계, 위치 지도, 선택 생성과 실행 취소 |
| COMPLETE | 지문과 색상 비교, 052·053 연결, 팔레트 및 프로젝트 저장, 순차 처리, 로컬 요약 기록, JSON·CSV·PNG·SVG           |
| PARTIAL  | 기존 디코더의 지원 범위, 8비트 sRGB, 유한 캐시, 수동 영역 지정 프리셋, 보고서 텍스트 길이, 일부 영어 기술 용어 |
| NOT RUN  | 모든 외부 포맷 변종, 실제 OS 메모리·저장소 고갈 및 모든 브라우저 조합                                          |

[054 검증 결과](PHASE_054_REPORT.md)

## 053 · Palette & Library

| Feature                                      | Status   | Scope                                                                                      |
| -------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| Color Library, collection search and preview | COMPLETE | 116 palettes and 784 swatches. Indexed search, comparison, nested groups and virtual views |
| Persistence                                  | COMPLETE | User IndexedDB with undo, independent project copies and palettesV1                        |
| Format exchange                              | PARTIAL  | Native, CSS, GPL, CSV, cards and developer outputs. ASE RGB output and subset import       |
| Dock and editing targets                     | PARTIAL  | Resizable studio and dock entry. Existing solid stroke and overlay styles                  |

## 052 · Harmony Studio

| Feature                                                        | Status          | Coverage                                                                                                              |
| -------------------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| Interactive wheel, constraints, roles, rules, presets, exports | COMPLETE        | 5 models, 13 rule entries, 48 defaults, 2–16 handles                                                                  |
| Analysis and simulation                                        | COMPLETE        | sRGB8 contrast, alternate candidates, six preview modes                                                               |
| Document recolor                                               | PARTIAL         | Selected style colors, background, supported adjustments, masked gradient map. No editable glyph or shape paint model |
| Workspace                                                      | PARTIAL         | Responsive modal, compact, resizable and expanded views. No persistent dock placement                                 |
| External interchange                                           | FOUNDATION ONLY | Versioned JSON proposal                                                                                               |

## 051 · BARA CHROMA

[기능 및 검증](PHASE_051_REPORT.md) · [수학적 정확도](COLOR_ACCURACY_REPORT.md) · [구조](CHROMA_ARCHITECTURE.md) · [사용 범위](COLOR_MANAGEMENT.md)

## 050 · 현재 판정

[전체 기능별 원장](PHASE_050_MASTER_AUDIT.md) · [100개 검사 및 10개 시나리오](QA_TEST_REPORT.md) · [이슈](KNOWN_ISSUES.md)

COMPLETE 462 · PARTIAL 42 · FOUNDATION ONLY 2 · UI ONLY 0 · MISSING 7 · FAIL 0 · NOT RUN 1 · BLOCKED 3 · 총 517개. 아래 049 이전 표는 각 시점의 기록이다. 현재 펜, 마스크 농도와 페더는 동작한다. 문자·도형·그레이디언트는 픽셀 레이어로 출력한다.

| 단계 | 영역              | 전체 | COMPLETE | PARTIAL | 기반 | 미구현 | 미실행 | 차단 |
| ---- | ----------------- | ---: | -------: | ------: | ---: | -----: | -----: | ---: |
| 001  | 워크스페이스 기초 |   14 |       11 |       3 |    0 |      0 |      0 |    0 |
| 002  | 네이티브 문서     |   11 |       11 |       0 |    0 |      0 |      0 |    0 |
| 003  | 렌더링            |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 004  | 레이어            |   11 |       11 |       0 |    0 |      0 |      0 |    0 |
| 005  | 이력              |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 006  | 도킹과 환경       |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 007  | 이동과 변형       |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 008  | 이미지와 캔버스   |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 009  | 입출력            |   18 |        7 |       8 |    0 |      2 |      1 |    0 |
| 010  | 1차 통합          |    5 |        3 |       2 |    0 |      0 |      0 |    0 |
| 011  | 고급 레이어       |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 012  | 링크와 클리핑     |    7 |        6 |       1 |    0 |      0 |      0 |    0 |
| 013  | 혼합              |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 014  | 스타일            |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 015  | 입체 효과         |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 016  | 스마트 오브젝트   |    8 |        7 |       1 |    0 |      0 |      0 |    0 |
| 017  | 클립보드          |    9 |        8 |       1 |    0 |      0 |      0 |    0 |
| 018  | 좌표와 격자       |    5 |        5 |       0 |    0 |      0 |      0 |    0 |
| 019  | 정렬              |    4 |        4 |       0 |    0 |      0 |      0 |    0 |
| 020  | 2차 통합          |    5 |        5 |       0 |    0 |      0 |      0 |    0 |
| 021  | 선택              |   14 |       13 |       0 |    0 |      1 |      0 |    0 |
| 022  | 올가미            |    5 |        5 |       0 |    0 |      0 |      0 |    0 |
| 023  | 자석 올가미       |    5 |        5 |       0 |    0 |      0 |      0 |    0 |
| 024  | 마술봉            |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 025  | 빠른 선택         |    4 |        4 |       0 |    0 |      0 |      0 |    0 |
| 026  | 색상 범위         |    7 |        7 |       0 |    0 |      0 |      0 |    0 |
| 027  | 선택 변경         |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 028  | 선택 및 마스크    |   12 |       12 |       0 |    0 |      0 |      0 |    0 |
| 029  | 알파 매팅         |    7 |        5 |       2 |    0 |      0 |      0 |    0 |
| 030  | 선택 통합         |    6 |        6 |       0 |    0 |      0 |      0 |    0 |
| 031  | 브러시            |   20 |       20 |       0 |    0 |      0 |      0 |    0 |
| 032  | 연필과 지우개     |   14 |       14 |       0 |    0 |      0 |      0 |    0 |
| 033  | 필압              |   18 |       16 |       0 |    0 |      0 |      0 |    2 |
| 034  | 브러시 라이브러리 |   20 |       17 |       0 |    0 |      3 |      0 |    0 |
| 035  | 복제 도장         |   13 |       12 |       1 |    0 |      0 |      0 |    0 |
| 036  | 복원              |   10 |        9 |       1 |    0 |      0 |      0 |    0 |
| 037  | 패치              |   15 |       13 |       2 |    0 |      0 |      0 |    0 |
| 038  | 명암과 채도       |   11 |       11 |       0 |    0 |      0 |      0 |    0 |
| 039  | 국소 필터         |   21 |       19 |       1 |    0 |      1 |      0 |    0 |
| 040  | 그리기 통합       |    4 |        1 |       3 |    0 |      0 |      0 |    0 |
| 041  | 래스터 마스크     |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 042  | 고급 마스크       |    8 |        8 |       0 |    0 |      0 |      0 |    0 |
| 043  | 패스              |    8 |        7 |       0 |    1 |      0 |      0 |    0 |
| 044  | 그룹과 클리핑     |    7 |        6 |       0 |    1 |      0 |      0 |    0 |
| 045  | 조정              |   18 |       18 |       0 |    0 |      0 |      0 |    0 |
| 046  | 스마트 필터       |   27 |       23 |       3 |    0 |      0 |      0 |    1 |
| 047  | 채널과 텍스처     |   28 |       28 |       0 |    0 |      0 |      0 |    0 |
| 048  | 광도              |   11 |        9 |       2 |    0 |      0 |      0 |    0 |
| 049  | 합성              |   16 |        5 |      11 |    0 |      0 |      0 |    0 |

UI ONLY와 FAIL은 각 단계에서 0건이다. 분모는 과거 표를 더한 수가 아니다.

## 049 · Composite Studio

- COMPLETE · Local session editing, original snapshots, masks, native restore, six modes, three projections, alignment controls, editable group or flattened output and 30 presets.
- PARTIAL · Feature registration, pairwise seams, depth, texture and motion estimation have scene and memory limits. [Tests and status](PHASE_049_REPORT.md)

## 048 · Luminosity and exposure

- COMPLETE · 9 luminance inputs, H/S/M 1–6, 11 zones, weighted histograms, range and curve editors, clipping preview, alpha and selection output, layer, adjustment and filter masks.
- PARTIAL · Live updates use independent channels and earlier sources. Three-exposure blending supports translation and manual ghost protection. [Coverage](PHASE_048_REPORT.md)

## 047 · [채널 및 텍스처 패킹](PHASE_047_REPORT.md)

- COMPLETE · RGB 및 독립 채널 편집, 선택·마스크 변환, 채널 연산, 이미지 적용, 8비트 데이터 PNG 왕복, 24개 프리셋, 프로젝트 재편집.
- COMPLETE · ORM·ARM·RMA·MRA·Mask Map·사용자 정의 RGBA, 노멀맵 변환, WebGL 2 모델과 조명 각각 5종, 재질 ZIP 및 제안 명세서 출력.
- PARTIAL · 큰 파일은 메모리 예산을 적용한다. 일반 이미지 경로에서는 투명 픽셀의 RGB가 달라질 수 있다. 브러시와 연산은 별도 편집 창에서 실행한다.
- BLOCKED · 10,000px 문서와 고정밀 데이터 출력. NOT RUN · BARA ENGINE 로더 실행.

## 046 · [스마트 필터](PHASE_046_REPORT.md)

- COMPLETE · 필터 22종 실행, 프리셋 30개, 필터 순서·복사·마스크·비교, 실행 취소 및 저장 후 재편집.
- PARTIAL · 렌즈 흐림, 고급 선명 효과, 유화 등은 근사 기법을 사용한다. 격리 그룹만 지원하며 큰 원본의 동기 재합성에는 지연이 있다.
- BLOCKED · 한 변 10,000px 문서와 독립 텍스트·도형·벡터 레이어 입력.

## 045 · [비파괴 조정 레이어](PHASE_045_REPORT.md)

| 기능                                | 상태     | 검증 범위                                   |
| ----------------------------------- | -------- | ------------------------------------------- |
| 조정 15종, 마스크, 클리핑, 저장     | COMPLETE | RGB/8 수학, 합성, 재열기                    |
| 비교, 프리셋, 히스토그램, 자동 보정 | COMPLETE | 분포 분석, 취소, 직접 편집                  |
| 고해상도                            | PARTIAL  | 8K까지 축소 화면과 원본 타일, 10K 크기 제한 |

## 044 · [클리핑 스택과 그룹 마스크](PHASE_044_REPORT.md)

| 항목                       | 검증 결과       | 범위                                                                              |
| -------------------------- | --------------- | --------------------------------------------------------------------------------- |
| 스택 편집                  | COMPLETE        | 생성·해제, 순서, 복제, 그룹 변환, 단일 실행 취소                                  |
| 콘텐츠 변형                | COMPLETE        | 이동, 맞춤, 채우기, 가운데 배치, 단일 이미지 크기 복원, 임시 외부 보기            |
| 클리핑 기준                | COMPLETE        | 래스터와 벡터 마스크, 다중 알파 유지, 그룹 기준 및 그룹 구성원                    |
| 통과·격리                  | COMPLETE        | Normal 그룹에서 자식 혼합과 마스크·불투명도, 배경 보존                            |
| 편집 가능한 문자·독립 도형 | FOUNDATION ONLY | 공통 커버리지 경로, 래스터 글자와 벡터 패스로 검증                                |
| 복구 및 규모               | PARTIAL         | 유효한 컨테이너의 끊어진 클리핑 분리, 8192px 한도, 8K 축소 화면 및 원본 타일 측정 |

## 043 · [벡터 마스크와 베지어 패스](PHASE_043_REPORT.md)

| 기능                                         | 판정     | 확인 범위                                                                   |
| -------------------------------------------- | -------- | --------------------------------------------------------------------------- |
| 펜, 곡률 펜, 직접 선택과 패스 선택           | COMPLETE | 마우스 입력, 곡선 분할, 핸들, 실행 취소, 9개 확대율과 4개 화면 배율         |
| 작업 패스 및 저장된 패스, 닫기와 복합 채우기 | COMPLETE | 열린 원본 유지, 두 채우기 규칙, 4종 영역 연산, 재편집                       |
| 벡터 마스크 및 이중 마스크                   | COMPLETE | 렌더링, 밀도, 페더, 활성화, 복사와 드롭, 선택, 래스터화, .bcanvas 및 PNG    |
| 구성 요소 병합과 윤곽 추적                   | PARTIAL  | 편집 가능한 선분 근사와 임계값 기반 경계 추출, 복잡한 교차와 연속 알파 제한 |
| 대형 문서와 원근 변형                        | PARTIAL  | 1만 앵커, 8K 커버리지 실측, 원근은 투영한 제어점으로 근사                   |
| 10000×10000 문서                             | BLOCKED  | 기존 한 변 8192px 제한 유지                                                 |

## 042 · [마스크 정밀 편집](PHASE_042_REPORT.md)

| 기능                           | 판정     | 검증 범위                                                                        |
| ------------------------------ | -------- | -------------------------------------------------------------------------------- |
| 밀도와 페더, 원본과 최종 선택  | COMPLETE | 0·50·85·100%, 0.5~1000px, 경계 오차, 원본 유지, 적용과 복원                      |
| 마스크만 변형, 좌표 역변환     | COMPLETE | 숫자, 드래그, 중심점, 반전, 비균일 확대 후 페인팅, 실행 취소                     |
| 복사, 복제, 붙여넣기, 이전     | COMPLETE | 세 배치 좌표, 원자적 이전, 마우스 드롭, 충돌 취소, 교체 후 양쪽 복구             |
| 그라데이션과 경계 다듬기, 비교 | COMPLETE | 5종 경사와 5종 혼합, 선택 가중치, 7개 보기, 분할, 세션 단위 실행 취소            |
| 사용자 프리셋                  | COMPLETE | 기본 12개, 저장과 재시작, 이름 변경, 복제, 삭제, 기본값 적용, 속성 복사와 복원   |
| 프로젝트와 PNG                 | COMPLETE | 합성 장면 5개 RGBA 비교, 마스크 ID와 행렬, 기존 형식 기본값                      |
| 대용량과 비동기 처리           | PARTIAL  | 4K·8K 희소 마스크, 취소, 연속 요청, 복구. 8192px 제한, 고밀도 장시간 부하 미측정 |

## 041 · 비파괴 레이어 마스크

4.1.0-alpha의 변경분이다. 아래 040 항목은 당시의 평가 기록이며 이번 표의 행을 중복 합산하지 않는다. [검증 보고서](PHASE_041_REPORT.md)와 [제한사항](KNOWN_ISSUES.md)을 함께 참조한다.

| ID      | 기능                                                       | 상태            | 검증 근거                                  |
| ------- | ---------------------------------------------------------- | --------------- | ------------------------------------------ |
| F041-01 | 모두 표시·숨김, 선택 영역 표시·숨김과 빈 선택              | COMPLETE        | masks.test, mask-scenes, mask-ui           |
| F041-02 | 원본 투명도 읽기, 숨긴 백업을 갖는 투명도 이전             | COMPLETE        | mask-scenes의 0·128·255 알파 및 실행 취소  |
| F041-03 | 흑백·회색, 별도 색상, 부분 선택, 브러시, 불투명도·플로우   | COMPLETE        | masks.test, mask-ui, master-selection      |
| F041-04 | 썸네일과 편집 대상, 마스크 속성, 우클릭 및 단축키          | COMPLETE        | mask-ui, integration-display               |
| F041-05 | 마스크 단독 보기와 오버레이, 출력 분리                     | COMPLETE        | mask-visual, mask-scenes                   |
| F041-06 | 전체·선택 반전, 단색 채우기와 초기화, 선택으로 읽기와 결합 | COMPLETE        | masks.test, mask-scenes, mask-load         |
| F041-07 | 활성화, 연결 변경, 독립 이동, 취소                         | COMPLETE        | mask-ui, masks.test                        |
| F041-08 | 래스터 적용과 삭제, 이력 및 저장·복원                      | COMPLETE        | mask-scenes, mask-ui, selection-engine     |
| F041-09 | 선택 및 마스크, 헤어 매팅과 최종 알파 처리                 | COMPLETE        | refine-output, refine-ui, matting-ui       |
| F041-10 | 그룹, 스마트, 보정 레이어와 다른 도구                      | PARTIAL         | 적용 및 삭제 제한. RGB 전용 도구는 차단    |
| F041-11 | 1080p·4K·8K 타일과 워커 취소                               | COMPLETE        | mask-load. 전체 밀도 및 장시간 부하는 별도 |
| F041-12 | 래스터 농도·페더 매개변수                                  | FOUNDATION ONLY | 도형용 필드 유지, 래스터 슬라이더 미노출   |
| F041-13 | 10000×10000 문서 편집                                      | BLOCKED         | MAX_SIDE 8192, 범위 밖 입력 거부           |
| F041-14 | 실제 태블릿과 macOS 키보드                                 | NOT RUN         | 시험 환경에 실기기 없음                    |

## 040 · 평가 원장

F 뒤 세 자리는 개발 단계, 마지막 두 자리는 해당 단계의 기능 번호다. 경로는 src 기준이다. 시험 묶음은 e2e의 .spec.ts, .test는 src/tests의 .test.ts를 가리킨다. 개인별 프로젝트와 하드웨어는 범위 밖이다. 독립 판정이 어려운 경우 관련 시험 묶음이 있어도 NOT RUN으로 적었다. [산정 기준](IMPLEMENTATION_AUDIT_040.md)과 [실행 기록](QA_4_0_0_ALPHA.md)을 참조한다. 아래 039 이하 표는 각 과거 버전의 기록이다.

| ID      | 기능                           | 코드                                    | UI                     | 증거                                                                                                  | 구현            | 검증           | 한계                                    |
| ------- | ------------------------------ | --------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------- | --------------- | -------------- | --------------------------------------- |
| F001-01 | 편집기 초기화                  | app/App, stores/workspace               | 시작 화면·탭           | editor,alpha,workspace                                                                                | COMPLETE        | PASS           | 데스크톱                                |
| F001-02 | 탭 전환                        | app/App, stores/workspace               | 시작 화면·탭           | editor,alpha,workspace                                                                                | COMPLETE        | PASS           | 데스크톱                                |
| F001-03 | 한영 전환                      | app/App, stores/workspace               | 시작 화면·탭           | editor,alpha,workspace                                                                                | COMPLETE        | PASS           | 데스크톱                                |
| F001-04 | 환경 설정 유지                 | app/App, stores/workspace               | 시작 화면·탭           | editor,alpha,workspace                                                                                | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F002-01 | 새 문서                        | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-02 | 프로젝트 열기                  | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-03 | 저장                           | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-04 | 다른 이름 저장                 | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-05 | 모두 저장                      | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-06 | 닫기 경고                      | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-07 | 저장 취소                      | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-08 | 변경 상태                      | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-09 | 복구 사본                      | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F002-10 | 새로고침 후 재편집             | engines/file/project, services/autosave | 파일                   | projects,milestone-recovery,master-workspace                                                          | COMPLETE        | PASS           | 확정 상태 기준                          |
| F003-01 | 문서 맞춤                      | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F003-02 | 확대                           | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F003-03 | 이동                           | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F003-04 | 좌표 투영                      | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F003-05 | 부분 렌더                      | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F003-06 | 캐시 해제                      | engines/render                          | 뷰포트                 | render,performance                                                                                    | COMPLETE        | PASS           | Canvas 2D                               |
| F004-01 | 투명 레이어                    | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-02 | 이름 변경                      | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-03 | 복제                           | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-04 | 위치 순서                      | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-05 | 가시성                         | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F004-06 | 잠금                           | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-07 | 그룹                           | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-08 | 병합                           | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F004-09 | 다중 선택                      | core/layer, core/commands               | 레이어                 | layers,layer-load                                                                                     | COMPLETE        | PASS           | 메모리 제한                             |
| F005-01 | Undo                           | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F005-02 | Redo                           | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F005-03 | 분기 폐기                      | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F005-04 | 저장 지점                      | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F005-05 | 이력 한도                      | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F005-06 | 상태 이동                      | core/history                            | 히스토리               | history,history-load,master-history                                                                   | COMPLETE        | PASS           | 세션 한정                               |
| F006-01 | 도킹                           | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | COMPLETE        | PASS           | 브라우저 선점 가능                      |
| F006-02 | 플로팅                         | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | COMPLETE        | PASS           | 브라우저 선점 가능                      |
| F006-03 | 패널 크기                      | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | COMPLETE        | PASS           | 브라우저 선점 가능                      |
| F006-04 | 탭 그룹                        | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | COMPLETE        | PASS           | 브라우저 선점 가능                      |
| F006-05 | 배치 저장                      | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | COMPLETE        | PASS           | 브라우저 선점 가능                      |
| F006-06 | 단축키 편집                    | workspace/layout                        | 창                     | workspace,milestone-display                                                                           | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F007-01 | 이동                           | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F007-02 | 회전                           | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F007-03 | 배율                           | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F007-04 | 반전                           | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F007-05 | 수치 입력                      | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F007-06 | 취소                           | engines/transform                       | 이동·자유 변형         | transform,smart-engine                                                                                | COMPLETE        | PASS           | 레이어 대상                             |
| F008-01 | 이미지 크기                    | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | COMPLETE        | PASS           | 출력 크기 제한                          |
| F008-02 | 캔버스 크기                    | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | COMPLETE        | PASS           | 출력 크기 제한                          |
| F008-03 | 앵커                           | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F008-04 | 자르기                         | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | COMPLETE        | PASS           | 출력 크기 제한                          |
| F008-05 | 재표본화                       | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | COMPLETE        | PASS           | 출력 크기 제한                          |
| F008-06 | 선택 재매핑                    | engines/image                           | 이미지·자르기          | image,selection-engine                                                                                | COMPLETE        | PASS           | 출력 크기 제한                          |
| F009-01 | PNG 읽기                       | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F009-02 | PNG 알파 출력                  | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F009-03 | JPEG 읽기                      | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F009-04 | JPEG 합성 출력                 | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F009-05 | 파일 오류                      | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F009-06 | 해상도 메타데이터              | engines/file                            | 열기·내보내기          | files,codecs,file-operations,metadata                                                                 | COMPLETE        | PASS           | 아래 형식표                             |
| F010-01 | 사진 편집 흐름                 | app, services                           | 파일·편집              | alpha-flows,alpha                                                                                     | COMPLETE        | PASS           | 합성 시료                               |
| F010-02 | 다층 합성                      | app, services                           | 파일·편집              | alpha-flows,alpha                                                                                     | COMPLETE        | PASS           | 합성 시료                               |
| F010-03 | 반복 세션                      | app, services                           | 파일·편집              | alpha-flows,alpha                                                                                     | COMPLETE        | PASS           | 합성 시료                               |
| F011-01 | 그룹 합성                      | services/advanced, core/layer           | 속성·컴프              | advanced,advanced-pixels                                                                              | COMPLETE        | PASS           | 픽셀 스냅샷 제외                        |
| F011-02 | 레이어 효과                    | services/advanced, core/layer           | 속성·컴프              | advanced,advanced-pixels                                                                              | COMPLETE        | PASS           | 픽셀 스냅샷 제외                        |
| F011-03 | 효과 순서                      | services/advanced, core/layer           | 속성·컴프              | advanced,advanced-pixels                                                                              | COMPLETE        | PASS           | 픽셀 스냅샷 제외                        |
| F011-04 | 컴프 복원                      | services/advanced, core/layer           | 속성·컴프              | advanced,advanced-pixels                                                                              | COMPLETE        | PASS           | 픽셀 스냅샷 제외                        |
| F012-01 | 연결 이동                      | core/layer, services/relationships      | 레이어 관계            | relationship,relationship-pixels                                                                      | COMPLETE        | PASS           | 중첩 제한                               |
| F012-02 | 연결 해제                      | core/layer, services/relationships      | 레이어 관계            | relationship,relationship-pixels                                                                      | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F012-03 | 클리핑 적용                    | core/layer, services/relationships      | 레이어 관계            | relationship,relationship-pixels                                                                      | COMPLETE        | PASS           | 중첩 제한                               |
| F012-04 | 클리핑 해제                    | core/layer, services/relationships      | 레이어 관계            | relationship,relationship-pixels                                                                      | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F012-05 | 기준 알파                      | core/layer, services/relationships      | 레이어 관계            | relationship,relationship-pixels                                                                      | COMPLETE        | PASS           | 중첩 제한                               |
| F013-01 | 혼합 모드                      | engines/blend                           | 혼합 옵션              | blend-ui,blend-pixels                                                                                 | COMPLETE        | PASS           | RGB 8비트                               |
| F013-02 | 채널별 범위                    | engines/blend                           | 혼합 옵션              | blend-ui,blend-pixels                                                                                 | COMPLETE        | PASS           | RGB 8비트                               |
| F013-03 | 분할 슬라이더                  | engines/blend                           | 혼합 옵션              | blend-ui,blend-pixels                                                                                 | COMPLETE        | PASS           | RGB 8비트                               |
| F013-04 | 색 분리                        | engines/blend                           | 혼합 옵션              | blend-ui,blend-pixels                                                                                 | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F013-05 | 불투명도                       | engines/blend                           | 혼합 옵션              | blend-ui,blend-pixels                                                                                 | COMPLETE        | PASS           | RGB 8비트                               |
| F014-01 | 색 오버레이                    | engines/styles                          | 레이어 스타일          | style-editor,style-pixels                                                                             | COMPLETE        | PASS           | 네이티브 프로젝트                       |
| F014-02 | 그림자                         | engines/styles                          | 레이어 스타일          | style-editor,style-pixels                                                                             | COMPLETE        | PASS           | 네이티브 프로젝트                       |
| F014-03 | 획                             | engines/styles                          | 레이어 스타일          | style-editor,style-pixels                                                                             | COMPLETE        | PASS           | 네이티브 프로젝트                       |
| F014-04 | 설정 미리보기                  | engines/styles                          | 레이어 스타일          | style-editor,style-pixels                                                                             | COMPLETE        | PASS           | 네이티브 프로젝트                       |
| F015-01 | 경사와 엠보스                  | engines/styles                          | 고급 효과              | shading,style-pixels                                                                                  | COMPLETE        | PASS           | 래스터 교환 시 평면화                   |
| F015-02 | 조명                           | engines/styles                          | 고급 효과              | shading,style-pixels                                                                                  | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F015-03 | 광선                           | engines/styles                          | 고급 효과              | shading,style-pixels                                                                                  | COMPLETE        | PASS           | 래스터 교환 시 평면화                   |
| F015-04 | 질감                           | engines/styles                          | 고급 효과              | shading,style-pixels                                                                                  | COMPLETE        | PASS           | 래스터 교환 시 평면화                   |
| F016-01 | 인스턴스                       | engines/smart, services/smart           | 스마트 편집            | smart-engine,smart-ui,milestone-recovery                                                              | COMPLETE        | PASS           | 포함 원본                               |
| F016-02 | 독립 복제                      | engines/smart, services/smart           | 스마트 편집            | smart-engine,smart-ui,milestone-recovery                                                              | COMPLETE        | PASS           | 포함 원본                               |
| F016-03 | 내용 편집                      | engines/smart, services/smart           | 스마트 편집            | smart-engine,smart-ui,milestone-recovery                                                              | COMPLETE        | PASS           | 포함 원본                               |
| F016-04 | 원본 교체                      | engines/smart, services/smart           | 스마트 편집            | smart-engine,smart-ui,milestone-recovery                                                              | COMPLETE        | PASS           | 포함 원본                               |
| F016-05 | 변형 보존                      | engines/smart, services/smart           | 스마트 편집            | smart-engine,smart-ui,milestone-recovery                                                              | COMPLETE        | PASS           | 포함 원본                               |
| F017-01 | 복사                           | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-02 | 잘라내기                       | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-03 | 붙여넣기                       | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-04 | 새 문서로 붙이기               | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-05 | 격자 복제                      | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-06 | 방사 복제                      | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F017-07 | 내부 기록                      | engines/clipboard, services/clipboard   | 편집                   | clipboard-ui,clipboard-engine                                                                         | COMPLETE        | PASS           | 내부 클립보드                           |
| F018-01 | 눈금자                         | engines/precision                       | 보기                   | precision-ui,precision-engine                                                                         | COMPLETE        | PASS           | 문서 단위                               |
| F018-02 | 안내선                         | engines/precision                       | 보기                   | precision-ui,precision-engine                                                                         | COMPLETE        | PASS           | 문서 단위                               |
| F018-03 | 격자                           | engines/precision                       | 보기                   | precision-ui,precision-engine                                                                         | COMPLETE        | PASS           | 문서 단위                               |
| F018-04 | 측정                           | engines/precision                       | 보기                   | precision-ui,precision-engine                                                                         | COMPLETE        | PASS           | 문서 단위                               |
| F019-01 | 중심 정렬                      | engines/alignment                       | 정렬                   | alignment-ui,alignment-engine                                                                         | COMPLETE        | PASS           | 레이어 경계                             |
| F019-02 | 간격 분배                      | engines/alignment                       | 정렬                   | alignment-ui,alignment-engine                                                                         | COMPLETE        | PASS           | 레이어 경계                             |
| F019-03 | 스마트 안내선                  | engines/alignment                       | 정렬                   | alignment-ui,alignment-engine                                                                         | COMPLETE        | PASS           | 레이어 경계                             |
| F019-04 | 스냅                           | engines/alignment                       | 정렬                   | alignment-ui,alignment-engine                                                                         | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F020-01 | 복합 문서                      | stores/workspace                        | 작업 공간              | milestone-design,milestone-recovery,milestone-display                                                 | COMPLETE        | PASS           | 합성 장면                               |
| F020-02 | 손상 복구 거부                 | stores/workspace                        | 작업 공간              | milestone-design,milestone-recovery,milestone-display                                                 | COMPLETE        | PASS           | 합성 장면                               |
| F020-03 | 저장 공간 오류 격리            | stores/workspace                        | 작업 공간              | milestone-design,milestone-recovery,milestone-display                                                 | COMPLETE        | PASS           | 합성 장면                               |
| F020-04 | 화면 축소                      | stores/workspace                        | 작업 공간              | milestone-design,milestone-recovery,milestone-display                                                 | COMPLETE        | PASS           | 합성 장면                               |
| F021-01 | 사각형                         | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-02 | 타원                           | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-03 | 행과 열                        | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-04 | 추가                           | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-05 | 빼기                           | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-06 | 교차                           | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-07 | 반전                           | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-08 | 이름 저장                      | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-09 | 불러오기                       | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F021-10 | 빠른 마스크 표시               | engines/selection                       | M·선택                 | selection-ui,selection-engine                                                                         | COMPLETE        | PASS           | 8비트                                   |
| F022-01 | 자유 올가미                    | engines/lasso                           | L                      | lasso-ui,lasso-design                                                                                 | COMPLETE        | PASS           | 경로 길이 제한                          |
| F022-02 | 다각형 올가미                  | engines/lasso                           | L                      | lasso-ui,lasso-design                                                                                 | COMPLETE        | PASS           | 경로 길이 제한                          |
| F022-03 | 혼합 경로                      | engines/lasso                           | L                      | lasso-ui,lasso-design                                                                                 | COMPLETE        | PASS           | 경로 길이 제한                          |
| F022-04 | 앵커 취소                      | engines/lasso                           | L                      | lasso-ui,lasso-design                                                                                 | COMPLETE        | PASS           | 경로 길이 제한                          |
| F023-01 | 경계 탐색                      | engines/magnetic                        | 자석 올가미            | magnetic-ui,magnetic-design                                                                           | COMPLETE        | PASS           | 저대비 주의                             |
| F023-02 | 수동 앵커                      | engines/magnetic                        | 자석 올가미            | magnetic-ui,magnetic-design                                                                           | COMPLETE        | PASS           | 저대비 주의                             |
| F023-03 | 경로 확정                      | engines/magnetic                        | 자석 올가미            | magnetic-ui,magnetic-design                                                                           | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F024-01 | 연속 탐색                      | engines/wand                            | W                      | wand-ui,wand-design                                                                                   | COMPLETE        | PASS           | 허용치 의존                             |
| F024-02 | 유사색 검색                    | engines/wand                            | W                      | wand-ui,wand-design                                                                                   | COMPLETE        | PASS           | 허용치 의존                             |
| F024-03 | 투명도 비교                    | engines/wand                            | W                      | wand-ui,wand-design                                                                                   | COMPLETE        | PASS           | 허용치 의존                             |
| F024-04 | 색 거리                        | engines/wand                            | W                      | wand-ui,wand-design                                                                                   | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F025-01 | 전경 획                        | engines/quick                           | 빠른 선택              | quick-ui,quick-design                                                                                 | COMPLETE        | PASS           | 국소 확장                               |
| F025-02 | 제거 획                        | engines/quick                           | 빠른 선택              | quick-ui,quick-design                                                                                 | COMPLETE        | PASS           | 국소 확장                               |
| F025-03 | 경계 기반 확장                 | engines/quick                           | 빠른 선택              | quick-ui,quick-design                                                                                 | COMPLETE        | PASS           | 국소 확장                               |
| F026-01 | 표본 선택                      | engines/range                           | 색상 범위              | range-ui,range-design                                                                                 | COMPLETE        | PASS           | 미리보기 축소                           |
| F026-02 | 범위 조절                      | engines/range                           | 색상 범위              | range-ui,range-design                                                                                 | COMPLETE        | PASS           | 미리보기 축소                           |
| F026-03 | 미리보기                       | engines/range                           | 색상 범위              | range-ui,range-design                                                                                 | COMPLETE        | PASS           | 미리보기 축소                           |
| F026-04 | 최종 마스크                    | engines/range                           | 색상 범위              | range-ui,range-design                                                                                 | COMPLETE        | PASS           | 미리보기 축소                           |
| F027-01 | 확장                           | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F027-02 | 축소                           | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F027-03 | 매끄럽게                       | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F027-04 | 페더                           | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F027-05 | 구멍 처리                      | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F027-06 | 경계                           | engines/modify                          | 선택 수정              | modify-ui,modify-design                                                                               | COMPLETE        | PASS           | 대반경 비용                             |
| F028-01 | 분할 보기                      | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-02 | 로컬 이력                      | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-03 | 선택 출력                      | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-04 | 레이어 마스크 출력             | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-05 | 결합                           | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-06 | 교체                           | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-07 | 반전                           | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-08 | 비활성화                       | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-09 | 삭제                           | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F028-10 | 선택으로 로드                  | services/refine, workspace/refine       | 선택 및 마스크         | refine-ui,refine-output,integration-history                                                           | COMPLETE        | PASS           | 출력별 제약                             |
| F029-01 | 트라이맵                       | engines/matting                         | 머리카락 다듬기        | matting-ui,matting-load                                                                               | COMPLETE        | PASS           | 표본 기반                               |
| F029-02 | 알파 추정                      | engines/matting                         | 머리카락 다듬기        | matting-ui,matting-load                                                                               | COMPLETE        | PASS           | 표본 기반                               |
| F029-03 | 색 복원                        | engines/matting                         | 머리카락 다듬기        | matting-ui,matting-load                                                                               | COMPLETE        | PASS           | 표본 기반                               |
| F029-04 | 비교                           | engines/matting                         | 머리카락 다듬기        | matting-ui,matting-load                                                                               | COMPLETE        | PASS           | 표본 기반                               |
| F030-01 | 분석 중 닫기                   | services/selection, services/refine     | 선택·문서              | integration-scenes,integration-display,integration-history                                            | COMPLETE        | PASS           | 합성 장면                               |
| F030-02 | 선택 문서 간 전송              | services/selection, services/refine     | 선택·문서              | integration-scenes,integration-display,integration-history                                            | COMPLETE        | PASS           | 합성 장면                               |
| F030-03 | 마스크 명령 직후 취소          | services/selection, services/refine     | 선택·문서              | integration-scenes,integration-display,integration-history                                            | COMPLETE        | PASS           | 합성 장면                               |
| F030-04 | 다국어 작업실                  | services/selection, services/refine     | 선택·문서              | integration-scenes,integration-display,integration-history                                            | COMPLETE        | PASS           | 합성 장면                               |
| F031-01 | 브러시 선택                    | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-02 | 한 점                          | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-03 | 드래그                         | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-04 | 크기                           | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-05 | 경도                           | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-06 | 불투명도                       | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-07 | 흐름                           | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-08 | 간격                           | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-09 | 타원 회전                      | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-10 | 입력 보간                      | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-11 | 알파 잠금                      | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-12 | 선택 제한                      | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-13 | 마스크 채색                    | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-14 | 획 취소                        | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-15 | 획 되돌리기                    | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-16 | 획 다시 실행                   | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-17 | 프로젝트 복원                  | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-18 | 전경색 채취                    | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F031-19 | 배경색 채취                    | engines/brush, services/brush           | B·브러시 설정          | brush-ui,brush-engine,brush-load,master-selection,master-history,master-picker,master.test,brush.test | COMPLETE        | PASS           | RGB 8비트                               |
| F032-01 | 1px 정밀도                     | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-02 | 사각 팁                        | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-03 | 대각선 연결                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-04 | 직선                           | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-05 | 자동 지우기                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-06 | 픽셀 격자                      | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-07 | 일반 지우개                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-08 | 연필 지우개                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-09 | 블록 지우개                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-10 | 배경 지우개                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-11 | 자동 지우개                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-12 | 색 보호                        | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | 구현 확인       | NOT RUN        | 관련 묶음 시험만 실행. 독립 판정 제외   |
| F032-13 | 마스크 지우기                  | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F032-14 | 마스크 복원                    | engines/brush, services/magicEraser     | Shift+B·E              | drawing-ui,drawing-safety,drawing-scenes,master-display,drawing.test                                  | COMPLETE        | PASS           | 문서 격자                               |
| F033-01 | 필압 정규화                    | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-02 | 필압 곡선                      | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-03 | 보정                           | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-04 | 최소 지름                      | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-05 | 기울기                         | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-06 | 회전                           | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-07 | 속도                           | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-08 | 방향                           | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-09 | 펜 지우개                      | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-10 | 병합 이벤트                    | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-11 | 시드 지터                      | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-12 | 지연 안정화                    | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-13 | 획 끝 보정                     | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-14 | 점 입력 크기                   | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-15 | 프로파일 저장                  | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F033-16 | 진단                           | engines/brush, stores/dynamics          | 타블렛·브러시 다이내믹 | dynamics-ui,dynamics-profile,dynamics-scenes,dynamics.test,master.test                                | COMPLETE        | PASS           | 합성 입력                               |
| F034-01 | 이미지 팁                      | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-02 | 선택 추출                      | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-03 | 질감                           | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-04 | 분산                           | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-05 | 이중 팁                        | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-06 | 색 변화                        | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-07 | 49종 실제 출력                 | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-08 | 검색                           | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-09 | 분류                           | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-10 | 사용자 사전 설정               | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-11 | 썸네일                         | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-12 | 단일 내보내기                  | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-13 | 단일 복원                      | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-14 | 팩 내보내기                    | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-15 | 팩 복원                        | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F034-16 | 필압 곡선 이식                 | engines/library, stores/library         | 브러시 라이브러리      | library-ui,library-load,master-library,master-scenes,library.test                                     | COMPLETE        | PASS           | 로컬 저장소                             |
| F035-01 | 원본 지정                      | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-02 | 슬롯                           | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-03 | 정렬                           | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-04 | 회전                           | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-05 | 배율                           | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-06 | 반전                           | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-07 | 샘플 범위                      | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-08 | 마스크 복제                    | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-09 | 새 레이어                      | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-10 | 문서 간 복제                   | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-11 | 닫힌 원본 무효화               | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F035-12 | 미리보기                       | engines/clone, services/clone           | S·복제 원본            | clone-ui,clone-scenes,clone-safety,master-workspace                                                   | COMPLETE        | PASS           | 닫힌 원본 재지정                        |
| F036-01 | 수동 복원                      | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-02 | 자동 스팟 복원                 | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-03 | 후보 탐색                      | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-04 | 경계 보정                      | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-05 | 새 레이어 출력                 | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-06 | 계산 취소                      | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-07 | 되돌리기                       | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F036-08 | 재열기                         | engines/healing, services/healing       | J·복원 설정            | healing-ui,healing-scenes,healing-load,master-history                                                 | COMPLETE        | PASS           | 국소 근사                               |
| F037-01 | 수동 이동                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-02 | 원본 변형                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-03 | 영역 보호                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-04 | 자동 탐색                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-05 | 질감 합성                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-06 | 채우기 취소                    | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-07 | 현재 레이어                    | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-08 | 새 레이어                      | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-09 | 복제본 알파 보존               | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-10 | 리터칭 레이어                  | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-11 | 마스크 출력                    | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F037-12 | 프로젝트 재열기                | engines/patch, services/patchOutput     | 패치·내용 인식 채우기  | patch-ui,patch-scenes,patch-materials,master-history                                                  | COMPLETE        | PASS           | ROI와 질감 한계                         |
| F038-01 | 닷지                           | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-02 | 번                             | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-03 | 스펀지 채도 증가               | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-04 | 채도 감소                      | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-05 | 명도 범위                      | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-06 | 톤 보호                        | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-07 | 중성 회색                      | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-08 | 편집 마스크                    | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-09 | 설정 재편집                    | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-10 | 전후 비교                      | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F038-11 | 경고·히스토그램                | engines/retouch, services/retouch       | O·리터칭 설정          | retouch-ui,retouch-scenes,retouch-project,retouch.test                                                | COMPLETE        | PASS           | 축소 통계                               |
| F039-01 | 가우시안                       | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-02 | 소프트                         | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-03 | 경계 보존                      | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-04 | 표면                           | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-05 | 방향 흐림                      | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-06 | 언샵                           | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-07 | 하이 패스                      | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-08 | 다중 대역                      | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-09 | 노이즈 보호                    | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-10 | 헤일로 억제                    | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-11 | 방향 스머지                    | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-12 | 색 채취                        | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-13 | 습윤                           | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-14 | 손가락 채색                    | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-15 | 이동 버퍼 폐기                 | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-16 | 정적 필터 마스크               | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-17 | 정적 필터 재편집               | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F039-18 | 경계·디테일 보기               | engines/local, services/local           | K·필터 설정            | filter-ui,filter-scenes,filter-load,filter.test,master-scenes                                         | COMPLETE        | PASS           | 큰 반경 근사                            |
| F009-07 | WebP                           | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-08 | AVIF                           | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-09 | BMP                            | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-10 | GIF                            | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-11 | TIFF                           | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-12 | ICO                            | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-13 | SVG 입력                       | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F009-14 | PSD 교환                       | engines/file                            | 파일 교환              | files,codecs                                                                                          | PARTIAL         | 부분 범위 PASS | 브라우저 또는 정적 래스터 범위          |
| F012-06 | 관계 전체 래스터화             | core/layer                              | 클리핑                 | relationship                                                                                          | PARTIAL         | 부분 범위 PASS | 중첩 그룹과 체인 제약                   |
| F017-08 | 운영체제 클립보드              | services/clipboard                      | 붙여넣기               | clipboard-ui                                                                                          | PARTIAL         | 부분 범위 PASS | 권한과 브라우저 의존                    |
| F029-05 | 반투명 경계 자동 분리          | engines/matting                         | 머리카락               | matting-ui                                                                                            | PARTIAL         | 부분 범위 PASS | 낮은 대비에서 수동 조정                 |
| F035-13 | 대형 복제 미리보기             | workspace/clone                         | 복제 원본              | clone-load                                                                                            | PARTIAL         | 부분 범위 PASS | 샘플 축소와 처리 비용                   |
| F036-09 | 대면적 실시간 복원             | engines/healing                         | 복원                   | healing-load                                                                                          | PARTIAL         | 부분 범위 PASS | 타일과 계산 예산                        |
| F037-13 | 초대형 원본 탐색               | engines/patch                           | 자동 채우기            | patch-load                                                                                            | PARTIAL         | 부분 범위 PASS | 국소 합성                               |
| F039-19 | 8K 대형 팁 실시간 처리         | engines/local                           | 필터                   | filter-load                                                                                           | PARTIAL         | 부분 범위 PASS | CPU 지연                                |
| F028-11 | 래스터 마스크 농도             | engines/clipboard/mask                  | 마스크                 | —                                                                                                     | FOUNDATION ONLY | NOT RUN        | 매개변수는 존재, 픽셀 마스크에는 미연결 |
| F028-12 | 래스터 마스크 페더             | engines/clipboard/mask                  | 마스크                 | —                                                                                                     | FOUNDATION ONLY | NOT RUN        | 매개변수는 존재, 픽셀 마스크에는 미연결 |
| F001-05 | 그레이디언트                   | workspace/tools/Toolbar                 | 도구 모음              | —                                                                                                     | UI ONLY         | NOT RUN        | 비활성·후속 범위                        |
| F001-06 | 펜                             | workspace/tools/Toolbar                 | 도구 모음              | —                                                                                                     | UI ONLY         | NOT RUN        | 비활성·후속 범위                        |
| F001-07 | 문자                           | workspace/tools/Toolbar                 | 도구 모음              | —                                                                                                     | UI ONLY         | NOT RUN        | 비활성·후속 범위                        |
| F001-08 | 도형                           | workspace/tools/Toolbar                 | 도구 모음              | —                                                                                                     | UI ONLY         | NOT RUN        | 비활성·후속 범위                        |
| F009-15 | SVG 저장                       | engines/file                            | 내보내기               | —                                                                                                     | MISSING         | NOT RUN        | 래스터 편집기                           |
| F009-16 | 편집 가능한 PSD 고급 효과 왕복 | engines/file                            | 내보내기               | —                                                                                                     | MISSING         | NOT RUN        | 래스터 편집기                           |
| F021-11 | Q 화면 직접 채색               | engines/selection                       | 빠른 마스크            | —                                                                                                     | MISSING         | NOT RUN        | 표시 전용                               |
| F034-17 | ABR                            | engines/library                         | 가져오기               | —                                                                                                     | MISSING         | NOT RUN        | 이미지 및 자체 형식                     |
| F034-18 | GBR                            | engines/library                         | 가져오기               | —                                                                                                     | MISSING         | NOT RUN        | 이미지 및 자체 형식                     |
| F034-19 | GIH                            | engines/library                         | 가져오기               | —                                                                                                     | MISSING         | NOT RUN        | 이미지 및 자체 형식                     |
| F039-20 | 스머지 획 매개변수 재편집      | engines/local                           | 스머지                 | —                                                                                                     | MISSING         | NOT RUN        | 확정 픽셀만 저장                        |
| F033-17 | 실기기 펜 입력                 | engines/brush/input                     | 타블렛                 | —                                                                                                     | NOT RUN         | NOT RUN        | 물리 펜·드라이버 미시험                 |

## 039 · 국소 필터

| ID    | 경로와 UI                                                 | 상태     | 검증과 제한                                                                   |
| ----- | --------------------------------------------------------- | -------- | ----------------------------------------------------------------------------- |
| 039.1 | engines/local/convolution, filter · K 흐림                | COMPLETE | filter.test, filter-scenes. 5종, 자동 반경 36 초과 근사                       |
| 039.2 | engines/local/filter · 선명 효과                          | COMPLETE | 언샵, 하이 패스, 3반경, 명도, 노이즈와 테두리 차트                            |
| 039.3 | engines/local/smudge · 문지르기                           | COMPLETE | 방향, 습윤도, 채취, 색상 혼합, 손가락 채색. 팁 격자 512 한도                  |
| 039.4 | services/local, engines/retouch/render · 국소 필터 마스크 | PARTIAL  | retouch-project, filter-ui. 정적 2종 재편집, 마스크 3종. 스머지는 래스터 결과 |
| 039.5 | workspace/local, workspace/retouch · 필터 브러시 설정     | COMPLETE | filter-ui. 한영, 5개 화면, 전후·분할·경계·고주파                              |
| 039.6 | engines/brush · 필압과 대형 브러시                        | PARTIAL  | 합성 펜, filter-load. 실물 펜과 대형 실시간 보장 제외                         |

아래는 현재 버전의 판정이다. 표 아래의 과거 단계별 기록은 각 단계 당시의 결과다. COMPLETE는 명시한 범위에서 구현과 표본 검증을 마쳤다는 의미다. PARTIAL은 지원 범위가 제한된다. 경로는 src 기준, 시험은 e2e의 파일명 접두어 또는 Vitest 영역이다. [실행 결과와 환경](QA_3_0_0_ALPHA.md)을 함께 확인한다.

| 단계·기능                               | 상태     | 화면                                   | 처리 경로                                                    | 실행 근거                                 | 지원 경계와 남은 기능                                         |
| --------------------------------------- | -------- | -------------------------------------- | ------------------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------- |
| 001 편집기                              | COMPLETE | 시작, 탭, 환경 설정                    | app/App, stores/workspace                                    | editor, alpha                             | 데스크톱 브라우저, 한영                                       |
| 002 프로젝트                            | COMPLETE | 파일, 복구                             | engines/file/project, services/autosave                      | projects, milestone-recovery              | 확정 문서. 임시 보정 이력 제외                                |
| 003 렌더                                | COMPLETE | 뷰포트, 내비게이터                     | engines/render                                               | render, performance                       | Canvas 2D, 타일. GPU 전용 백엔드 미지원                       |
| 004 레이어                              | COMPLETE | 레이어 패널                            | core/layer, core/commands                                    | layers, layer-load                        | 계층과 잠금, 복제, 병합                                       |
| 005 이력                                | COMPLETE | 실행 취소, 다시 실행, 히스토리         | core/history/timeline                                        | history, integration-history              | 메모리 제한, 세션 한정                                        |
| 006 작업 공간                           | COMPLETE | 창, 패널, 키 설정                      | workspace/layout                                             | workspace, milestone-display              | 도킹과 단축키. OS 선점 가능                                   |
| 007 변형                                | COMPLETE | 이동, 자유 변형                        | engines/transform                                            | transform, smart-engine                   | 레이어 투영과 반전. 선택 윤곽과 내용 이동 구분                |
| 008 크기와 자르기                       | COMPLETE | 이미지, 자르기                         | engines/image/geometry                                       | image, selection-engine                   | 문서 좌표 및 선택 재매핑                                      |
| 009 파일 교환                           | PARTIAL  | 가져오기, 내보내기                     | engines/file/registry, output, pipeline                      | files, codecs, metadata                   | 아래 형식표 참조                                              |
| 010 통합                                | COMPLETE | 파일 및 편집 흐름                      | app, services                                                | alpha, alpha-flows                        | 웹 빌드 회귀                                                  |
| 011 고급 레이어                         | PARTIAL  | 속성, 그룹, 컴프                       | core/layer, services/advanced                                | advanced                                  | 조합·효과, 원본 픽셀 스냅샷 제외                              |
| 012 연결과 클리핑                       | PARTIAL  | 레이어 관계                            | core/layer/clipping, services/relationships                  | relationship                              | 그룹과 체인 래스터화에 제약                                   |
| 013 혼합                                | COMPLETE | 블렌딩 옵션                            | engines/blend                                                | blend                                     | 27모드 및 분리 범위, 8비트                                    |
| 014~015 스타일                          | COMPLETE | 레이어 스타일                          | engines/styles                                               | style, shading                            | 오버레이, 그림자, 광선, 획, 경사. 타사 형식에서는 고정 가능   |
| 016 스마트 오브젝트                     | PARTIAL  | 스마트 편집                            | engines/smart, services/smart                                | smart                                     | 포함 원본과 인스턴스, 직접 픽셀 쓰기 제한                     |
| 017 클립보드                            | PARTIAL  | 편집, 클립보드 기록                    | services/clipboard, engines/clipboard                        | clipboard, integration-history            | 넣기 위치, 새 문서, 내부 기록. OS 접근은 권한 필요            |
| 018~019 정밀 배치                       | COMPLETE | 보기, 정렬                             | engines/precision, alignment                                 | precision, alignment                      | 눈금자, 안내선, 스냅과 분배                                   |
| 020 통합                                | COMPLETE | 여러 문서와 화면                       | stores/workspace                                             | milestone                                 | 이전 단계 회귀                                                |
| 021 선택                                | COMPLETE | M, 선택 메뉴                           | engines/selection                                            | selection, integration                    | 사각형, 타원, 행, 열, 8비트 연산, 이름 저장                   |
| 021 빠른 마스크                         | PARTIAL  | Q                                      | engines/selection/display                                    | selection-ui                              | 오버레이. 일반 페인팅 없음                                    |
| 022 수동 올가미                         | COMPLETE | L 그룹                                 | engines/lasso                                                | lasso                                     | 자유, 다각형, 혼합. 경로 길이 제한                            |
| 023 자석 올가미                         | PARTIAL  | 올가미 그룹                            | engines/magnetic                                             | magnetic                                  | 국소 경로 탐색, 수동 앵커. 약한 경계 오인 가능                |
| 024 마술봉                              | COMPLETE | W 그룹, 선택 메뉴                      | engines/wand, color                                          | wand                                      | 연속 및 유사색, 투명도, RGB와 Lab                             |
| 025 빠른 선택                           | PARTIAL  | W 그룹                                 | engines/quick                                                | quick, integration-scenes                 | 획·색·경계 기반 확장. 국소 탐색 한계                          |
| 026 색상 범위                           | PARTIAL  | 선택 메뉴                              | engines/range                                                | range, integration-load                   | 샘플과 속성별 검색. 축소 미리보기와 최종 경계 차이 가능       |
| 027 수정                                | COMPLETE | 선택 수정, 매팅                        | engines/modify                                               | modify                                    | 팽창·수축, 형태학, 구멍, 페더, 색 번짐. 큰 회색조 반경이 느림 |
| 028 선택 및 마스크                      | COMPLETE | 선택 메뉴, 도구 옵션, 컨텍스트, 단축키 | workspace/refine, services/refine                            | refine, integration-display               | 로컬 이력과 7가지 출력                                        |
| 028~030 레이어 마스크                   | COMPLETE | 레이어 메뉴, 마스크 썸네일             | engines/refine/output, clipboard/mask                        | refine-output, integration-history        | 생성, 결합·교체, 불러오기, 반전, 사용 전환, 삭제, 직접 보정   |
| 029 알파 매팅                           | PARTIAL  | 머리카락 다듬기, 트라이맵, 비교        | engines/matting                                              | matting, integration-scenes               | 지역 표본 추정, 색 복원. 저대비·광학적 투명체는 수동 검토     |
| 030 통합                                | PARTIAL  | 선택·레이어·파일                       | services/selection, refine, engines/color/tasks              | integration 4파일                         | 합성 시나리오와 8K, 실사 정답 및 실장비 검증 제한             |
| 031 브러시                              | COMPLETE | B, 속성 패널, 레이어 및 마스크         | engines/brush, services/brush                                | brush, brush-ui, brush-engine, brush-load | RGB/8, 기존 레이어 범위, [측정 결과](PHASE_031_REPORT.md)     |
| 031 필압                                | PARTIAL  | 크기와 최소 비율                       | brush/path                                                   | brush-ui                                  | 합성 펜 검증, 실제 장치 NOT RUN                               |
| 032 연필·픽셀 격자                      | COMPLETE | Shift+B, 보기 → 표시                   | engines/brush/pencil, engines/precision                      | drawing, drawing-ui, drawing-scenes       | 원본 셀 정렬, 문서 기준 격자                                  |
| 032 일반·연필·블록 지우개와 마스크      | COMPLETE | E, 대상, 복원                          | engines/brush/erase, services/brush                          | drawing, drawing-ui, drawing-load         | 마스크 복원은 보존한 픽셀에 적용                              |
| 032 배경·자동 지우개                    | COMPLETE | Shift+E, 샘플링과 보호                 | engines/brush/background, services/magicEraser, engines/wand | drawing-ui, drawing-scenes, drawing-load  | 합성 시료 검증, [실측과 제약](PHASE_032_REPORT.md)            |
| 032 펜 지우개                           | PARTIAL  | 지우개 끝 임시 전환                    | workspace/brush/Overlay                                      | drawing-ui                                | 물리 장치 NOT RUN                                             |
| 033 필압·보정·곡선·프로파일             | COMPLETE | 편집 → 환경 설정 → 타블렛              | engines/brush/pressure, stores/dynamics                      | dynamics, dynamics-ui                     | 합성 입력, 로컬 저장                                          |
| 033 다이내믹·선 안정화                  | COMPLETE | 창 → 브러시 다이내믹                   | engines/brush/dynamics, pipeline                             | dynamics-scenes, dynamics-load            | [범위 및 성능](PHASE_033_REPORT.md)                           |
| 033 타블렛 진단                         | COMPLETE | 환경 설정 → 타블렛 진단                | engines/brush/input, workspace/brush/Pad                     | dynamics-ui                               | 브라우저 관측값                                               |
| 033 실물 펜 호환성                      | NOT RUN  | 펜·기울기·회전·지우개                  | Pointer Events                                               | 실제 장치 미시험                          | 제조사별 판정 보류                                            |
| 034 이미지 팁·패턴                      | COMPLETE | 편집 → 브러시 사전 설정 정의           | engines/library/extract, source                              | library-ui, library-scenes                | PNG, JPEG, WebP 및 선택 영역                                  |
| 034 질감·분산·이중 브러시·색상          | COMPLETE | 창 → 브러시                            | engines/library/shader, brush/engine                         | library, library-load                     | [49개 목록과 성능](PHASE_034_REPORT.md)                       |
| 034 보관·이식                           | COMPLETE | 가져오기, 내보내기, 라이브러리 백업    | library/archive, vault                                       | library-load, library-ui                  | v1, 단일 프로필에서 편집                                      |
| 034 외부 형식                           | PARTIAL  | 이미지 도장                            | library/source                                               | library-ui                                | ABR, GBR, GIH 미지원                                          |
| 035 복제 도장                           | COMPLETE | S, Alt 클릭, 창 → 복제 원본            | engines/clone, services/clone, brush/engine                  | clone, clone-ui, clone-scenes             | 원본 5개, 정렬·변형, 마스크·문서 간 복제                      |
| 035 비파괴 복제·이력                    | COMPLETE | 새 레이어, 리터칭 레이어               | services/brush, services/clone                               | clone-safety, clone-scenes                | 대상에 확정된 픽셀만 저장                                     |
| 035 대형 도장·오버레이                  | PARTIAL  | 복제 원본 → 복제 미리보기              | clone/sampler, workspace/clone/preview                       | clone-load, clone-ui                      | [CPU와 미리보기 범위](PHASE_035_REPORT.md)                    |
| 035 실물 펜·macOS                       | NOT RUN  | 펜 및 Option 입력                      | Pointer Events                                               | 합성 펜과 Windows Alt만 시험              | 실제 기기 추가 시험 필요                                      |
| 036 수동·스팟 복원                      | COMPLETE | J, Shift+J, 복원 설정                  | engines/healing, services/healing                            | healing-ui, healing-scenes                | 국소 복원, 후보 비교와 비파괴 출력                            |
| 036 자동 후보 및 경계 합성              | COMPLETE | 복원 방식, 품질, 신뢰도 맵             | healing/search, restore, poisson                             | healing, healing-quality                  | 합성 입력 기준, 실패 시 보정 질감 사용                        |
| 036 대형 영역·실시간 미리보기           | PARTIAL  | 복원 설정                              | healingTiles, healing.worker                                 | healing-load                              | [영역과 계산량 한도](PHASE_036_REPORT.md)                     |
| 036 실제 사진·타블렛                    | NOT RUN  | 복원 브러시                            | Pointer Events                                               | 합성 검사만 실행                          | 기기·사진별 검증 필요                                         |
| 037 수동 패치                           | COMPLETE | J, Shift+J 두 번, 패치 설정            | engines/patch/geometry, workspace/patch/Overlay              | patch, patch-ui, patch-scenes             | 선택, 이동, 회전, 배율, 반전, 미리보기                        |
| 037 자동 복원·질감 합성                 | COMPLETE | 편집 → 내용 인식 채우기                | patch/matching, pyramid, synthesis, engine                   | patch-quality, patch-scenes               | CPU 국소 탐색과 알려진 패턴                                   |
| 037 보호·비파괴 출력·저장               | COMPLETE | 채우기 작업 화면 및 패치 설정          | stores/patch, services/patchOutput                           | patch, patch-scenes                       | 5개 출력, .bcanvas와 PNG 픽셀 비교                            |
| 037 넓은 영역·합성 미리보기             | PARTIAL  | 작업 화면                              | patch/geometry, workspace/patch/preview                      | patch-load, patch-ui                      | [처리 범위와 제한](PHASE_037_REPORT.md)                       |
| 037 실사 평가·실기기                    | NOT RUN  | 사진 복원                              | CPU                                                          | 합성 장면과 브라우저                      | 원본 사진·실물 펜 미검증                                      |
| 038 닷지·번·스펀지                      | COMPLETE | O, Shift+O, 리터칭 설정                | engines/retouch, services/brush                              | retouch.test, retouch-ui                  | [색상·명도 검증](PHASE_038_REPORT.md)                         |
| 038 보정 마스크·중성 회색               | COMPLETE | 출력, 레이어 설정 불러오기             | services/retouch, retouch/render, file/project               | retouch-project, retouch-ui               | 아래 합성본, 마스크, 설정 저장                                |
| 038 전후 비교·경고·통계                 | COMPLETE | 창 → 리터칭 설정                       | workspace/retouch, retouch/analysis                          | retouch-ui, retouch.test                  | 축소 추정과 선택 마스크                                       |
| 038 광색역·초대형 팁·복잡한 레이어 조합 | PARTIAL  | 8비트 RGB                              | brush/engine, render/compositor                              | retouch-load                              | [성능과 제한](PHASE_038_REPORT.md)                            |
| 038 실사진·실물 펜                      | NOT RUN  | 사진 리터칭                            | 합성 입력 및 테스트 차트                                     | 대체 검증                                 | 색상 교정 모니터와 펜 실측 미수행                             |

## 3.0 파일 형식

| 형식       | 읽기     | 쓰기     | 제한                                                                                                                                             |
| ---------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| .bcanvas   | COMPLETE | COMPLETE | 지원 필수 기능, 원본·마스크·선택·메타데이터. 실행 취소 스택과 임시 세션 제외                                                                     |
| PNG        | COMPLETE | COMPLETE | RGB/8 및 알파. 완전 투명한 픽셀의 숨은 RGB는 보장하지 않음                                                                                       |
| JPEG       | COMPLETE | COMPLETE | 배경 합성, 손실 압축                                                                                                                             |
| WebP, AVIF | PARTIAL  | PARTIAL  | 브라우저 및 코덱 환경, 정적 래스터                                                                                                               |
| BMP        | PARTIAL  | PARTIAL  | RGB24 출력                                                                                                                                       |
| GIF        | PARTIAL  | PARTIAL  | 단일 프레임, 팔레트와 이진 투명                                                                                                                  |
| TIFF       | PARTIAL  | PARTIAL  | 지원 태그 및 Raw/Deflate, 다중 페이지 편집 제외                                                                                                  |
| ICO        | PARTIAL  | PARTIAL  | 지원 아이콘 크기 및 PNG 기반 출력                                                                                                                |
| SVG        | PARTIAL  | MISSING  | 안전한 하위 집합 래스터화, 벡터 편집과 저장 제외                                                                                                 |
| PSD        | PARTIAL  | PARTIAL  | 합성 이미지와 일부 래스터 계층 및 지원 혼합만 교환. 마스크·텍스트·스마트 오브젝트·스타일의 편집 가능 왕복 미지원. 복잡한 조합은 평면화 또는 제한 |

## 과거 버전별 기록

### PHASE 001–009 기능 검증표 · 1.0.0-alpha

판정 단위는 아래에 명시한 기능과 지원 범위다. COMPLETE는 해당 범위의 구현과 표본 검증, PARTIAL은 일부 범위 지원, EXPERIMENTAL은 호환성 검증이 제한된 구현이다. NOT IMPLEMENTED는 실제 편집 경로가 없고 NOT TESTED는 실행 증거가 없다. 필수 경로의 실패는 BROKEN, 환경 때문에 판단할 수 없으면 BLOCKED로 분류한다.

| 단계 | 계획 및 판정 대상                                                  | 상태            | 실제 근거 또는 한계                                                                 |
| ---- | ------------------------------------------------------------------ | --------------- | ----------------------------------------------------------------------------------- |
| 001  | 시작 화면, 탭, 프리셋 7개와 사용자 지정 크기, 배경 4종             | COMPLETE        | alpha.spec에서 8개 독립 문서의 크기, PPI, 배경 픽셀 확인                            |
| 001  | 기본 영문, 한국어 전환, 환경 설정                                  | COMPLETE        | 언어 유지, 키 동등성, 조합 입력 차단, 한영 화면 검사                                |
| 001  | 도구 모음의 미구현 페인팅 도구와 Gaussian 필터                     | NOT IMPLEMENTED | 비활성 항목. 브러시와 AI 편집 제외                                                  |
| 002  | 저장, 다른 이름, 모두 저장, 닫기 취소, 손상 파일 격리              | COMPLETE        | projects.spec 및 5개 탭의 저장 아카이브별 치수, 줌, 이미지 비교                     |
| 002  | 자동 저장, 재시작, 정상·손상 사본 격리                             | COMPLETE        | 저장 거부와 할당량 실패 후 재시도, 복구 상태와 파일 핸들 검사                       |
| 002  | 브라우저 밖 다운로드 완료 감지                                     | PARTIAL         | 확인 단계 제공. 실제 디스크 확인은 사용자에게 필요                                  |
| 003  | Canvas 2D, 타일, 영역 갱신, 좌표 및 합성                           | COMPLETE        | render.spec, 512px 경계, DPR 변환과 원본 크기 출력                                  |
| 003  | WebGL 및 WebGPU 렌더러                                             | NOT IMPLEMENTED | Canvas 2D 사용                                                                      |
| 004  | 레이어 생성, 이동, 잠금, 숨김, 복제, 그룹, 혼합과 병합             | COMPLETE        | 레이어 및 history 테스트, 공유 이미지 500행, 그룹 2단계 저장 전후 픽셀 비교         |
| 004  | 클리핑, 레이어 스타일, 마스크, 조정 레이어                         | NOT IMPLEMENTED | 향후 단계 대상                                                                      |
| 005  | 명령, Undo, Redo, 분기, 스냅샷, 메모리 정리                        | COMPLETE        | 100단계 픽셀 동일성, 내역 이동과 탭 격리, 스냅샷 복원                               |
| 005  | 세션 간 실행 취소 내역 저장                                        | NOT IMPLEMENTED | 프로젝트를 열면 새 내역 시작                                                        |
| 006  | 패널 도킹, 분리, 크기, 레이아웃 저장, 단축키 설정                  | COMPLETE        | workspace.spec의 50회 반복, 재시작, 한글 .bworkspace, 키 충돌 검사                  |
| 006  | 모든 기기와 사용자 배율의 접근성                                   | PARTIAL         | 7개 뷰포트와 8개 UI 배율. 모바일·화면 낭독기 인증 제외                              |
| 007  | 이동, 다중 선택, 정렬, 분배, 스냅, 자유 변형                       | COMPLETE        | 포인터, 수치 입력, 내역 통합, 원본 보존 검사                                        |
| 007  | 고급 원근 변형                                                     | EXPERIMENTAL    | 프로젝션 왕복과 픽셀 표본. 모든 왜곡 및 확대 조합의 정밀도 미보장                   |
| 008  | 이미지·캔버스 크기, PPI, 앵커, 회전, 필터, 비파괴 자르기           | COMPLETE        | 드래그, 작업 취소, 재열기, 숨었던 영역 표시 및 ZIP 배치                             |
| 008  | 원근 자르기와 기울기 보정                                          | PARTIAL         | 비대칭 격자와 사각형 표본, 극단적 투영 제외                                         |
| 009  | PNG·JPEG, 출력 비교, 레이어 추출, 일괄 변환, 게임 에셋             | COMPLETE        | 실제 파일과 ZIP 검사, 취소 및 개별 실패 격리, Pillow 교차 판독                      |
| 009  | WebP·AVIF·BMP·GIF·TIFF·ICO·TGA·SVG                                 | PARTIAL         | [형식별 검증](FILE_COMPATIBILITY.md). 브라우저별 코덱, 정적 프레임과 하위 규격 제한 |
| 009  | PSD 읽기·쓰기                                                      | EXPERIMENTAL    | [RGB8 래스터, 그룹 및 합성](PSD_COMPATIBILITY.md) 중심                              |
| 009  | Photoshop과의 직접 왕복, 실제 Safari 장치, BARA ENGINE 직접 임포트 | NOT TESTED      | 독립 합성 판독과 범용 게임 파일 생성까지만 검증                                     |

세부 실행 범위와 통과 기준은 [QA 보고서](QA_REPORT.md), 수정 전후 상태는 [결함 보고서](BUG_FIX_REPORT.md)에 기록했다.

## Phase 011 · Advanced layers

| 기능                                                 | 상태            | 근거                                                                  |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------- |
| 효과 4종, 칠, 잠금 6종, 격리, 속성 복사, 구성과 출력 | COMPLETE        | advanced.test.ts, advanced.spec.ts, advanced-pixels.spec.ts           |
| 그룹 통과, 래스터화, PSD 전달                        | PARTIAL         | 중립 그룹만 통과, 효과 있는 변형 단독 굽기 제외, 고급 그룹은 PSD 병합 |
| 레이어 연결, 클리핑, 마스크, 스마트 오브젝트, 조정   | FOUNDATION ONLY | 참조, 알파, 재귀 및 합성 입력 계약                                    |
| 대형 이미지와 반복 편집                              | PARTIAL         | [측정값과 한계](PHASE_011_REPORT.md)                                  |

## Phase 012 · 레이어 관계

| 기능                                     | 상태            | 범위                                                                |
| ---------------------------------------- | --------------- | ------------------------------------------------------------------- |
| 연결과 임시 해제, 이동 및 공통 변형      | COMPLETE        | 부모가 다른 대상, 위치 잠금, 부분 해제, 복제와 실행 취소            |
| 알파 클리핑, 다중 합성, 미리보기 및 출력 | COMPLETE        | [합성 규칙](CLIPPING_COMPOSITION.md), [테스트](PHASE_012_REPORT.md) |
| 그룹 클리핑과 체인 래스터화              | PARTIAL         | 독립 합성 그룹만 기준과 콘텐츠로 사용. 새 래스터는 표준 기준만 허용 |
| PSD 교환                                 | EXPERIMENTAL    | 클리핑 포함 문서는 단일 래스터, 이동 연결 제외                      |
| 픽셀·벡터 마스크, 고급 스타일과 Blend If | FOUNDATION ONLY | 관계와 효과 확장 지점만 존재                                        |

## 013 · 혼합

[27종 표](BLEND_MODES.md), 분리 범위, 조건 미리보기, [채널](CHANNEL_BLENDING.md), 프로젝트 복원 및 PNG는 COMPLETE. PSD PARTIAL. 전용 GPU 경로 FOUNDATION ONLY.

## Phase 014

Color, Gradient, Pattern overlays COMPLETE. Shading parameters and margins FOUNDATION ONLY. PSD PARTIAL. [Style engine](LAYER_STYLE_ENGINE.md).
