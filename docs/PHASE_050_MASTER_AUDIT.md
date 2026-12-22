# PHASE 050 · 기능별 검증 원장

**001~049 · 517항목** · COMPLETE 462 · PARTIAL 42 · FOUNDATION ONLY 2 · UI ONLY 0 · MISSING 7 · FAIL 0 · NOT RUN 1 · BLOCKED 3

검증 완료율은 462 ÷ 517 × 100 = 89.36%다. 동작 단위의 비율이며 상용 준비율이 아니다. 기능 수와 테스트 수는 집계 단위가 다르다.

## 산정 및 읽는 법

- main 2563e69에서 시작했다. 단계별 보고서 49개, 남아 있는 준비 문서 29개, Git 이력, 이전 원장 및 통합 지시서 08~12의 266개 묶음을 대조했다. 001~039의 세부 ID 315개를 유지하고, 확인 대상에서 빠졌던 항목과 후속 단계를 확장했다. 같은 단계의 동의어는 합쳤다. 15개 조정과 22개 필터는 각 하나씩 산정했다. 통합, 이전 호환성, 기기·엔진, 미구현 항목도 분모에 포함했다.
- 각 단계의 경로와 구현 파일, 테스트는 바로 아래 행의 공통 근거다. 엔진과 UI 동작은 시나리오, 수치 단언, 파일 왕복, 정적 명령 검사와 교차 확인했다. [실행 원장](QA_TEST_REPORT.md)과 [수정 기록](PHASE_050_REPORT.md)을 함께 본다. 회귀 묶음은 한 시험이 여러 동작을 확인하는 구조다. 모든 클릭 조합을 독립 시험으로 세지 않았다.
- COMPLETE는 해당 웹 경로와 핵심 결과를 확인했다. PARTIAL은 명시한 범위까지만 동작한다. FOUNDATION ONLY는 모델과 공통 경로만, UI ONLY는 진입점만 있다. MISSING은 구현이 없다. FAIL은 실제 실패다. NOT RUN은 대상 경로 미실행, BLOCKED는 환경이나 제품 한도다. 미구현·제약 행은 인접 시험의 통과를 해당 기능의 성공으로 인정하지 않았다.
- 001의 문자·도형·그레이디언트와 048의 소스 그룹 갱신은 이번에 교정했다. 040의 펜·마스크 표시는 041~043의 경로에서 다시 검증했다. 049는 수정 가능한 숨은 입력 복사본으로 재합성한다. 원래 외부 파일이 변경되어도 자동으로 덮어쓰지 않는다. ‘회귀 묶음’ 표기는 해당 범위에서 새 결함을 발견하지 않은 행이다. 남은 범위는 [이슈 원장](KNOWN_ISSUES.md)에 분류했다.

## 001 · 워크스페이스 기초

- 경로 `시작 화면 · 도구 · File` · [기존 기록](PHASE_001_REPORT.md)
- 구현 [app/App.tsx](../src/app/App.tsx) · [stores/workspace.ts](../src/stores/workspace.ts) · [workspace/tools/Artwork.tsx](../src/workspace/tools/Artwork.tsx) · [workspace/viewport/Start.tsx](../src/workspace/viewport/Start.tsx) · [workspace/menus/MenuBar.tsx](../src/workspace/menus/MenuBar.tsx) · [workspace/dialogs/DocumentDialogs.tsx](../src/workspace/dialogs/DocumentDialogs.tsx)
- 검증 [editor](../e2e/editor.spec.ts) · [alpha](../e2e/alpha.spec.ts) · [workspace](../e2e/workspace.spec.ts) · [master50](../e2e/master50.spec.ts) · [workflows50](../e2e/workflows50.spec.ts) · [vector-studio](../e2e/vector-studio.spec.ts)

| ID      | 요구 기능             | 판정     | 실행 근거 또는 남은 제한                                   |
| ------- | --------------------- | -------- | ---------------------------------------------------------- |
| F001-01 | 편집기 초기화         | COMPLETE | 위 회귀 묶음                                               |
| F001-02 | 탭 전환               | COMPLETE | 위 회귀 묶음                                               |
| F001-03 | 한영 전환             | COMPLETE | 위 회귀 묶음                                               |
| F001-04 | 환경 설정 유지        | COMPLETE | 작업 환경과 언어 재실행                                    |
| F001-05 | 그레이디언트          | PARTIAL  | P2 수정 · 선형·방사형을 새 픽셀 레이어로 출력. 재편집 없음 |
| F001-06 | 펜                    | COMPLETE | 043에서 연결, 벡터 편집과 저장 재검증                      |
| F001-07 | 문자                  | PARTIAL  | P2 수정 · 한 줄 래스터 문자. 편집 가능한 활자 없음         |
| F001-08 | 도형                  | PARTIAL  | P2 수정 · 사각형과 타원 출력. 독립 도형 레이어 없음        |
| F001-09 | 상단 메뉴             | COMPLETE | 위 회귀 묶음                                               |
| F001-10 | 왼쪽 도구와 좌우 패널 | COMPLETE | 위 회귀 묶음                                               |
| F001-11 | 중앙 캔버스           | COMPLETE | 위 회귀 묶음                                               |
| F001-12 | 다크 디자인 시스템    | COMPLETE | 위 회귀 묶음                                               |
| F001-13 | 문서 프리셋·단위·PPI  | COMPLETE | 위 회귀 묶음                                               |
| F001-14 | 시작 화면 복구 센터   | COMPLETE | 위 회귀 묶음                                               |

## 002 · 네이티브 문서

- 경로 `파일` · [기존 기록](PHASE_002_REPORT.md)
- 구현 [engines/file/project/io.ts](../src/engines/file/project/io.ts) · [services/autosave.ts](../src/services/autosave.ts) · [engines/file/project/codec.ts](../src/engines/file/project/codec.ts) · [services/storage/database.ts](../src/services/storage/database.ts)
- 검증 [projects](../e2e/projects.spec.ts) · [milestone-recovery](../e2e/milestone-recovery.spec.ts) · [master-workspace](../e2e/master-workspace.spec.ts) · [project.test](../src/tests/project.test.ts) · [workflows50](../e2e/workflows50.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------ | -------- | ------------------------ |
| F002-01 | 새 문서            | COMPLETE | 위 회귀 묶음             |
| F002-02 | 프로젝트 열기      | COMPLETE | 위 회귀 묶음             |
| F002-03 | 저장               | COMPLETE | 위 회귀 묶음             |
| F002-04 | 다른 이름 저장     | COMPLETE | 위 회귀 묶음             |
| F002-05 | 모두 저장          | COMPLETE | 위 회귀 묶음             |
| F002-06 | 닫기 경고          | COMPLETE | 위 회귀 묶음             |
| F002-07 | 저장 취소          | COMPLETE | 위 회귀 묶음             |
| F002-08 | 변경 상태          | COMPLETE | 위 회귀 묶음             |
| F002-09 | 복구 사본          | COMPLETE | 위 회귀 묶음             |
| F002-10 | 새로고침 후 재편집 | COMPLETE | 위 회귀 묶음             |
| F002-11 | 파일 구조 검증     | COMPLETE | 위 회귀 묶음             |

## 003 · 렌더링

- 경로 `뷰포트` · [기존 기록](PHASE_003_REPORT.md)
- 구현 [engines/render/engine.ts](../src/engines/render/engine.ts) · [engines/render/tiles.ts](../src/engines/render/tiles.ts) · [engines/render/cache.ts](../src/engines/render/cache.ts)
- 검증 [render](../e2e/render.spec.ts) · [performance](../e2e/performance.spec.ts) · [render.test](../src/tests/render.test.ts) · [brush-load](../e2e/brush-load.spec.ts)

| ID      | 요구 기능       | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------------- | -------- | ------------------------ |
| F003-01 | 문서 맞춤       | COMPLETE | 위 회귀 묶음             |
| F003-02 | 확대            | COMPLETE | 위 회귀 묶음             |
| F003-03 | 이동            | COMPLETE | 위 회귀 묶음             |
| F003-04 | 좌표 투영       | COMPLETE | 위 회귀 묶음             |
| F003-05 | 부분 렌더       | COMPLETE | 위 회귀 묶음             |
| F003-06 | 캐시 해제       | COMPLETE | 위 회귀 묶음             |
| F003-07 | 타일 경계       | COMPLETE | 위 회귀 묶음             |
| F003-08 | Dirty Rectangle | COMPLETE | 위 회귀 묶음             |

## 004 · 레이어

- 경로 `레이어` · [기존 기록](PHASE_004_REPORT.md)
- 구현 [core/layer/model.ts](../src/core/layer/model.ts) · [core/commands/layers.ts](../src/core/commands/layers.ts) · [core/layer/operations.ts](../src/core/layer/operations.ts)
- 검증 [layers](../e2e/layers.spec.ts) · [layer-load](../e2e/layer-load.spec.ts) · [projects](../e2e/projects.spec.ts) · [layers.test](../src/tests/layers.test.ts)

| ID      | 요구 기능   | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ----------- | -------- | ------------------------ |
| F004-01 | 투명 레이어 | COMPLETE | 위 회귀 묶음             |
| F004-02 | 이름 변경   | COMPLETE | 위 회귀 묶음             |
| F004-03 | 복제        | COMPLETE | 위 회귀 묶음             |
| F004-04 | 위치 순서   | COMPLETE | 위 회귀 묶음             |
| F004-05 | 가시성      | COMPLETE | projects · Hide Layer    |
| F004-06 | 잠금        | COMPLETE | 위 회귀 묶음             |
| F004-07 | 그룹        | COMPLETE | 위 회귀 묶음             |
| F004-08 | 병합        | COMPLETE | 위 회귀 묶음             |
| F004-09 | 다중 선택   | COMPLETE | 위 회귀 묶음             |
| F004-10 | 삭제        | COMPLETE | 위 회귀 묶음             |
| F004-11 | 그룹 해제   | COMPLETE | 위 회귀 묶음             |

## 005 · 이력

- 경로 `히스토리` · [기존 기록](PHASE_005_REPORT.md)
- 구현 [core/history/timeline.ts](../src/core/history/timeline.ts) · [core/history/memory.ts](../src/core/history/memory.ts)
- 검증 [history](../e2e/history.spec.ts) · [history-load](../e2e/history-load.spec.ts) · [master-history](../e2e/master-history.spec.ts) · [history.test](../src/tests/history.test.ts) · [brush-load](../e2e/brush-load.spec.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------- | -------- | ------------------------ |
| F005-01 | Undo          | COMPLETE | 위 회귀 묶음             |
| F005-02 | Redo          | COMPLETE | 위 회귀 묶음             |
| F005-03 | 분기 폐기     | COMPLETE | 위 회귀 묶음             |
| F005-04 | 저장 지점     | COMPLETE | 위 회귀 묶음             |
| F005-05 | 이력 한도     | COMPLETE | 위 회귀 묶음             |
| F005-06 | 상태 이동     | COMPLETE | 위 회귀 묶음             |
| F005-07 | History Panel | COMPLETE | 위 회귀 묶음             |
| F005-08 | 명령 기록     | COMPLETE | 위 회귀 묶음             |

## 006 · 도킹과 환경

- 경로 `창` · [기존 기록](PHASE_006_REPORT.md)
- 구현 [workspace/layout/Studio.tsx](../src/workspace/layout/Studio.tsx) · [workspace/layout/shortcuts.ts](../src/workspace/layout/shortcuts.ts)
- 검증 [workspace](../e2e/workspace.spec.ts) · [milestone-display](../e2e/milestone-display.spec.ts) · [workspace.test](../src/tests/workspace.test.ts) · [workflows50](../e2e/workflows50.spec.ts)

| ID      | 요구 기능   | 판정     | 실행 근거 또는 남은 제한                 |
| ------- | ----------- | -------- | ---------------------------------------- |
| F006-01 | 도킹        | COMPLETE | 위 회귀 묶음                             |
| F006-02 | 플로팅      | COMPLETE | 위 회귀 묶음                             |
| F006-03 | 패널 크기   | COMPLETE | 위 회귀 묶음                             |
| F006-04 | 탭 그룹     | COMPLETE | 위 회귀 묶음                             |
| F006-05 | 배치 저장   | COMPLETE | 위 회귀 묶음                             |
| F006-06 | 단축키 편집 | COMPLETE | workspace J · 단축키 충돌·저장·입력 보호 |
| F006-07 | 배치 복원   | COMPLETE | 위 회귀 묶음                             |

## 007 · 이동과 변형

- 경로 `이동·자유 변형` · [기존 기록](PHASE_007_REPORT.md)
- 구현 [engines/transform/matrix.ts](../src/engines/transform/matrix.ts) · [engines/transform/session.ts](../src/engines/transform/session.ts)
- 검증 [transform](../e2e/transform.spec.ts) · [smart-engine](../e2e/smart-engine.spec.ts) · [transform-load](../e2e/transform-load.spec.ts)

| ID      | 요구 기능 | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------- | -------- | ------------------------ |
| F007-01 | 이동      | COMPLETE | 위 회귀 묶음             |
| F007-02 | 회전      | COMPLETE | 위 회귀 묶음             |
| F007-03 | 배율      | COMPLETE | 위 회귀 묶음             |
| F007-04 | 반전      | COMPLETE | 위 회귀 묶음             |
| F007-05 | 수치 입력 | COMPLETE | 위 회귀 묶음             |
| F007-06 | 취소      | COMPLETE | 위 회귀 묶음             |
| F007-07 | 자유 변형 | COMPLETE | 위 회귀 묶음             |
| F007-08 | 원근 변형 | COMPLETE | 위 회귀 묶음             |

## 008 · 이미지와 캔버스

- 경로 `이미지·자르기` · [기존 기록](PHASE_008_REPORT.md)
- 구현 [engines/image/controller.ts](../src/engines/image/controller.ts) · [engines/image/units.ts](../src/engines/image/units.ts)
- 검증 [image](../e2e/image.spec.ts) · [selection-engine](../e2e/selection-engine.spec.ts) · [image.test](../src/tests/image.test.ts) · [master50](../e2e/master50.spec.ts)

| ID      | 요구 기능   | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ----------- | -------- | ------------------------ |
| F008-01 | 이미지 크기 | COMPLETE | 위 회귀 묶음             |
| F008-02 | 캔버스 크기 | COMPLETE | 위 회귀 묶음             |
| F008-03 | 앵커        | COMPLETE | image.test · D 9개 앵커  |
| F008-04 | 자르기      | COMPLETE | 위 회귀 묶음             |
| F008-05 | 재표본화    | COMPLETE | 위 회귀 묶음             |
| F008-06 | 선택 재매핑 | COMPLETE | 위 회귀 묶음             |
| F008-07 | PPI         | COMPLETE | 위 회귀 묶음             |

## 009 · 입출력

- 경로 `File · Texture Lab` · [기존 기록](PHASE_009_REPORT.md)
- 구현 [engines/file/project/io.ts](../src/engines/file/project/io.ts) · [engines/file/registry.ts](../src/engines/file/registry.ts) · [engines/file/output.ts](../src/engines/file/output.ts) · [engines/channels/packing.ts](../src/engines/channels/packing.ts)
- 검증 [files](../e2e/files.spec.ts) · [codecs](../e2e/codecs.spec.ts) · [file-operations](../e2e/file-operations.spec.ts) · [metadata](../e2e/metadata.spec.ts) · [editor](../e2e/editor.spec.ts) · [channels-ui](../e2e/channels-ui.spec.ts)

| ID      | 요구 기능                      | 판정     | 실행 근거 또는 남은 제한       |
| ------- | ------------------------------ | -------- | ------------------------------ |
| F009-01 | PNG 읽기                       | COMPLETE | 위 회귀 묶음                   |
| F009-02 | PNG 알파 출력                  | COMPLETE | 위 회귀 묶음                   |
| F009-03 | JPEG 읽기                      | COMPLETE | 위 회귀 묶음                   |
| F009-04 | JPEG 합성 출력                 | COMPLETE | 위 회귀 묶음                   |
| F009-05 | 파일 오류                      | COMPLETE | 위 회귀 묶음                   |
| F009-06 | 해상도 메타데이터              | COMPLETE | 위 회귀 묶음                   |
| F009-07 | WebP                           | COMPLETE | 정적 RGB8 WebP 디코딩과 출력   |
| F009-08 | AVIF                           | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-09 | BMP                            | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-10 | GIF                            | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-11 | TIFF                           | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-12 | ICO                            | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-13 | SVG 입력                       | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-14 | PSD 교환                       | PARTIAL  | 브라우저 또는 정적 래스터 범위 |
| F009-15 | SVG 저장                       | MISSING  | 래스터 편집기                  |
| F009-16 | 편집 가능한 PSD 고급 효과 왕복 | MISSING  | 래스터 편집기                  |
| F009-17 | BARA ENGINE 패키지             | PARTIAL  | 텍스처 ZIP과 JSON까지 검증     |
| F009-18 | BARA ENGINE 로더 실행          | NOT RUN  | 엔진 런타임과 계약 시험 없음   |

## 010 · 1차 통합

- 경로 `파일·편집` · [기존 기록](PHASE_010_REPORT.md)
- 구현 [app/App.tsx](../src/app/App.tsx) · [engines/file/project/validation.ts](../src/engines/file/project/validation.ts)
- 검증 [alpha-flows](../e2e/alpha-flows.spec.ts) · [alpha](../e2e/alpha.spec.ts) · [projects](../e2e/projects.spec.ts)

| ID      | 요구 기능            | 판정     | 실행 근거 또는 남은 제한                         |
| ------- | -------------------- | -------- | ------------------------------------------------ |
| F010-01 | 사진 편집 흐름       | COMPLETE | 위 회귀 묶음                                     |
| F010-02 | 다층 합성            | COMPLETE | 위 회귀 묶음                                     |
| F010-03 | 반복 세션            | COMPLETE | 위 회귀 묶음                                     |
| F010-04 | 이전 프로젝트 호환성 | PARTIAL  | 보유 표본과 1.0.0 판독 경로, 전 버전 코퍼스 없음 |
| F010-05 | 미완료 기능 해소     | PARTIAL  | 이전 교환 형식 한계 유지                         |

## 011 · 고급 레이어

- 경로 `속성·컴프` · [기존 기록](PHASE_011_REPORT.md)
- 구현 [services/advanced.ts](../src/services/advanced.ts) · [core/layer/model.ts](../src/core/layer/model.ts)
- 검증 [advanced](../e2e/advanced.spec.ts) · [advanced-pixels](../e2e/advanced-pixels.spec.ts) · [advanced.test](../src/tests/advanced.test.ts)

| ID      | 요구 기능      | 판정     | 실행 근거 또는 남은 제한 |
| ------- | -------------- | -------- | ------------------------ |
| F011-01 | 그룹 합성      | COMPLETE | 위 회귀 묶음             |
| F011-02 | 레이어 효과    | COMPLETE | 위 회귀 묶음             |
| F011-03 | 효과 순서      | COMPLETE | 위 회귀 묶음             |
| F011-04 | 컴프 복원      | COMPLETE | 위 회귀 묶음             |
| F011-05 | 속성           | COMPLETE | 위 회귀 묶음             |
| F011-06 | Fill Opacity   | COMPLETE | 위 회귀 묶음             |
| F011-07 | Master Opacity | COMPLETE | 위 회귀 묶음             |
| F011-08 | 콘텐츠 관리    | COMPLETE | 위 회귀 묶음             |

## 012 · 링크와 클리핑

- 경로 `레이어 관계` · [기존 기록](PHASE_012_REPORT.md)
- 구현 [core/layer/model.ts](../src/core/layer/model.ts) · [services/relationships.ts](../src/services/relationships.ts) · [core/layer/clipping.ts](../src/core/layer/clipping.ts)
- 검증 [relationship](../e2e/relationship.spec.ts) · [relationship-pixels](../e2e/relationship-pixels.spec.ts) · [relationships.test](../src/tests/relationships.test.ts) · [clip-studio](../e2e/clip-studio.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한                       |
| ------- | ------------------ | -------- | ---------------------------------------------- |
| F012-01 | 연결 이동          | COMPLETE | 위 회귀 묶음                                   |
| F012-02 | 연결 해제          | COMPLETE | relationships.test · unlinkActive, unlinkGroup |
| F012-03 | 클리핑 적용        | COMPLETE | 위 회귀 묶음                                   |
| F012-04 | 클리핑 해제        | COMPLETE | 클리핑 해제와 Undo                             |
| F012-05 | 기준 알파          | COMPLETE | 위 회귀 묶음                                   |
| F012-06 | 관계 전체 래스터화 | PARTIAL  | 중첩 그룹과 체인 제약                          |
| F012-07 | 클리핑 유지        | COMPLETE | 위 회귀 묶음                                   |

## 013 · 혼합

- 경로 `혼합 옵션` · [기존 기록](PHASE_013_REPORT.md)
- 구현 [engines/blend/math.ts](../src/engines/blend/math.ts) · [core/layer/blend.ts](../src/core/layer/blend.ts) · [engines/blend/renderer.ts](../src/engines/blend/renderer.ts)
- 검증 [blend-ui](../e2e/blend-ui.spec.ts) · [blend-pixels](../e2e/blend-pixels.spec.ts) · [blend.test](../src/tests/blend.test.ts) · [clipping-pixels](../e2e/clipping-pixels.spec.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한            |
| ------- | ------------- | -------- | ----------------------------------- |
| F013-01 | 혼합 모드     | COMPLETE | 위 회귀 묶음                        |
| F013-02 | 채널별 범위   | COMPLETE | 위 회귀 묶음                        |
| F013-03 | 분할 슬라이더 | COMPLETE | 위 회귀 묶음                        |
| F013-04 | 색 분리       | COMPLETE | blend-pixels · red 채널과 효과 순서 |
| F013-05 | 불투명도      | COMPLETE | 위 회귀 묶음                        |
| F013-06 | Blend If      | COMPLETE | 위 회귀 묶음                        |
| F013-07 | 반투명 합성   | COMPLETE | 위 회귀 묶음                        |

## 014 · 스타일

- 경로 `레이어 스타일` · [기존 기록](PHASE_014_REPORT.md)
- 구현 [engines/styles/model.ts](../src/engines/styles/model.ts) · [engines/styles/fills.ts](../src/engines/styles/fills.ts)
- 검증 [style-editor](../e2e/style-editor.spec.ts) · [style-pixels](../e2e/style-pixels.spec.ts) · [shading](../e2e/shading.spec.ts) · [styles.test](../src/tests/styles.test.ts)

| ID      | 요구 기능        | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ---------------- | -------- | ------------------------ |
| F014-01 | 색 오버레이      | COMPLETE | 위 회귀 묶음             |
| F014-02 | 그림자           | COMPLETE | 위 회귀 묶음             |
| F014-03 | 획               | COMPLETE | 위 회귀 묶음             |
| F014-04 | 설정 미리보기    | COMPLETE | 위 회귀 묶음             |
| F014-05 | Global Light     | COMPLETE | 위 회귀 묶음             |
| F014-06 | Gradient Overlay | COMPLETE | 위 회귀 묶음             |
| F014-07 | Pattern Overlay  | COMPLETE | 위 회귀 묶음             |

## 015 · 입체 효과

- 경로 `고급 효과` · [기존 기록](PHASE_015_REPORT.md)
- 구현 [engines/styles/model.ts](../src/engines/styles/model.ts) · [engines/styles/shading.ts](../src/engines/styles/shading.ts)
- 검증 [shading](../e2e/shading.spec.ts) · [style-pixels](../e2e/style-pixels.spec.ts) · [shading.test](../src/tests/shading.test.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한          |
| ------- | ------------- | -------- | --------------------------------- |
| F015-01 | 경사와 엠보스 | COMPLETE | 위 회귀 묶음                      |
| F015-02 | 조명          | COMPLETE | shading.test · 전역 광원과 그림자 |
| F015-03 | 광선          | COMPLETE | 위 회귀 묶음                      |
| F015-04 | 질감          | COMPLETE | 위 회귀 묶음                      |
| F015-05 | Drop Shadow   | COMPLETE | 위 회귀 묶음                      |
| F015-06 | Inner Shadow  | COMPLETE | 위 회귀 묶음                      |
| F015-07 | Outer Glow    | COMPLETE | 위 회귀 묶음                      |
| F015-08 | Inner Glow    | COMPLETE | 위 회귀 묶음                      |

## 016 · 스마트 오브젝트

- 경로 `스마트 편집` · [기존 기록](PHASE_016_REPORT.md)
- 구현 [engines/smart/model.ts](../src/engines/smart/model.ts) · [services/smart.ts](../src/services/smart.ts) · [engines/smart/links.ts](../src/engines/smart/links.ts)
- 검증 [smart-engine](../e2e/smart-engine.spec.ts) · [smart-ui](../e2e/smart-ui.spec.ts) · [milestone-recovery](../e2e/milestone-recovery.spec.ts) · [smart-instances](../e2e/smart-instances.spec.ts) · [smart-native](../e2e/smart-native.spec.ts) · [smart-masks](../e2e/smart-masks.spec.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한        |
| ------- | ------------- | -------- | ------------------------------- |
| F016-01 | 인스턴스      | COMPLETE | 위 회귀 묶음                    |
| F016-02 | 독립 복제     | COMPLETE | 위 회귀 묶음                    |
| F016-03 | 내용 편집     | COMPLETE | 위 회귀 묶음                    |
| F016-04 | 원본 교체     | COMPLETE | 위 회귀 묶음                    |
| F016-05 | 변형 보존     | COMPLETE | 위 회귀 묶음                    |
| F016-06 | 포함 원본     | COMPLETE | 위 회귀 묶음                    |
| F016-07 | 연결 원본     | PARTIAL  | 권한이나 경로 소실 시 다시 연결 |
| F016-08 | 공유 인스턴스 | COMPLETE | 위 회귀 묶음                    |

## 017 · 클립보드

- 경로 `편집` · [기존 기록](PHASE_017_REPORT.md)
- 구현 [engines/clipboard/arrays.ts](../src/engines/clipboard/arrays.ts) · [services/clipboard.ts](../src/services/clipboard.ts)
- 검증 [clipboard-ui](../e2e/clipboard-ui.spec.ts) · [clipboard-engine](../e2e/clipboard-engine.spec.ts) · [clipboard.test](../src/tests/clipboard.test.ts)

| ID      | 요구 기능         | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ----------------- | -------- | ------------------------ |
| F017-01 | 복사              | COMPLETE | 위 회귀 묶음             |
| F017-02 | 잘라내기          | COMPLETE | 위 회귀 묶음             |
| F017-03 | 붙여넣기          | COMPLETE | 위 회귀 묶음             |
| F017-04 | 새 문서로 붙이기  | COMPLETE | 위 회귀 묶음             |
| F017-05 | 격자 복제         | COMPLETE | 위 회귀 묶음             |
| F017-06 | 방사 복제         | COMPLETE | 위 회귀 묶음             |
| F017-07 | 내부 기록         | COMPLETE | 위 회귀 묶음             |
| F017-08 | 운영체제 클립보드 | PARTIAL  | 권한과 브라우저 의존     |
| F017-09 | 레이어 복제       | COMPLETE | 위 회귀 묶음             |

## 018 · 좌표와 격자

- 경로 `보기` · [기존 기록](PHASE_018_REPORT.md)
- 구현 [engines/precision/math.ts](../src/engines/precision/math.ts) · [engines/precision/grid.ts](../src/engines/precision/grid.ts)
- 검증 [precision-ui](../e2e/precision-ui.spec.ts) · [precision-engine](../e2e/precision-engine.spec.ts) · [precision.test](../src/tests/precision.test.ts)

| ID      | 요구 기능 | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------- | -------- | ------------------------ |
| F018-01 | 눈금자    | COMPLETE | 위 회귀 묶음             |
| F018-02 | 안내선    | COMPLETE | 위 회귀 묶음             |
| F018-03 | 격자      | COMPLETE | 위 회귀 묶음             |
| F018-04 | 측정      | COMPLETE | 위 회귀 묶음             |
| F018-05 | 좌표 표시 | COMPLETE | 위 회귀 묶음             |

## 019 · 정렬

- 경로 `정렬` · [기존 기록](PHASE_019_REPORT.md)
- 구현 [engines/alignment/solver.ts](../src/engines/alignment/solver.ts) · [engines/alignment/snap.ts](../src/engines/alignment/snap.ts)
- 검증 [alignment-ui](../e2e/alignment-ui.spec.ts) · [alignment-engine](../e2e/alignment-engine.spec.ts) · [alignment.test](../src/tests/alignment.test.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한     |
| ------- | ------------- | -------- | ---------------------------- |
| F019-01 | 중심 정렬     | COMPLETE | 위 회귀 묶음                 |
| F019-02 | 간격 분배     | COMPLETE | 위 회귀 묶음                 |
| F019-03 | 스마트 안내선 | COMPLETE | 위 회귀 묶음                 |
| F019-04 | 스냅          | COMPLETE | alignment-engine · 픽셀 스냅 |

## 020 · 2차 통합

- 경로 `작업 공간` · [기존 기록](PHASE_020_REPORT.md)
- 구현 [stores/workspace.ts](../src/stores/workspace.ts)
- 검증 [milestone-design](../e2e/milestone-design.spec.ts) · [milestone-recovery](../e2e/milestone-recovery.spec.ts) · [milestone-display](../e2e/milestone-display.spec.ts) · [milestone-performance](../e2e/milestone-performance.spec.ts)

| ID      | 요구 기능           | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------- | -------- | ------------------------ |
| F020-01 | 복합 문서           | COMPLETE | 위 회귀 묶음             |
| F020-02 | 손상 복구 거부      | COMPLETE | 위 회귀 묶음             |
| F020-03 | 저장 공간 오류 격리 | COMPLETE | 위 회귀 묶음             |
| F020-04 | 화면 축소           | COMPLETE | 위 회귀 묶음             |
| F020-05 | 렌더링 정합         | COMPLETE | 위 회귀 묶음             |

## 021 · 선택

- 경로 `M·선택` · [기존 기록](PHASE_021_REPORT.md)
- 구현 [engines/selection/contours.ts](../src/engines/selection/contours.ts) · [engines/selection/mask.ts](../src/engines/selection/mask.ts)
- 검증 [selection-ui](../e2e/selection-ui.spec.ts) · [selection-engine](../e2e/selection-engine.spec.ts) · [selection.test](../src/tests/selection.test.ts) · [master50](../e2e/master50.spec.ts)

| ID      | 요구 기능             | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------------------- | -------- | ------------------------ |
| F021-01 | 사각형                | COMPLETE | 위 회귀 묶음             |
| F021-02 | 타원                  | COMPLETE | 위 회귀 묶음             |
| F021-03 | 행과 열               | COMPLETE | 위 회귀 묶음             |
| F021-04 | 추가                  | COMPLETE | 위 회귀 묶음             |
| F021-05 | 빼기                  | COMPLETE | 위 회귀 묶음             |
| F021-06 | 교차                  | COMPLETE | 위 회귀 묶음             |
| F021-07 | 반전                  | COMPLETE | 위 회귀 묶음             |
| F021-08 | 이름 저장             | COMPLETE | 위 회귀 묶음             |
| F021-09 | 불러오기              | COMPLETE | 위 회귀 묶음             |
| F021-10 | 빠른 마스크 표시      | COMPLETE | 위 회귀 묶음             |
| F021-11 | Q 화면 직접 채색      | MISSING  | 표시 전용                |
| F021-12 | 페더                  | COMPLETE | 위 회귀 묶음             |
| F021-13 | Marching Ants         | COMPLETE | 위 회귀 묶음             |
| F021-14 | 빈 선택과 미선택 구분 | COMPLETE | 위 회귀 묶음             |

## 022 · 올가미

- 경로 `L` · [기존 기록](PHASE_022_REPORT.md)
- 구현 [engines/lasso/raster.ts](../src/engines/lasso/raster.ts) · [engines/lasso/path.ts](../src/engines/lasso/path.ts)
- 검증 [lasso-ui](../e2e/lasso-ui.spec.ts) · [lasso-design](../e2e/lasso-design.spec.ts) · [lasso.test](../src/tests/lasso.test.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------- | -------- | ------------------------ |
| F022-01 | 자유 올가미   | COMPLETE | 위 회귀 묶음             |
| F022-02 | 다각형 올가미 | COMPLETE | 위 회귀 묶음             |
| F022-03 | 혼합 경로     | COMPLETE | 위 회귀 묶음             |
| F022-04 | 앵커 취소     | COMPLETE | 위 회귀 묶음             |
| F022-05 | 경계점 수정   | COMPLETE | 위 회귀 묶음             |

## 023 · 자석 올가미

- 경로 `자석 올가미` · [기존 기록](PHASE_023_REPORT.md)
- 구현 [engines/magnetic/engine.ts](../src/engines/magnetic/engine.ts) · [engines/magnetic/solver.ts](../src/engines/magnetic/solver.ts)
- 검증 [magnetic-ui](../e2e/magnetic-ui.spec.ts) · [magnetic-design](../e2e/magnetic-design.spec.ts) · [magnetic.test](../src/tests/magnetic.test.ts)

| ID      | 요구 기능 | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------- | -------- | ------------------------ |
| F023-01 | 경계 탐색 | COMPLETE | 위 회귀 묶음             |
| F023-02 | 수동 앵커 | COMPLETE | 위 회귀 묶음             |
| F023-03 | 경로 확정 | COMPLETE | magnetic-ui · 경로 확정  |
| F023-04 | Live Wire | COMPLETE | 위 회귀 묶음             |
| F023-05 | 자동 추적 | COMPLETE | 위 회귀 묶음             |

## 024 · 마술봉

- 경로 `W` · [기존 기록](PHASE_024_REPORT.md)
- 구현 [engines/wand/engine.ts](../src/engines/wand/engine.ts) · [engines/wand/match.ts](../src/engines/wand/match.ts)
- 검증 [wand-ui](../e2e/wand-ui.spec.ts) · [wand-design](../e2e/wand-design.spec.ts) · [wand.test](../src/tests/wand.test.ts)

| ID      | 요구 기능   | 판정     | 실행 근거 또는 남은 제한               |
| ------- | ----------- | -------- | -------------------------------------- |
| F024-01 | 연속 탐색   | COMPLETE | 위 회귀 묶음                           |
| F024-02 | 유사색 검색 | COMPLETE | 위 회귀 묶음                           |
| F024-03 | 투명도 비교 | COMPLETE | 위 회귀 묶음                           |
| F024-04 | 색 거리     | COMPLETE | wand.test · 유클리드 및 CIEDE2000 기준 |
| F024-05 | Tolerance   | COMPLETE | 위 회귀 묶음                           |
| F024-06 | 모든 레이어 | COMPLETE | 위 회귀 묶음                           |
| F024-07 | Grow        | COMPLETE | 위 회귀 묶음                           |

## 025 · 빠른 선택

- 경로 `빠른 선택` · [기존 기록](PHASE_025_REPORT.md)
- 구현 [engines/quick/engine.ts](../src/engines/quick/engine.ts) · [engines/quick/graph.ts](../src/engines/quick/graph.ts)
- 검증 [quick-ui](../e2e/quick-ui.spec.ts) · [quick-design](../e2e/quick-design.spec.ts) · [quick.test](../src/tests/quick.test.ts)

| ID      | 요구 기능      | 판정     | 실행 근거 또는 남은 제한 |
| ------- | -------------- | -------- | ------------------------ |
| F025-01 | 전경 획        | COMPLETE | 위 회귀 묶음             |
| F025-02 | 제거 획        | COMPLETE | 위 회귀 묶음             |
| F025-03 | 경계 기반 확장 | COMPLETE | 위 회귀 묶음             |
| F025-04 | 경계 적응      | COMPLETE | 위 회귀 묶음             |

## 026 · 색상 범위

- 경로 `색상 범위` · [기존 기록](PHASE_026_REPORT.md)
- 구현 [engines/range/engine.ts](../src/engines/range/engine.ts) · [engines/range/membership.ts](../src/engines/range/membership.ts)
- 검증 [range-ui](../e2e/range-ui.spec.ts) · [range-design](../e2e/range-design.spec.ts) · [range.test](../src/tests/range.test.ts)

| ID      | 요구 기능   | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ----------- | -------- | ------------------------ |
| F026-01 | 표본 선택   | COMPLETE | 위 회귀 묶음             |
| F026-02 | 범위 조절   | COMPLETE | 위 회귀 묶음             |
| F026-03 | 미리보기    | COMPLETE | 위 회귀 묶음             |
| F026-04 | 최종 마스크 | COMPLETE | 위 회귀 묶음             |
| F026-05 | 스포이트    | COMPLETE | 위 회귀 묶음             |
| F026-06 | Hue         | COMPLETE | 위 회귀 묶음             |
| F026-07 | 채도와 명도 | COMPLETE | 위 회귀 묶음             |

## 027 · 선택 변경

- 경로 `선택 수정` · [기존 기록](PHASE_027_REPORT.md)
- 구현 [engines/modify/session.ts](../src/engines/modify/session.ts) · [engines/modify/pipeline.ts](../src/engines/modify/pipeline.ts)
- 검증 [modify-ui](../e2e/modify-ui.spec.ts) · [modify-design](../e2e/modify-design.spec.ts) · [modify.test](../src/tests/modify.test.ts)

| ID      | 요구 기능  | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ---------- | -------- | ------------------------ |
| F027-01 | 확장       | COMPLETE | 위 회귀 묶음             |
| F027-02 | 축소       | COMPLETE | 위 회귀 묶음             |
| F027-03 | 매끄럽게   | COMPLETE | 위 회귀 묶음             |
| F027-04 | 페더       | COMPLETE | 위 회귀 묶음             |
| F027-05 | 구멍 처리  | COMPLETE | 위 회귀 묶음             |
| F027-06 | 경계       | COMPLETE | 위 회귀 묶음             |
| F027-07 | Contrast   | COMPLETE | 위 회귀 묶음             |
| F027-08 | Shift Edge | COMPLETE | 위 회귀 묶음             |

## 028 · 선택 및 마스크

- 경로 `선택 및 마스크` · [기존 기록](PHASE_028_REPORT.md)
- 구현 [services/refine.ts](../src/services/refine.ts) · [workspace/refine/Studio.tsx](../src/workspace/refine/Studio.tsx) · [engines/masks/raster.ts](../src/engines/masks/raster.ts)
- 검증 [refine-ui](../e2e/refine-ui.spec.ts) · [refine-output](../e2e/refine-output.spec.ts) · [integration-history](../e2e/integration-history.spec.ts) · [mask-precision](../e2e/mask-precision.spec.ts) · [integration-scenes](../e2e/integration-scenes.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------ | -------- | ------------------------ |
| F028-01 | 분할 보기          | COMPLETE | 위 회귀 묶음             |
| F028-02 | 로컬 이력          | COMPLETE | 위 회귀 묶음             |
| F028-03 | 선택 출력          | COMPLETE | 위 회귀 묶음             |
| F028-04 | 레이어 마스크 출력 | COMPLETE | 위 회귀 묶음             |
| F028-05 | 결합               | COMPLETE | 위 회귀 묶음             |
| F028-06 | 교체               | COMPLETE | 위 회귀 묶음             |
| F028-07 | 반전               | COMPLETE | 위 회귀 묶음             |
| F028-08 | 비활성화           | COMPLETE | 위 회귀 묶음             |
| F028-09 | 삭제               | COMPLETE | 위 회귀 묶음             |
| F028-10 | 선택으로 로드      | COMPLETE | 위 회귀 묶음             |
| F028-11 | 래스터 마스크 농도 | COMPLETE | 041~042 픽셀 경로 재검증 |
| F028-12 | 래스터 마스크 페더 | COMPLETE | 041~042 픽셀 경로 재검증 |

## 029 · 알파 매팅

- 경로 `머리카락 다듬기` · [기존 기록](PHASE_029_REPORT.md)
- 구현 [engines/matting/settings.ts](../src/engines/matting/settings.ts) · [engines/matting/solve.ts](../src/engines/matting/solve.ts)
- 검증 [matting-ui](../e2e/matting-ui.spec.ts) · [matting-load](../e2e/matting-load.spec.ts) · [matting.test](../src/tests/matting.test.ts) · [integration-scenes](../e2e/integration-scenes.spec.ts)

| ID      | 요구 기능             | 판정     | 실행 근거 또는 남은 제한      |
| ------- | --------------------- | -------- | ----------------------------- |
| F029-01 | 트라이맵              | COMPLETE | 위 회귀 묶음                  |
| F029-02 | 알파 추정             | COMPLETE | 위 회귀 묶음                  |
| F029-03 | 색 복원               | COMPLETE | 위 회귀 묶음                  |
| F029-04 | 비교                  | COMPLETE | 위 회귀 묶음                  |
| F029-05 | 반투명 경계 자동 분리 | PARTIAL  | 낮은 대비에서 수동 조정       |
| F029-06 | Hair Selection        | PARTIAL  | 저대비에서 수동 트라이맵 보정 |
| F029-07 | Edge Refinement       | COMPLETE | 위 회귀 묶음                  |

## 030 · 선택 통합

- 경로 `선택·문서` · [기존 기록](PHASE_030_REPORT.md)
- 구현 [services/selection.ts](../src/services/selection.ts) · [services/refine.ts](../src/services/refine.ts)
- 검증 [integration-scenes](../e2e/integration-scenes.spec.ts) · [integration-display](../e2e/integration-display.spec.ts) · [integration-history](../e2e/integration-history.spec.ts) · [integration.test](../src/tests/integration.test.ts)

| ID      | 요구 기능             | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------------------- | -------- | ------------------------ |
| F030-01 | 분석 중 닫기          | COMPLETE | 위 회귀 묶음             |
| F030-02 | 선택 문서 간 전송     | COMPLETE | 위 회귀 묶음             |
| F030-03 | 마스크 명령 직후 취소 | COMPLETE | 위 회귀 묶음             |
| F030-04 | 다국어 작업실         | COMPLETE | 위 회귀 묶음             |
| F030-05 | 좌표 변환             | COMPLETE | 위 회귀 묶음             |
| F030-06 | 마스크 연동           | COMPLETE | 위 회귀 묶음             |

## 031 · 브러시

- 경로 `B·브러시 설정` · [기존 기록](PHASE_031_REPORT.md)
- 구현 [engines/brush/engine.ts](../src/engines/brush/engine.ts) · [services/brush.ts](../src/services/brush.ts)
- 검증 [brush-ui](../e2e/brush-ui.spec.ts) · [brush-engine](../e2e/brush-engine.spec.ts) · [brush-load](../e2e/brush-load.spec.ts) · [master-selection](../e2e/master-selection.spec.ts) · [master-history](../e2e/master-history.spec.ts) · [master-picker](../e2e/master-picker.spec.ts) · [master.test](../src/tests/master.test.ts) · [brush.test](../src/tests/brush.test.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------- | -------- | ------------------------ |
| F031-01 | 브러시 선택   | COMPLETE | 위 회귀 묶음             |
| F031-02 | 한 점         | COMPLETE | 위 회귀 묶음             |
| F031-03 | 드래그        | COMPLETE | 위 회귀 묶음             |
| F031-04 | 크기          | COMPLETE | 위 회귀 묶음             |
| F031-05 | 경도          | COMPLETE | 위 회귀 묶음             |
| F031-06 | 불투명도      | COMPLETE | 위 회귀 묶음             |
| F031-07 | 흐름          | COMPLETE | 위 회귀 묶음             |
| F031-08 | 간격          | COMPLETE | 위 회귀 묶음             |
| F031-09 | 타원 회전     | COMPLETE | 위 회귀 묶음             |
| F031-10 | 입력 보간     | COMPLETE | 위 회귀 묶음             |
| F031-11 | 알파 잠금     | COMPLETE | 위 회귀 묶음             |
| F031-12 | 선택 제한     | COMPLETE | 위 회귀 묶음             |
| F031-13 | 마스크 채색   | COMPLETE | 위 회귀 묶음             |
| F031-14 | 획 취소       | COMPLETE | 위 회귀 묶음             |
| F031-15 | 획 되돌리기   | COMPLETE | 위 회귀 묶음             |
| F031-16 | 획 다시 실행  | COMPLETE | 위 회귀 묶음             |
| F031-17 | 프로젝트 복원 | COMPLETE | 위 회귀 묶음             |
| F031-18 | 전경색 채취   | COMPLETE | 위 회귀 묶음             |
| F031-19 | 배경색 채취   | COMPLETE | 위 회귀 묶음             |
| F031-20 | Pressure      | COMPLETE | 위 회귀 묶음             |

## 032 · 연필과 지우개

- 경로 `Shift+B·E` · [기존 기록](PHASE_032_REPORT.md)
- 구현 [engines/brush/engine.ts](../src/engines/brush/engine.ts) · [services/magicEraser.ts](../src/services/magicEraser.ts) · [engines/brush/background.ts](../src/engines/brush/background.ts)
- 검증 [drawing-ui](../e2e/drawing-ui.spec.ts) · [drawing-safety](../e2e/drawing-safety.spec.ts) · [drawing-scenes](../e2e/drawing-scenes.spec.ts) · [master-display](../e2e/master-display.spec.ts) · [drawing.test](../src/tests/drawing.test.ts)

| ID      | 요구 기능     | 판정     | 실행 근거 또는 남은 제한            |
| ------- | ------------- | -------- | ----------------------------------- |
| F032-01 | 1px 정밀도    | COMPLETE | 위 회귀 묶음                        |
| F032-02 | 사각 팁       | COMPLETE | 위 회귀 묶음                        |
| F032-03 | 대각선 연결   | COMPLETE | 위 회귀 묶음                        |
| F032-04 | 직선          | COMPLETE | 위 회귀 묶음                        |
| F032-05 | 자동 지우기   | COMPLETE | 위 회귀 묶음                        |
| F032-06 | 픽셀 격자     | COMPLETE | 위 회귀 묶음                        |
| F032-07 | 일반 지우개   | COMPLETE | 위 회귀 묶음                        |
| F032-08 | 연필 지우개   | COMPLETE | 위 회귀 묶음                        |
| F032-09 | 블록 지우개   | COMPLETE | 위 회귀 묶음                        |
| F032-10 | 배경 지우개   | COMPLETE | 위 회귀 묶음                        |
| F032-11 | 자동 지우개   | COMPLETE | 위 회귀 묶음                        |
| F032-12 | 색 보호       | COMPLETE | drawing.test · 네 거리 척도 색 보호 |
| F032-13 | 마스크 지우기 | COMPLETE | 위 회귀 묶음                        |
| F032-14 | 마스크 복원   | COMPLETE | 위 회귀 묶음                        |

## 033 · 필압

- 경로 `타블렛·브러시 다이내믹` · [기존 기록](PHASE_033_REPORT.md)
- 구현 [engines/brush/engine.ts](../src/engines/brush/engine.ts) · [stores/dynamics.ts](../src/stores/dynamics.ts) · [engines/brush/input.ts](../src/engines/brush/input.ts)
- 검증 [dynamics-ui](../e2e/dynamics-ui.spec.ts) · [dynamics-profile](../e2e/dynamics-profile.spec.ts) · [dynamics-scenes](../e2e/dynamics-scenes.spec.ts) · [dynamics.test](../src/tests/dynamics.test.ts) · [master.test](../src/tests/master.test.ts)

| ID      | 요구 기능            | 판정     | 실행 근거 또는 남은 제한                           |
| ------- | -------------------- | -------- | -------------------------------------------------- |
| F033-01 | 필압 정규화          | COMPLETE | 위 회귀 묶음                                       |
| F033-02 | 필압 곡선            | COMPLETE | 위 회귀 묶음                                       |
| F033-03 | 보정                 | COMPLETE | 위 회귀 묶음                                       |
| F033-04 | 최소 지름            | COMPLETE | 위 회귀 묶음                                       |
| F033-05 | 기울기               | COMPLETE | 위 회귀 묶음                                       |
| F033-06 | 회전                 | COMPLETE | 위 회귀 묶음                                       |
| F033-07 | 속도                 | COMPLETE | 위 회귀 묶음                                       |
| F033-08 | 방향                 | COMPLETE | 위 회귀 묶음                                       |
| F033-09 | 펜 지우개            | COMPLETE | 위 회귀 묶음                                       |
| F033-10 | 병합 이벤트          | COMPLETE | 위 회귀 묶음                                       |
| F033-11 | 시드 지터            | COMPLETE | 위 회귀 묶음                                       |
| F033-12 | 지연 안정화          | COMPLETE | 위 회귀 묶음                                       |
| F033-13 | 획 끝 보정           | COMPLETE | 위 회귀 묶음                                       |
| F033-14 | 점 입력 크기         | COMPLETE | 위 회귀 묶음                                       |
| F033-15 | 프로파일 저장        | COMPLETE | 위 회귀 묶음                                       |
| F033-16 | 진단                 | COMPLETE | 위 회귀 묶음                                       |
| F033-17 | 실기기 펜 입력       | BLOCKED  | 물리 펜과 드라이버 미제공. 합성 이벤트는 별도 확인 |
| F033-18 | 실제 터치 디스플레이 | BLOCKED  | 기기 미제공                                        |

## 034 · 브러시 라이브러리

- 경로 `브러시 라이브러리` · [기존 기록](PHASE_034_REPORT.md)
- 구현 [engines/library/archive.ts](../src/engines/library/archive.ts) · [stores/library.ts](../src/stores/library.ts) · [engines/library/catalog.ts](../src/engines/library/catalog.ts)
- 검증 [library-ui](../e2e/library-ui.spec.ts) · [library-load](../e2e/library-load.spec.ts) · [master-library](../e2e/master-library.spec.ts) · [master-scenes](../e2e/master-scenes.spec.ts) · [library.test](../src/tests/library.test.ts)

| ID      | 요구 기능            | 판정     | 실행 근거 또는 남은 제한                  |
| ------- | -------------------- | -------- | ----------------------------------------- |
| F034-01 | 이미지 팁            | COMPLETE | 위 회귀 묶음                              |
| F034-02 | 선택 추출            | COMPLETE | 위 회귀 묶음                              |
| F034-03 | 질감                 | COMPLETE | 위 회귀 묶음                              |
| F034-04 | 분산                 | COMPLETE | 위 회귀 묶음                              |
| F034-05 | 이중 팁              | COMPLETE | 위 회귀 묶음                              |
| F034-06 | 색 변화              | COMPLETE | 위 회귀 묶음                              |
| F034-07 | 49종 실제 출력       | COMPLETE | 기준 48종, 현재 기본 49종. 설정 중복 없음 |
| F034-08 | 검색                 | COMPLETE | 위 회귀 묶음                              |
| F034-09 | 분류                 | COMPLETE | 위 회귀 묶음                              |
| F034-10 | 사용자 사전 설정     | COMPLETE | 위 회귀 묶음                              |
| F034-11 | 썸네일               | COMPLETE | 위 회귀 묶음                              |
| F034-12 | 단일 내보내기        | COMPLETE | 위 회귀 묶음                              |
| F034-13 | 단일 복원            | COMPLETE | 위 회귀 묶음                              |
| F034-14 | 팩 내보내기          | COMPLETE | 위 회귀 묶음                              |
| F034-15 | 팩 복원              | COMPLETE | 위 회귀 묶음                              |
| F034-16 | 필압 곡선 이식       | COMPLETE | 위 회귀 묶음                              |
| F034-17 | ABR                  | MISSING  | 이미지 및 자체 형식                       |
| F034-18 | GBR                  | MISSING  | 이미지 및 자체 형식                       |
| F034-19 | GIH                  | MISSING  | 이미지 및 자체 형식                       |
| F034-20 | 브러시 프리셋 지속성 | COMPLETE | 위 회귀 묶음                              |

## 035 · 복제 도장

- 경로 `S·복제 원본` · [기존 기록](PHASE_035_REPORT.md)
- 구현 [engines/clone/mapping.ts](../src/engines/clone/mapping.ts) · [services/clone.ts](../src/services/clone.ts)
- 검증 [clone-ui](../e2e/clone-ui.spec.ts) · [clone-scenes](../e2e/clone-scenes.spec.ts) · [clone-safety](../e2e/clone-safety.spec.ts) · [master-workspace](../e2e/master-workspace.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------ | -------- | ------------------------ |
| F035-01 | 원본 지정          | COMPLETE | 위 회귀 묶음             |
| F035-02 | 슬롯               | COMPLETE | 위 회귀 묶음             |
| F035-03 | 정렬               | COMPLETE | 위 회귀 묶음             |
| F035-04 | 회전               | COMPLETE | 위 회귀 묶음             |
| F035-05 | 배율               | COMPLETE | 위 회귀 묶음             |
| F035-06 | 반전               | COMPLETE | 위 회귀 묶음             |
| F035-07 | 샘플 범위          | COMPLETE | 위 회귀 묶음             |
| F035-08 | 마스크 복제        | COMPLETE | 위 회귀 묶음             |
| F035-09 | 새 레이어          | COMPLETE | 위 회귀 묶음             |
| F035-10 | 문서 간 복제       | COMPLETE | 위 회귀 묶음             |
| F035-11 | 닫힌 원본 무효화   | COMPLETE | 위 회귀 묶음             |
| F035-12 | 미리보기           | COMPLETE | 위 회귀 묶음             |
| F035-13 | 대형 복제 미리보기 | PARTIAL  | 샘플 축소와 처리 비용    |

## 036 · 복원

- 경로 `J·복원 설정` · [기존 기록](PHASE_036_REPORT.md)
- 구현 [engines/healing/engine.ts](../src/engines/healing/engine.ts) · [services/healing.ts](../src/services/healing.ts)
- 검증 [healing-ui](../e2e/healing-ui.spec.ts) · [healing-scenes](../e2e/healing-scenes.spec.ts) · [healing-load](../e2e/healing-load.spec.ts) · [master-history](../e2e/master-history.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------ | -------- | ------------------------ |
| F036-01 | 수동 복원          | COMPLETE | 위 회귀 묶음             |
| F036-02 | 자동 스팟 복원     | COMPLETE | 위 회귀 묶음             |
| F036-03 | 후보 탐색          | COMPLETE | 위 회귀 묶음             |
| F036-04 | 경계 보정          | COMPLETE | 위 회귀 묶음             |
| F036-05 | 새 레이어 출력     | COMPLETE | 위 회귀 묶음             |
| F036-06 | 계산 취소          | COMPLETE | 위 회귀 묶음             |
| F036-07 | 되돌리기           | COMPLETE | 위 회귀 묶음             |
| F036-08 | 재열기             | COMPLETE | 위 회귀 묶음             |
| F036-09 | 대면적 실시간 복원 | PARTIAL  | 타일과 계산 예산         |
| F036-10 | 피부 결함 보정     | COMPLETE | 위 회귀 묶음             |

## 037 · 패치

- 경로 `패치·내용 인식 채우기` · [기존 기록](PHASE_037_REPORT.md)
- 구현 [engines/patch/engine.ts](../src/engines/patch/engine.ts) · [services/patchOutput.ts](../src/services/patchOutput.ts) · [engines/patch/synthesis.ts](../src/engines/patch/synthesis.ts)
- 검증 [patch-ui](../e2e/patch-ui.spec.ts) · [patch-scenes](../e2e/patch-scenes.spec.ts) · [patch-materials](../e2e/patch-materials.spec.ts) · [master-history](../e2e/master-history.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한            |
| ------- | ------------------ | -------- | ----------------------------------- |
| F037-01 | 수동 이동          | COMPLETE | 위 회귀 묶음                        |
| F037-02 | 원본 변형          | COMPLETE | 위 회귀 묶음                        |
| F037-03 | 영역 보호          | COMPLETE | 위 회귀 묶음                        |
| F037-04 | 자동 탐색          | COMPLETE | 위 회귀 묶음                        |
| F037-05 | 질감 합성          | COMPLETE | 위 회귀 묶음                        |
| F037-06 | 채우기 취소        | COMPLETE | 위 회귀 묶음                        |
| F037-07 | 현재 레이어        | COMPLETE | 위 회귀 묶음                        |
| F037-08 | 새 레이어          | COMPLETE | 위 회귀 묶음                        |
| F037-09 | 복제본 알파 보존   | COMPLETE | 위 회귀 묶음                        |
| F037-10 | 리터칭 레이어      | COMPLETE | 위 회귀 묶음                        |
| F037-11 | 마스크 출력        | COMPLETE | 위 회귀 묶음                        |
| F037-12 | 프로젝트 재열기    | COMPLETE | 위 회귀 묶음                        |
| F037-13 | 초대형 원본 탐색   | PARTIAL  | 국소 합성                           |
| F037-14 | Content-Aware Fill | PARTIAL  | 국소 표본 탐색, 큰 영역의 합성 한계 |
| F037-15 | Sampling Mask      | COMPLETE | 위 회귀 묶음                        |

## 038 · 명암과 채도

- 경로 `O·리터칭 설정` · [기존 기록](PHASE_038_REPORT.md)
- 구현 [engines/retouch/model.ts](../src/engines/retouch/model.ts) · [services/retouch.ts](../src/services/retouch.ts) · [engines/retouch/render.ts](../src/engines/retouch/render.ts)
- 검증 [retouch-ui](../e2e/retouch-ui.spec.ts) · [retouch-scenes](../e2e/retouch-scenes.spec.ts) · [retouch-project](../e2e/retouch-project.spec.ts) · [retouch.test](../src/tests/retouch.test.ts)

| ID      | 요구 기능        | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ---------------- | -------- | ------------------------ |
| F038-01 | 닷지             | COMPLETE | 위 회귀 묶음             |
| F038-02 | 번               | COMPLETE | 위 회귀 묶음             |
| F038-03 | 스펀지 채도 증가 | COMPLETE | 위 회귀 묶음             |
| F038-04 | 채도 감소        | COMPLETE | 위 회귀 묶음             |
| F038-05 | 명도 범위        | COMPLETE | 위 회귀 묶음             |
| F038-06 | 톤 보호          | COMPLETE | 위 회귀 묶음             |
| F038-07 | 중성 회색        | COMPLETE | 위 회귀 묶음             |
| F038-08 | 편집 마스크      | COMPLETE | 위 회귀 묶음             |
| F038-09 | 설정 재편집      | COMPLETE | 위 회귀 묶음             |
| F038-10 | 전후 비교        | COMPLETE | 위 회귀 묶음             |
| F038-11 | 경고·히스토그램  | COMPLETE | 위 회귀 묶음             |

## 039 · 국소 필터

- 경로 `K·필터 설정` · [기존 기록](PHASE_039_REPORT.md)
- 구현 [engines/local/model.ts](../src/engines/local/model.ts) · [services/local.ts](../src/services/local.ts) · [engines/local/smudge.ts](../src/engines/local/smudge.ts)
- 검증 [filter-ui](../e2e/filter-ui.spec.ts) · [filter-scenes](../e2e/filter-scenes.spec.ts) · [filter-load](../e2e/filter-load.spec.ts) · [filter.test](../src/tests/filter.test.ts) · [master-scenes](../e2e/master-scenes.spec.ts) · [master-selection](../e2e/master-selection.spec.ts)

| ID      | 요구 기능                 | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------------- | -------- | ------------------------ |
| F039-01 | 가우시안                  | COMPLETE | 위 회귀 묶음             |
| F039-02 | 소프트                    | COMPLETE | 위 회귀 묶음             |
| F039-03 | 경계 보존                 | COMPLETE | 위 회귀 묶음             |
| F039-04 | 표면                      | COMPLETE | 위 회귀 묶음             |
| F039-05 | 방향 흐림                 | COMPLETE | 위 회귀 묶음             |
| F039-06 | 언샵                      | COMPLETE | 위 회귀 묶음             |
| F039-07 | 하이 패스                 | COMPLETE | 위 회귀 묶음             |
| F039-08 | 다중 대역                 | COMPLETE | 위 회귀 묶음             |
| F039-09 | 노이즈 보호               | COMPLETE | 위 회귀 묶음             |
| F039-10 | 헤일로 억제               | COMPLETE | 위 회귀 묶음             |
| F039-11 | 방향 스머지               | COMPLETE | 위 회귀 묶음             |
| F039-12 | 색 채취                   | COMPLETE | 위 회귀 묶음             |
| F039-13 | 습윤                      | COMPLETE | 위 회귀 묶음             |
| F039-14 | 손가락 채색               | COMPLETE | 위 회귀 묶음             |
| F039-15 | 이동 버퍼 폐기            | COMPLETE | 위 회귀 묶음             |
| F039-16 | 정적 필터 마스크          | COMPLETE | 위 회귀 묶음             |
| F039-17 | 정적 필터 재편집          | COMPLETE | 위 회귀 묶음             |
| F039-18 | 경계·디테일 보기          | COMPLETE | 위 회귀 묶음             |
| F039-19 | 8K 대형 팁 실시간 처리    | PARTIAL  | CPU 지연                 |
| F039-20 | 스머지 획 매개변수 재편집 | MISSING  | 확정 픽셀만 저장         |
| F039-21 | 국소 필터 마스크          | COMPLETE | 위 회귀 묶음             |

## 040 · 그리기 통합

- 경로 `통합 편집` · [기존 기록](PHASE_040_REPORT.md)
- 구현 [app/App.tsx](../src/app/App.tsx) · [services/resources.ts](../src/services/resources.ts)
- 검증 [master-workspace](../e2e/master-workspace.spec.ts) · [master-scenes](../e2e/master-scenes.spec.ts) · [master-history](../e2e/master-history.spec.ts) · [master-load](../e2e/master-load.spec.ts) · [master-selection](../e2e/master-selection.spec.ts)

| ID      | 요구 기능             | 판정     | 실행 근거 또는 남은 제한                     |
| ------- | --------------------- | -------- | -------------------------------------------- |
| F040-01 | 이전 전체 통합 검증   | COMPLETE | 위 회귀 묶음                                 |
| F040-02 | 기존 미완성 기능      | PARTIAL  | 파일 호환과 스트로크 재편집 한계             |
| F040-03 | 4.0.0-alpha 준비 상태 | PARTIAL  | 과거 조건부 기록만 존재, 현 버전 시험과 구분 |
| F040-04 | 기존 성능 문제        | PARTIAL  | 큰 반경·8K 지연                              |

## 041 · 래스터 마스크

- 경로 `Layers → Mask` · [기존 기록](PHASE_041_REPORT.md)
- 구현 [engines/masks/raster.ts](../src/engines/masks/raster.ts) · [services/layerMask.ts](../src/services/layerMask.ts) · [engines/masks/edits.ts](../src/engines/masks/edits.ts)
- 검증 [masks.test](../src/tests/masks.test.ts) · [mask-scenes](../e2e/mask-scenes.spec.ts) · [mask-ui](../e2e/mask-ui.spec.ts) · [mask-file](../e2e/mask-file.spec.ts)

| ID      | 요구 기능           | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ------------------- | -------- | ------------------------ |
| F041-01 | Reveal All          | COMPLETE | 위 회귀 묶음             |
| F041-02 | Hide All            | COMPLETE | 위 회귀 묶음             |
| F041-03 | Reveal Selection    | COMPLETE | 위 회귀 묶음             |
| F041-04 | Hide Selection      | COMPLETE | 위 회귀 묶음             |
| F041-05 | 브러시 마스크 편집  | COMPLETE | 위 회귀 묶음             |
| F041-06 | 마스크 적용 및 삭제 | COMPLETE | 위 회귀 묶음             |
| F041-07 | 원본 보존           | COMPLETE | 위 회귀 묶음             |
| F041-08 | 선택으로 로드       | COMPLETE | 위 회귀 묶음             |

## 042 · 고급 마스크

- 경로 `Mask Properties` · [기존 기록](PHASE_042_REPORT.md)
- 구현 [engines/masks/studio.ts](../src/engines/masks/studio.ts) · [engines/masks/geometry.ts](../src/engines/masks/geometry.ts)
- 검증 [mask-advanced.test](../src/tests/mask-advanced.test.ts) · [mask-studio](../e2e/mask-studio.spec.ts) · [mask-precision](../e2e/mask-precision.spec.ts)

| ID      | 요구 기능       | 판정     | 실행 근거 또는 남은 제한 |
| ------- | --------------- | -------- | ------------------------ |
| F042-01 | Density         | COMPLETE | 위 회귀 묶음             |
| F042-02 | Feather         | COMPLETE | 위 회귀 묶음             |
| F042-03 | Transform       | COMPLETE | 위 회귀 묶음             |
| F042-04 | Copy and Paste  | COMPLETE | 위 회귀 묶음             |
| F042-05 | Gradient Mask   | COMPLETE | 위 회귀 묶음             |
| F042-06 | Mask Refinement | COMPLETE | 위 회귀 묶음             |
| F042-07 | 마스크 복제     | COMPLETE | 위 회귀 묶음             |
| F042-08 | 페더 0 복원     | COMPLETE | 위 회귀 묶음             |

## 043 · 패스

- 경로 `Paths · Pen` · [기존 기록](PHASE_043_REPORT.md)
- 구현 [engines/vector/model.ts](../src/engines/vector/model.ts) · [engines/vector/raster.ts](../src/engines/vector/raster.ts) · [services/vectorEditor.ts](../src/services/vectorEditor.ts) · [engines/vector/bezier.ts](../src/engines/vector/bezier.ts)
- 검증 [vector.test](../src/tests/vector.test.ts) · [vector-studio](../e2e/vector-studio.spec.ts) · [vector-scenes](../e2e/vector-scenes.spec.ts) · [vector-scale](../e2e/vector-scale.spec.ts)

| ID      | 요구 기능          | 판정            | 실행 근거 또는 남은 제한 |
| ------- | ------------------ | --------------- | ------------------------ |
| F043-01 | Pen Tool           | COMPLETE        | 위 회귀 묶음             |
| F043-02 | Curvature Pen Tool | COMPLETE        | 위 회귀 묶음             |
| F043-03 | Anchor Point       | COMPLETE        | 위 회귀 묶음             |
| F043-04 | Bézier Handle      | COMPLETE        | 위 회귀 묶음             |
| F043-05 | Compound Path      | COMPLETE        | 위 회귀 묶음             |
| F043-06 | Boolean Operations | COMPLETE        | 위 회귀 묶음             |
| F043-07 | Path Selection     | COMPLETE        | 위 회귀 묶음             |
| F043-08 | 벡터 단독 레이어   | FOUNDATION ONLY | 마스크·패스 모델만 지원  |

## 044 · 그룹과 클리핑

- 경로 `Layer → Clipping Stack` · [기존 기록](PHASE_044_REPORT.md)
- 구현 [engines/render/clipping.ts](../src/engines/render/clipping.ts) · [engines/render/groups.ts](../src/engines/render/groups.ts)
- 검증 [clipping-pixels](../e2e/clipping-pixels.spec.ts) · [clip-scenes](../e2e/clip-scenes.spec.ts) · [clip-studio](../e2e/clip-studio.spec.ts) · [clip-scale](../e2e/clip-scale.spec.ts)

| ID      | 요구 기능                       | 판정            | 실행 근거 또는 남은 제한              |
| ------- | ------------------------------- | --------------- | ------------------------------------- |
| F044-01 | Multi Clipping                  | COMPLETE        | 위 회귀 묶음                          |
| F044-02 | Clipping Stack                  | COMPLETE        | 위 회귀 묶음                          |
| F044-03 | Group Mask                      | COMPLETE        | 위 회귀 묶음                          |
| F044-04 | Nested Group                    | COMPLETE        | 위 회귀 묶음                          |
| F044-05 | Pass Through                    | COMPLETE        | 위 회귀 묶음                          |
| F044-06 | Group Isolation                 | COMPLETE        | 위 회귀 묶음                          |
| F044-07 | 편집 가능한 문자·도형 클립 원본 | FOUNDATION ONLY | 공통 합성 경로만 존재, 픽셀 범위 검증 |

## 045 · 조정

- 경로 `Layer → New Adjustment Layer` · [기존 기록](PHASE_045_REPORT.md)
- 구현 [engines/adjust/model.ts](../src/engines/adjust/model.ts) · [engines/adjust/render.ts](../src/engines/adjust/render.ts) · [services/adjustments.ts](../src/services/adjustments.ts) · [engines/adjust/curves.ts](../src/engines/adjust/curves.ts)
- 검증 [adjust.test](../src/tests/adjust.test.ts) · [adjust-controls](../e2e/adjust-controls.spec.ts) · [adjust-scenes](../e2e/adjust-scenes.spec.ts) · [adjust](../e2e/adjust.spec.ts) · [systems50](../e2e/systems50.spec.ts)

| ID      | 요구 기능               | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ----------------------- | -------- | ------------------------ |
| F045-01 | Brightness and Contrast | COMPLETE | 위 회귀 묶음             |
| F045-02 | Levels                  | COMPLETE | 위 회귀 묶음             |
| F045-03 | Curves                  | COMPLETE | 위 회귀 묶음             |
| F045-04 | Exposure                | COMPLETE | 위 회귀 묶음             |
| F045-05 | Vibrance                | COMPLETE | 위 회귀 묶음             |
| F045-06 | Hue and Saturation      | COMPLETE | 위 회귀 묶음             |
| F045-07 | Color Balance           | COMPLETE | 위 회귀 묶음             |
| F045-08 | Black and White         | COMPLETE | 위 회귀 묶음             |
| F045-09 | Photo Filter            | COMPLETE | 위 회귀 묶음             |
| F045-10 | Channel Mixer           | COMPLETE | 위 회귀 묶음             |
| F045-11 | Gradient Map            | COMPLETE | 위 회귀 묶음             |
| F045-12 | Selective Color         | COMPLETE | 위 회귀 묶음             |
| F045-13 | Invert                  | COMPLETE | 위 회귀 묶음             |
| F045-14 | Posterize               | COMPLETE | 위 회귀 묶음             |
| F045-15 | Threshold               | COMPLETE | 위 회귀 묶음             |
| F045-16 | Histogram               | COMPLETE | 위 회귀 묶음             |
| F045-17 | Adjustment Presets      | COMPLETE | 위 회귀 묶음             |
| F045-18 | 조정 레이어 마스크      | COMPLETE | 위 회귀 묶음             |

## 046 · 스마트 필터

- 경로 `Filter → Filter Gallery` · [기존 기록](PHASE_046_REPORT.md)
- 구현 [engines/filters/engine.ts](../src/engines/filters/engine.ts) · [engines/filters/model.ts](../src/engines/filters/model.ts) · [services/filters.ts](../src/services/filters.ts) · [engines/filters/detail.ts](../src/engines/filters/detail.ts)
- 검증 [smartFilters.test](../src/tests/smartFilters.test.ts) · [smart-scenes](../e2e/smart-scenes.spec.ts) · [smart-gallery](../e2e/smart-gallery.spec.ts) · [smart-masks](../e2e/smart-masks.spec.ts) · [smart-scale](../e2e/smart-scale.spec.ts)

| ID      | 요구 기능          | 판정     | 실행 근거 또는 남은 제한     |
| ------- | ------------------ | -------- | ---------------------------- |
| F046-01 | Gaussian Blur      | COMPLETE | 위 회귀 묶음                 |
| F046-02 | Box Blur           | COMPLETE | 위 회귀 묶음                 |
| F046-03 | Motion Blur        | COMPLETE | 위 회귀 묶음                 |
| F046-04 | Radial Blur        | COMPLETE | 위 회귀 묶음                 |
| F046-05 | Surface Blur       | COMPLETE | 위 회귀 묶음                 |
| F046-06 | Lens Blur          | PARTIAL  | 근사 보케                    |
| F046-07 | Sharpen            | COMPLETE | 위 회귀 묶음                 |
| F046-08 | Sharpen More       | COMPLETE | 위 회귀 묶음                 |
| F046-09 | Unsharp Mask       | COMPLETE | 위 회귀 묶음                 |
| F046-10 | Smart Sharpen      | PARTIAL  | 국소 대비와 헤일로 제어 근사 |
| F046-11 | High Pass          | COMPLETE | 위 회귀 묶음                 |
| F046-12 | Noise Reduction    | COMPLETE | 위 회귀 묶음                 |
| F046-13 | Add Noise          | COMPLETE | 위 회귀 묶음                 |
| F046-14 | Median             | COMPLETE | 위 회귀 묶음                 |
| F046-15 | Dust and Scratches | COMPLETE | 위 회귀 묶음                 |
| F046-16 | Emboss             | COMPLETE | 위 회귀 묶음                 |
| F046-17 | Find Edges         | COMPLETE | 위 회귀 묶음                 |
| F046-18 | Mosaic             | COMPLETE | 위 회귀 묶음                 |
| F046-19 | Pixelate           | COMPLETE | 위 회귀 묶음                 |
| F046-20 | Diffuse            | COMPLETE | 위 회귀 묶음                 |
| F046-21 | Oil Paint          | PARTIAL  | 근사 색상 군집               |
| F046-22 | Glowing Edges      | COMPLETE | 위 회귀 묶음                 |
| F046-23 | Filter Stack       | COMPLETE | 위 회귀 묶음                 |
| F046-24 | Filter Mask        | COMPLETE | 위 회귀 묶음                 |
| F046-25 | Filter Gallery     | COMPLETE | 위 회귀 묶음                 |
| F046-26 | 필터 설정 재편집   | COMPLETE | 위 회귀 묶음                 |
| F046-27 | 10K 문서           | BLOCKED  | 제품 상한 8192, 거부는 확인  |

## 047 · 채널과 텍스처

- 경로 `Image → Channels · Texture Lab` · [기존 기록](PHASE_047_REPORT.md)
- 구현 [engines/channels/packing.ts](../src/engines/channels/packing.ts) · [services/channels.ts](../src/services/channels.ts) · [engines/channels/png.ts](../src/engines/channels/png.ts)
- 검증 [channels.test](../src/tests/channels.test.ts) · [channels-scenes](../e2e/channels-scenes.spec.ts) · [channels-ui](../e2e/channels-ui.spec.ts) · [channels-preview](../e2e/channels-preview.spec.ts) · [channels-scale](../e2e/channels-scale.spec.ts)

| ID      | 요구 기능                          | 판정     | 실행 근거 또는 남은 제한 |
| ------- | ---------------------------------- | -------- | ------------------------ |
| F047-01 | RGB Composite                      | COMPLETE | 위 회귀 묶음             |
| F047-02 | Red Channel                        | COMPLETE | 위 회귀 묶음             |
| F047-03 | Green Channel                      | COMPLETE | 위 회귀 묶음             |
| F047-04 | Blue Channel                       | COMPLETE | 위 회귀 묶음             |
| F047-05 | Transparency                       | COMPLETE | 위 회귀 묶음             |
| F047-06 | Saved Alpha Channel                | COMPLETE | 위 회귀 묶음             |
| F047-07 | Channel Editing                    | COMPLETE | 위 회귀 묶음             |
| F047-08 | Channel Histogram                  | COMPLETE | 위 회귀 묶음             |
| F047-09 | Channel Calculations               | COMPLETE | 위 회귀 묶음             |
| F047-10 | Apply Image                        | COMPLETE | 위 회귀 묶음             |
| F047-11 | Split Channels                     | COMPLETE | 위 회귀 묶음             |
| F047-12 | Merge Channels                     | COMPLETE | 위 회귀 묶음             |
| F047-13 | Channel Packing                    | COMPLETE | 위 회귀 묶음             |
| F047-14 | Channel Unpacking                  | COMPLETE | 위 회귀 묶음             |
| F047-15 | ORM Texture                        | COMPLETE | 위 회귀 묶음             |
| F047-16 | RMA Texture                        | COMPLETE | 위 회귀 묶음             |
| F047-17 | Custom RGBA                        | COMPLETE | 위 회귀 묶음             |
| F047-18 | Normal Map Conversion              | COMPLETE | 위 회귀 묶음             |
| F047-19 | PBR Material Preview               | COMPLETE | 위 회귀 묶음             |
| F047-20 | Texture Export                     | COMPLETE | 위 회귀 묶음             |
| F047-21 | 개별 채널 수정 시 나머지 채널 보존 | COMPLETE | 위 회귀 묶음             |
| F047-22 | Alpha 0 영역의 RGB 데이터 유지     | COMPLETE | 위 회귀 묶음             |
| F047-23 | 데이터 텍스처의 감마 변환 방지     | COMPLETE | 위 회귀 묶음             |
| F047-24 | 채널 패킹 및 언패킹 왕복 정확성    | COMPLETE | 위 회귀 묶음             |
| F047-25 | ORM 채널 순서                      | COMPLETE | 위 회귀 묶음             |
| F047-26 | Green Channel 반전                 | COMPLETE | 위 회귀 묶음             |
| F047-27 | 노멀 벡터 정규화                   | COMPLETE | 위 회귀 묶음             |
| F047-28 | PNG 무손실 데이터 검증             | COMPLETE | 위 회귀 묶음             |

## 048 · 광도

- 경로 `Luminosity Studio` · [기존 기록](PHASE_048_REPORT.md)
- 구현 [engines/luma/engine.ts](../src/engines/luma/engine.ts) · [engines/luma/live.ts](../src/engines/luma/live.ts) · [services/luma.ts](../src/services/luma.ts)
- 검증 [luma.test](../src/tests/luma.test.ts) · [luma-ui](../e2e/luma-ui.spec.ts) · [luma-scenes](../e2e/luma-scenes.spec.ts) · [luma-scale](../e2e/luma-scale.spec.ts) · [master50](../e2e/master50.spec.ts)

| ID      | 요구 기능            | 판정     | 실행 근거 또는 남은 제한                                 |
| ------- | -------------------- | -------- | -------------------------------------------------------- |
| F048-01 | Highlights 1~6       | COMPLETE | 위 회귀 묶음                                             |
| F048-02 | Shadows 1~6          | COMPLETE | 위 회귀 묶음                                             |
| F048-03 | Midtones 1~6         | COMPLETE | 위 회귀 묶음                                             |
| F048-04 | Zone 0~10            | COMPLETE | 위 회귀 묶음                                             |
| F048-05 | Custom Range         | COMPLETE | 위 회귀 묶음                                             |
| F048-06 | Luminosity Curve     | COMPLETE | 위 회귀 묶음                                             |
| F048-07 | Static Mask          | COMPLETE | 위 회귀 묶음                                             |
| F048-08 | Dynamic Mask         | PARTIAL  | P1 수정 · 그룹 변경 재계산. 앞선 소스와 독립 알파만 허용 |
| F048-09 | Highlight Protection | COMPLETE | 위 회귀 묶음                                             |
| F048-10 | Shadow Protection    | COMPLETE | 위 회귀 묶음                                             |
| F048-11 | Exposure Blending    | PARTIAL  | 세 노출 및 이동 정렬, 잔상 보호 수동 보정                |

## 049 · 합성

- 경로 `Image → Composite Studio` · [기존 기록](PHASE_049_REPORT.md)
- 구현 [engines/composite/render.ts](../src/engines/composite/render.ts) · [engines/composite/geometry.ts](../src/engines/composite/geometry.ts) · [services/composite.ts](../src/services/composite.ts) · [engines/composite/weights.ts](../src/engines/composite/weights.ts)
- 검증 [composite.test](../src/tests/composite.test.ts) · [composite-ui](../e2e/composite-ui.spec.ts) · [composite-scenes](../e2e/composite-scenes.spec.ts) · [composite-scale](../e2e/composite-scale.spec.ts) · [systems50](../e2e/systems50.spec.ts)

| ID      | 요구 기능              | 판정     | 실행 근거 또는 남은 제한                |
| ------- | ---------------------- | -------- | --------------------------------------- |
| F049-01 | Auto Align             | PARTIAL  | 저대비·반복 무늬의 신뢰도 제한          |
| F049-02 | Auto Blend             | COMPLETE | 위 회귀 묶음                            |
| F049-03 | Feature Matching       | PARTIAL  | 저질감에서 대응점 부족                  |
| F049-04 | Perspective Alignment  | COMPLETE | 위 회귀 묶음                            |
| F049-05 | Panorama Stitching     | PARTIAL  | 시차·광각 접합 한계                     |
| F049-06 | Seam Detection         | PARTIAL  | 쌍 단위 경로                            |
| F049-07 | Multi-Band Blending    | COMPLETE | 위 회귀 묶음                            |
| F049-08 | Focus Stacking         | PARTIAL  | 국소 선명도 추정, 저대비 수동 보정      |
| F049-09 | Exposure Fusion        | COMPLETE | 위 회귀 묶음                            |
| F049-10 | Color Matching         | PARTIAL  | 작업 RGB 통계 기준                      |
| F049-11 | Lighting Matching      | PARTIAL  | 2D 추정                                 |
| F049-12 | Seamless Clone         | PARTIAL  | 유한 반복 근사                          |
| F049-13 | Shadow Integration     | PARTIAL  | 투영 근사                               |
| F049-14 | Reflection Integration | PARTIAL  | 평면 반사 근사                          |
| F049-15 | Composite Studio       | COMPLETE | 위 회귀 묶음                            |
| F049-16 | 임의 장면 자동 갱신    | PARTIAL  | 보관된 원본을 교체하고 그룹을 다시 계산 |
