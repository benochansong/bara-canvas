# PHASE 045 · 비파괴 조정 레이어 · 4.5.0-alpha

## 목적과 기존 경로

기존 레이어 효과와 스마트 오브젝트 필터는 소스 이미지를 처리했고 국소 리터치는 브러시 필드에 의존했다. 이번 목표는 합성된 하단 색을 읽는 독립적인 편집 단위를 제공하는 것이다. 창 → 조정과 레이어 → 새 조정 레이어에서 추가한다. 영문 기본 UI와 한국어 UI가 같은 상태를 사용한다.

## 연산별 결과

COMPLETE는 BARA RGB/8에서 아래 동작의 구현 및 시험을 마쳤다는 의미다. 외부 편집기와의 픽셀 동등성은 NOT RUN이다.

| 종류                    | 상태     | 계산과 범위                                                                                                                                                 |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brightness and Contrast | COMPLETE | 밝기를 더하고 127.5를 중심으로 대비의 양수 역수 곡선과 음수 선형 기울기를 적용                                                                              |
| Levels                  | COMPLETE | RGB 개별 입력점을 정규화하고 1/감마 거듭제곱 후 출력점 사이로 변환, 마지막에 공통 채널을 적용. 흑·백점은 채널별 경계, 회색점은 세 성분 평균으로 보내는 감마 |
| Curves                  | COMPLETE | 입력 순서를 보존하는 구간별 3차 Hermite. 양옆 할선의 부호가 바뀌면 접선 0, 같은 부호면 가중 조화평균. 끝점은 이웃 할선. 루프 없는 단일값 곡선               |
| Exposure                | COMPLETE | 선형 sRGB에서 2의 EV제곱을 곱하고 오프셋과 감마를 적용한 뒤 sRGB 인코딩                                                                                     |
| Vibrance                | COMPLETE | HSL 저채도에 더 강하게 작용하되 무채색 근방 감쇠. 29도 근처의 피부색 가중치로 증가량 조절. 실제 피부 분류 기능은 없음                                       |
| Hue and Saturation      | COMPLETE | 마스터와 여섯 범위의 원형 거리 및 양측 smoothstep 페더를 합산. 색 입히기는 공통 색조와 채도를 사용                                                          |
| Color Balance           | COMPLETE | 명도 y에서 (1−y)², 2y(1−y), y² 가중 RGB 이동. 광도 유지는 기존 블렌드 광도 복원 및 범위 보정 사용                                                           |
| Black and White         | COMPLETE | Rec.709 계수의 부호화 RGB 명도에 채도와 여섯 색상군 밝기 기여도를 더함. 틴트와 직접 드래그 지원                                                             |
| Photo Filter            | COMPLETE | 색상과 원본의 밀도 보간, 광도 복원 선택                                                                                                                     |
| Channel Mixer           | COMPLETE | 같은 원본에서 3×3 행렬과 상수항 계산. 단색은 첫 행을 공통 출력                                                                                              |
| Gradient Map            | COMPLETE | 명도를 정지점 사이에 매핑. 구간 중간점을 기준으로 두 구간 보간. 선형 RGB 옵션과 문서 좌표 기반 디더                                                         |
| Selective Color         | COMPLETE | 여섯 유채색 및 흰색·중간색·검정 가중치로 RGB에서 C/M/Y와 K를 감산. 상대는 이동 방향 여유량, 절대는 255 기준. CMYK 프로파일 분판 미지원                      |
| Invert                  | COMPLETE | 채널별 255−입력                                                                                                                                             |
| Posterize               | COMPLETE | N−1개 구간에서 최근접 단계로 양자화                                                                                                                         |
| Threshold               | COMPLETE | 명도가 경계값 이상이면 흰색, 아래면 검정                                                                                                                    |

## 데이터와 합성

- Layer의 adjustment 분기에 resourceId=null, parameterVersion=1, processingVersion=1, adjustment.kind와 전용 필드를 둔다. 콘텐츠와 썸네일 리비전을 갱신한다. 조정은 별도 이미지 복사본을 소유하지 않는다.
- 아래에서 위로 처리한다. 512² 타일의 straight RGBA를 읽고 원래 알파를 유지한다. 정상 모드에서는 RGB에만 원본과 보정값의 차이에 불투명도 × 채우기 × 래스터 × 벡터 × Blend If를 곱해 더한다. 다른 모드는 기존 색상 블렌드 함수와 채널 설정을 먼저 적용한다. 캔버스의 프리멀티플라이 왕복과 단계마다 8비트 반올림이 있다.
- 041~044의 선택 마스크, 반전·밀도·페더·연결, 벡터 경로와 이중 마스크를 사용한다. 선택 없음은 마스크 없는 전체 적용이다. 빈 선택 마스크는 효과가 0이다. 클리핑 내부는 먼저 불투명 색상판을 보정하고 기준 알파를 한 번 사용한다. 조정 자체에는 다음 클리핑의 기준 형상이 없다.
- 격리 그룹은 내부 색만, 통과 그룹은 배경까지 읽는다. 그룹 마스크와 불투명도는 통과 전후를 프리멀티플라이 공간에서 보간한다. 재정렬, 가시성, 복제, 마스크·클리핑은 기존 명령을 통한다. 채널 선택, 비교와 슬라이더 초안은 별도 상태이며 문서와 출력에 쓰지 않는다.
- 밝기·레벨·커브·노출·반전·포스터화의 채널별 256칸 Float32 LUT를 최대 192개 캐시한다. 동일한 개별 채널과 마스터 쌍만 재사용한다. 입력이 8비트 정수이므로 중간값은 직접 계산하고 별도 4096칸 표는 생략했다. 레이어 사이 LUT는 결합하지 않는다. 교차 채널은 직접 계산한다.

## 분석과 자동 조정

히스토그램은 256구간 RGB, 합성(세 채널 평균 빈도), 중첩, 명도를 제공한다. 투명 픽셀을 제외한다. 분포는 알파와 선택량으로 가중하며 표시 개수는 양의 면적을 가진 표본 수다. 문서, 하단 입력, 현재 출력, 활성 보정 자체 및 선택 영역을 구분한다. 그래프 높이에는 제곱근을 쓴다. 큰 문서는 메인 스레드가 타일을 합성하고 Worker가 누적한다. ID와 문서 리비전을 대조하고 이전 요청을 취소한다. 축소 표본은 긴 변 512, 전체 분석은 1:1이다.

자동 레벨은 채널별 분위수에서 양 끝의 과보정을 제한한다. 대비는 명도 폭과 중심을 사용한다. Auto Color는 채널 레벨에 근중성 중간톤의 평균을 이용해 감마를 0.72~1.38 사이로 제한한다. 중성 표본이 부족하면 레벨에 의존한다. 노출은 중앙값을 선형 18%로 보내되 ±3 EV로 제한한다. 자동 흑백은 색상군별 평균을 중간 회색 쪽으로 완화한다. 임계값은 Otsu 군간 분산 최대 구간에서 흰색에 포함되는 경계의 중간값을 사용한다. 클리핑 비율은 분위수 범위와 평탄 이미지 판정에 쓰며 Otsu는 전체 분포를 쓴다. 모두 편집 가능한 매개변수를 반환한다.

## 프리셋과 프로젝트

기본 보정 30종, 사진 필터 20색, 그라데이션 20종. 여러 보정은 통과 그룹에 추가한다. 사용자 프리셋은 브라우저별로 보관하며 이름 변경·복제·삭제·초기화와 .badjust / .badjustpack 파일 교환을 지원한다. 스키마, 값, 개수, 크기를 검증한다. 프로젝트는 기존 컨테이너에 adjustmentsV1을 선언한다. 구버전 문서는 기존 경로를 이용한다. 미지원 종류나 버전이면 파일 열기를 중단하고 원본 파일을 그대로 둔다. PSD는 결과를 평면화한다.

## 재현 검증

- Chrome 전체 Playwright 282건 통과(11.5분). 실행 시작 후 추가한 adjust-scenes, adjust-scale, adjust-controls의 4건도 같은 개발 서버에서 별도 통과했다. Prettier 전체 검사 통과.

- pnpm test --maxWorkers=2에서 49개 파일 907건 통과. 수치, 경계, 잘못된 값, 같은 좌표, 스키마, 투명도, 복제 독립성과 마이그레이션을 포함한다. 커브 표의 허용 오차는 0.0001, 선형 광량은 소수 6자리다.
- Chrome 개발 서버 A~F는 재현용 명암·피부색·반투명 패턴과 벡터 도형으로 인물, 외벽과 하늘, 장비와 배경, 링, 포스터, 흑백 복원 흐름을 구성했다. 59개 검사 통과. 12.5·25·50·100·200·400·800·1600%에서 경계를 렌더링하고 캔버스 유실과 빈 화면을 검사했다. PNG 재디코딩 최대 오차 0, JPEG RGBA 평균 절대 오차 0.837, 최대 38 (허용 평균 5 미만). 실제 인물의 피부 품질과 모든 배율의 지각적 밴딩 평가는 NOT RUN.
- 수정한 문제는 손 도구에서 분할선이 가려지던 현상, 적용 번역 누락, 겹친 채널 선택기를 집는 UI 시험이다. 임계값 기대치는 26~225의 중간 반올림값 126으로 정정하고 인접 빈도와 양 끝 사례를 추가했다.

## G · Chrome 측정

64×36 색상 차트를 문서 크기로 확대 배치했다. 5종 LUT 레이어를 반복하고 순서를 바꿔 재열기 결과를 바이트로 비교했다. 시간 단위는 ms다. 첫 화면과 재합성은 512×288, 타일은 원본 중앙 512×512, 히스토그램은 축소본과 Worker 시작을 포함한다. 저장+열기는 작은 원본 리소스 기준이다. JS 힙은 Chromium의 근사 관측값이며 GC와 다른 시험의 영향을 받는다. 10개 조건에서 커브·레벨 12회 편집, 히스토그램 도중 Undo 8회와 작업 취소, Redo 8회와 재분석을 함께 측정했다.

| 폭   | 개수 | 첫 화면 | 재합성 | 순서 변경 | 타일  | 분포 | 저장+열기 | 반복 편집 | 힙 전→후 MiB |
| ---- | ---- | ------- | ------ | --------- | ----- | ---- | --------- | --------- | ------------ |
| 1920 | 5    | 23.5    | 12     | 10.8      | 21.2  | 147  | 735       | —         | 31→34        |
| 1920 | 10   | 23.4    | 20.9   | 22.9      | 38.1  | 147  | 534       | 780       | 34→34        |
| 1920 | 20   | 39.1    | 42     | 41        | 66.7  | 168  | 546       | —         | 34→126       |
| 1920 | 50   | 109.1   | 102.3  | 105.3     | 170.6 | 211  | 625       | —         | 126→244      |
| 3840 | 5    | 10.9    | 10.3   | 9.9       | 21.2  | 109  | 482       | —         | 244→48       |
| 3840 | 10   | 18.1    | 18.7   | 20.3      | 37.7  | 115  | 605       | 647       | 48→120       |
| 3840 | 20   | 36.9    | 34.6   | 42.9      | 63.8  | 174  | 545       | —         | 120→58       |
| 3840 | 50   | 101     | 103.2  | 110.8     | 185.1 | 231  | 889       | —         | 58→125       |
| 7680 | 5    | 11.2    | 13.4   | 14        | 22.7  | 127  | 535       | —         | 125→150      |
| 7680 | 10   | 22.6    | 21.2   | 21.4      | 35.5  | 140  | 496       | 535       | 150→82       |
| 7680 | 20   | 37.9    | 35     | 23.5      | 60    | 146  | 484       | —         | 82→58        |
| 7680 | 50   | 94.1    | 98.9   | 67.5      | 153.8 | 204  | 665       | —         | 58→124       |

고해상도는 PARTIAL이다. 한 변 8192px 제한으로 10000²는 BLOCKED이며 안전한 거부를 시험했다. 8K 전체 화면을 50개 복합 연산으로 내보내는 시험과 메모리 고갈 강제 주입은 NOT RUN이다. 8비트 RGB 양자화, 휴리스틱 피부색 및 중성 분석, 외부 형식 호환성 한계가 남는다.

## 배포본과 버전

- TypeScript, ESLint와 프로덕션 빌드 통과. 정적 감사는 모듈 513개, 소스 순환 0건, findings 0건이다. 기존 블렌딩 패널 버튼 1건은 자동 검토 목록에 남아 있다. Rollup에서는 formats와 geometry 청크 순환, 묶음 크기, Zod 주석 경고가 있었다.
- 1280×720에서 15종 속성 생성·입력·초기화·삭제 및 가로 넘침, 한·영 전환, 색상 선택, 커브 드래그, Esc 취소, 한 번의 Undo와 Redo, 분할, 프리셋 적용을 시험했다.
- 로컬 ZIP을 풀고 Chrome, Edge, Chromium, Firefox, WebKit에서 기본 흐름 13개씩을 확인했다. 044 North Cape 문서에 자연 채도와 커브를 더해 비교 모드에서 저장하고 재열었다. 기존 5개와 새 조정 2개, 제어점 4개, 비교 상태 제외, 재편집, 초기화까지 5종 모두 통과했다. 전용 시험 콘솔 오류와 페이지 오류는 0건이었다.
- 목표 4.5.0-alpha의 비파괴 조정 편집과 웹 빌드를 달성했다. 대용량 제한은 위 표와 같다. 다음 단계는 [스마트 필터 준비](PHASE_046_PREPARATION.md)에서 다룬다.

## 변경 내역

수정 파일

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
- `src/core/layer/clipping.ts`
- `src/core/layer/comps.ts`
- `src/core/layer/model.ts`
- `src/core/layer/operations.ts`
- `src/core/layer/registry.ts`
- `src/engines/file/output.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/engines/image/geometry.ts`
- `src/engines/library/archive.ts`
- `src/engines/render/compositor.ts`
- `src/engines/render/regions.ts`
- `src/engines/transform/selection.ts`
- `src/i18n/messages.ts`
- `src/services/brush.ts`
- `src/services/merge.ts`
- `src/workspace/layout/model.ts`
- `src/workspace/menus/MenuBar.tsx`
- `src/workspace/panels/Dock.tsx`
- `src/workspace/panels/layers/Panel.tsx`
- `src/workspace/viewport/Canvas.tsx`

추가 파일

- `e2e/adjust-controls.spec.ts`
- `e2e/adjust-scale.spec.ts`
- `e2e/adjust-scenes.spec.ts`
- `e2e/adjust.spec.ts`
- `src/engines/adjust/color.ts`
- `src/engines/adjust/curves.ts`
- `src/engines/adjust/histogram.ts`
- `src/engines/adjust/input.ts`
- `src/engines/adjust/model.ts`
- `src/engines/adjust/presets.ts`
- `src/engines/adjust/render.ts`
- `src/services/adjustments.ts`
- `src/tests/adjust.test.ts`
- `src/workers/adjust.worker.ts`
- `src/workspace/adjust/Editor.tsx`
- `src/workspace/adjust/Overlay.tsx`
- `src/workspace/adjust/Properties.tsx`
- `src/workspace/adjust/chooser.tsx`
- `src/workspace/adjust/controls.tsx`
- `src/workspace/adjust/graph.tsx`
- `src/workspace/adjust/looks.tsx`
- `src/workspace/adjust/session.ts`
- `src/workspace/adjust/style.css`
- `docs/PHASE_045_REPORT.md`
- `docs/PHASE_046_PREPARATION.md`
