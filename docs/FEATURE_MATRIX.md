# BARA CANVAS 기능 검증표 · 3.9.0-alpha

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
