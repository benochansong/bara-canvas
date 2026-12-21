# PHASE 039 · 흐림, 선명 효과와 문지르기

## 1–4. 개요, 작업 결과, 파일

BARA CANVAS 3.9.0-alpha는 브러시로 칠한 영역의 색상, 질감 또는 마스크 값을 바꾼다. 기존 프로젝트 1.0.0을 읽으며 새 조정 레이어가 있는 경우 필수 기능 localFilterV1을 기록한다. 입력과 합성, 히스토리와 파일 처리를 기존 경로 위에 확장했다. 사용자 파일을 서버에 보내지 않았다.

신규 20개 파일

`docs/LOCAL_FILTER_ENGINE.md`, `docs/PHASE_039_REPORT.md`, `docs/PHASE_040_PREPARATION.md`, `docs/SMUDGE_ENGINE.md`, `e2e/filter-load.spec.ts`, `e2e/filter-scenes.spec.ts`, `e2e/filter-ui.spec.ts`, `src/engines/local/analysis.ts`, `src/engines/local/analysis.worker.ts`, `src/engines/local/cache.ts`, `src/engines/local/convolution.ts`, `src/engines/local/coverage.ts`, `src/engines/local/filter.ts`, `src/engines/local/model.ts`, `src/engines/local/smudge.ts`, `src/engines/local/stroke.ts`, `src/services/local.ts`, `src/stores/local.ts`, `src/tests/filter.test.ts`, `src/workspace/local/Panel.tsx`

수정 40개 파일

`CHANGELOG.md`, `README.md`, `docs/ALPHA_RELEASE_NOTES.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/PERFORMANCE_REPORT.md`, `docs/USER_GUIDE_EN.md`, `docs/USER_GUIDE_KO.md`, `e2e/retouch-project.spec.ts`, `package.json`, `src/app/App.tsx`, `src/core/commands/layers.ts`, `src/core/layer/model.ts`, `src/engines/brush/engine.ts`, `src/engines/file/project/migration.ts`, `src/engines/file/project/validation.ts`, `src/engines/library/archive.ts`, `src/engines/render/compositor.ts`, `src/engines/render/regions.ts`, `src/engines/retouch/render.ts`, `src/i18n/messages.ts`, `src/services/brush.ts`, `src/stores/dynamics.ts`, `src/stores/library.ts`, `src/stores/retouch.ts`, `src/stores/workspace.ts`, `src/workspace/brush/Overlay.tsx`, `src/workspace/healing/Button.tsx`, `src/workspace/layout/menus.tsx`, `src/workspace/layout/model.ts`, `src/workspace/layout/store.ts`, `src/workspace/panels/Dock.tsx`, `src/workspace/panels/layers/Panel.tsx`, `src/workspace/refine/Entry.tsx`, `src/workspace/retouch/Overlay.tsx`, `src/workspace/retouch/Panel.tsx`, `src/workspace/retouch/retouch.css`, `src/workspace/tools/Options.tsx`, `src/workspace/tools/Toolbar.tsx`, `src/workspace/viewport/Canvas.tsx`

## 5–12. 흐림과 선명화

- **COMPLETE** · Gaussian, Soft, Edge Preserving, Surface, Directional 5개를 지원한다. 가우시안 반경 0~250px, 자동 시그마 약 r/3 또는 직접 지정이다. 수평·수직 분리, 가장자리 복제와 알파 가중 정규화를 적용한다. 자동 반경 36 초과만 세 번의 박스 근사를 사용한다. 표면 반경은 1~100px이며 색·명도 거리 문턱을 쓴다. 경계 보호는 양방향 가중치의 축별 근사다.
- **COMPLETE** · Unsharp Mask는 원본과 저주파의 차에 적용량 0~500%를 곱한다. High Pass는 중간톤에 가중한다. 세 반경의 세부 무늬는 각각 조절한다. 국소 분산·기울기와 평탄부 보호, 부드러운 한계값, 밝은 쪽과 어두운 쪽의 범위 제한을 둔다. 기본은 선형 명도와 색역을 보호하는 설정이다. 기존 디테일의 대비가 바뀐다.
- **COMPLETE** · 이전 획·도구 진입 전 기준, 전후 보기, 수직·수평 분할, 나란히 보기, 차이, 마스크, 고주파와 경계 지도를 제공한다. 분석 Worker가 쓰는 화면은 저장·내보내기에 들어가지 않는다. [알고리즘, 식과 캐시 정책](LOCAL_FILTER_ENGINE.md)을 참조한다.

## 13–17. 색상 이동

- **COMPLETE** · 일반, 부드러운 혼합, 방향으로 끌기, 색상 혼합, 손가락 페인팅, 질감 문지르기 6개 모드다. 위치·회전·크기 변화를 좌표에 적용한다. 도장 단위로 이전과 다음 RGBA 버퍼를 교환한다. 제자리 클릭은 기본 모드에서 아무것도 바꾸지 않는다. 선택 밖에서의 색 채취를 별도로 끌 수 있다.
- **FOUNDATION ONLY** · 선형 RGB에서 색상 채취, 물감 적재량, 혼합, 습윤도, 유지력과 거리별 감쇠를 계산한다. 물과 안료의 물리 반응은 구현하지 않았다. [문지르기 처리와 확장](SMUDGE_ENGINE.md)을 참조한다.

## 18–23. 레이어, 입력과 저장

| 기능                | 상태와 재현                                                                                                                                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 선택, 마스크와 알파 | COMPLETE. 0/64/128/255 선택값을 양자화한 예상값과 대조했다. 세 도구 모두 기존 레이어 마스크의 회색 값만 편집할 수 있다. 반투명 파란 원과 숨겨진 빨강으로 색 번짐을 검사했다.                                                  |
| 필압과 사용자 팁    | PARTIAL. 기존 압력 곡선·크기·흐름·회전·방향·속도·안정화, 사용자·이중 팁 면적과 연동한다. 필압 강도와 최소값이 있다. 색상 지터는 끈다. 합성 펜 입력을 시험했다. 실물 펜과 모든 팁 조합은 NOT RUN이다.                          |
| 출력                | PARTIAL. 현재, 복제, 레이어 마스크는 세 도구에 적용한다. 흐림과 선명화만 아래 합성을 다시 읽는 국소 필터 마스크와 별도 래스터 보정 레이어를 지원한다. 스머지 설정은 사후 편집할 수 없다.                                      |
| 명령과 복구         | COMPLETE. 한 획 한 기록, 결과가 같은 획 건너뛰기, Esc, 이전·이후 타일 복원. Alt를 놓아도 처음 선택한 동작을 따른다.                                                                                                           |
| 프로젝트 통합       | COMPLETE. 복제 → 점 복원 → 패치 → 닷지·번·스펀지 → 국소 흐림과 선명화 → 문지르기 → 세 종류의 마스크 편집 → 3회 취소와 재실행 → 저장·닫기·다시 열기. 합성과 PNG 전 채널 불일치 0, JPEG 생성, 두 필터 재편집과 원복을 확인했다. |

## 24–25. 실제 실행

- Windows, Node 24.22.3, pnpm 11.25.0. `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm qa:audit`, `pnpm build`, `pnpm package:web` 통과. 456개 모듈에 순환 의존성 0건, 검사 경고 0건. 로컬 표본을 읽던 fetch 메서드는 readSource로 바꿨다. Vite의 큰 청크 경고와 외부 패키지 주석 경고가 남는다.
- `pnpm test --maxWorkers=2` 41파일 698개 통과, 0개 실패. Chrome 전체 244개와 별도 합성 장면 1개가 통과했다. 마지막 캐시 변경 뒤 관련 15개를 다시 통과했다. 중복을 제외하면 브라우저 시험 245개, 미해결 실패 0개다. 1280×720, 1366×768, 1920×1080, 2560×1440, 3840×2160에서 패널, 설정, 한영 전환, 분석 화면과 포인터를 시험했다. 상단 옵션은 좁은 창에서 가로 스크롤된다.
- 압축을 해제한 94개 항목의 로컬 ZIP에서 Chrome 159, Edge 159, Chromium 161, Firefox 162, WebKit 27.2의 기본 절차 13개와 별도 등대 예제의 복제, 문지르기, 손가락 페인팅, 흐림·선명화 마스크, 비교, 파일 다운로드, 재열기, 5개 레이어, 강도 재편집과 취소·재실행을 확인했다. 브라우저 콘솔 오류 0건. Windows의 WebKit을 macOS Safari와 동일시하지 않는다.
- 프로젝트 루트에서 `pnpm.cmd dev`로 실행한다. 새 환경은 먼저 `pnpm.cmd install --frozen-lockfile`을 실행한다. 로컬 `release/BARA-CANVAS-3.9.0-alpha-web.zip`을 풀고 `python -m http.server 4173 --bind 127.0.0.1 --directory app`으로 시작해 [편집기](http://127.0.0.1:4173/)를 연다. 예제와 화면은 `release/BARA-CANVAS-039-North-Cape.bcanvas`, `release/BARA-CANVAS-039-comparison.png`에 있다.

## 26. 이미지 품질

실제 사진 대조는 NOT RUN이다. 합성 차트와 직접 그린 8가지 장면을 사용했다. 수치는 필터 자체를 분리해 확인하기 위해 완전 적용한 128×21 회색 차트 중앙 행의 8비트 값이다. 일반 획에서는 설정한 강도와 범위만큼 줄어든다.

| 차트와 측정                               | 측정값                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 평탄 RGB 120/150/180, 알파 128            | 두 패스 후 전 채널 일치. 일정한 회색 하이 패스 잔차 0                                                                                                              |
| 흑백 경계, 가우시안 5                     | 최대 인접차 255 → 48, 25~230 내부의 전이 폭 0 → 5px, 평균 127.5 → 129.99                                                                                           |
| 1px 선                                    | 대비 120 → 흐림 45, 선명화 138                                                                                                                                     |
| 체크무늬                                  | 인접 차 제곱 평균 14400 → 0. 선형 혼합으로 인코딩한 평균 130 → 146                                                                                                 |
| 고주파 줄무늬                             | 인접 차 제곱 평균 679.11 → 흐림 1.49, 선명화 875.16                                                                                                                |
| 흑백 램프와 저주파 기울기                 | 흐림 전후 평균 127과 105.875 유지                                                                                                                                  |
| 회색 경계 70/190                          | 기본 선명화 대비 120 → 139. 적용량 250%, 한계 0에서 테두리 억제 해제 → 최대 보호 시 밝은 초과 30 → 0, 어두운 초과 70 → 0                                           |
| 평탄 노이즈                               | 적용량 250%, 한계 0, 테두리 억제 해제 시 노이즈 보호 전후 분산 28.34 → 7.11. 원본 4.04. 기본 선명화 4.04                                                           |
| 두 색 경계                                | 좌우 반대 방향으로 색 이동, 정지 시 유지, 동일 입력 반복 일치, 전경색 비활성 시 평탄 영역 불변                                                                     |
| 피부·눈·배경·창틀·머리카락·물감·불꽃·금속 | 각각 바뀐 채널 바이트 2850, 180, 44611, 430, 1707, 22471, 17404, 10334. 알파 변경 0. 반전 선택으로 보호한 피사체 안쪽 변경 0. 배경·머리카락·불꽃 PNG 재디코딩 일치 |

## 27–28. 성능, 메모리와 해결한 문제

- [32개 조건 전체 결과](PERFORMANCE_REPORT.md). 8K 100px에서 가우시안 20.2ms, 표면 40ms, 언샵 21ms, 문지르기 8.8ms, 추적한 버퍼 최대 4.16MiB다. 5000px에서는 각각 6801, 12342.1, 8970, 4122.2ms와 314.28MiB다. 문지르기 두 평면과 오차 합계는 최대 9MiB다. 전체 프로세스 메모리는 측정하지 않았다.
- 선택 없는 획의 적용 범위를 단일 반복으로 바꾸고 마지막 한 획만 보관했다. 5000px 기록 시간 2098.2 → 245.2ms. 512² 분석 Worker 93ms. Chrome에서 WebGL2 컨텍스트와 WebGPU API 노출을 확인했다. 계산은 CPU다.
- 레이어 검색과 도구 판별 이름 충돌, 표본 좌표 반환 형식, 히스토리 변경 뒤 잘못된 화면 위치를 사용한 시험을 수정했다. 선명화는 한계값 미만인 점의 중앙과 경계를 구분했다. 부분 선택은 양자화된 결과를 선형으로 되돌려 비율을 재는 대신, 기대하는 8비트 값을 계산해 직접 일치시켰다.
- WebKit에서 편집 마스크 반경 31px 획이 첫 5초 대기를 넘었다. 재측정 6220ms. 같은 하위 레이어의 필터 계산을 반복하지 않도록 바이트 비교와 32MiB 상한을 추가했다. 같은 예제에서 WebKit의 입력 시작부터 4번째 레이어 표시까지 1647ms를 관측했다. 각 1회 측정이며 시스템 부하가 동일하지 않았다.

## 29–31. 사용 순서, 제한과 다음 단계

1. **K**로 필터 브러시를 열고 **Shift+K**로 흐림, 선명 효과, 문지르기를 순환합니다. 왼쪽 물방울 버튼을 한 번 더 누르거나 우클릭해도 됩니다. **창 → 필터 브러시 설정**에서 프리셋, 팁, 필압과 미리보기를 고르세요. 대괄호로 크기를 바꾸고 Shift를 함께 누르면 경도를 바꿉니다.
2. **배경 흐림**에서는 피사체를 선택한 뒤 선택을 반전하세요. 가우시안 흐림의 반경을 5px부터 높이고 배경에 칠합니다. 경계를 보호하려면 표면 흐림에서 색상과 명도 한계값을 낮춥니다. 자동 시그마는 반경의 약 1/3입니다.
3. **눈과 창틀**에는 선명 효과를 고르고 작은 팁으로 칠합니다. 먼저 반경 1.5px, 강도 30%로 100% 확대에서 확인하세요. 고급 설정에서 노이즈 보호와 테두리 억제를 조절합니다. Alt를 누른 채 칠하면 한 획만 흐림과 선명 효과가 서로 바뀝니다.
4. **색상 혼합**은 문지르기로 한 색 안에서 시작해 다른 색 쪽으로 끕니다. 색상 채취를 낮추면 시작색이 오래 갑니다. 손가락 페인팅을 켜거나 Alt를 눌러 전경색을 싣고 감쇠 거리로 색이 사라지는 속도를 바꿉니다. 투명한 곳으로 색을 옮기려면 알파 잠금을 풀고 투명도에도 적용을 고릅니다.
5. **필터 출력**에서 국소 필터 마스크를 고르면 아래 레이어의 합성에 흐림이나 선명 효과를 적용합니다. 레이어를 다시 선택하고 필터 설정 불러오기 → 값 변경 → 필터 설정 적용 순서로 수정하세요. 설정을 바꾼 채 먼저 칠하면 새 레이어가 생깁니다. 레이어 마스크 출력은 기존 회색 마스크만 바꿉니다. 문지르기는 복제 레이어로 시작하고 다음 획부터 현재 레이어로 바꾸면 원본을 따로 보존할 수 있습니다.
6. 분할선을 끌어 비교하세요. 나란히 보기는 비교 전용입니다. Esc로 획을 취소하거나 비교를 닫습니다. Ctrl+Z와 Ctrl+Shift+Z로 되돌리거나 다시 실행합니다. **.bcanvas**에는 필터 마스크와 설정이 남고 PNG에는 합성 이미지가 담깁니다.

더 큰 팁에서 저장소 해상도는 512²로 고정된다. 직접 수정은 잠금이 풀린 래스터와 활성 마스크에 한정한다. 복제 출력은 클리핑 관계, 그룹과 스마트 원본에 제한이 있다. 별도 보정 레이어는 투명도 유지 시 불투명한 표본만 사용한다. 중첩 필터, 큰 반경, 큰 도장에서 프레임 지연이 남는다. 복합 그룹 경계를 가로지르는 필터, 개별 조정 자체의 클리핑, 실물 펜·인쇄 색상 관리는 검증하지 않았다. [다음 단계의 통합 검증표](PHASE_040_PREPARATION.md)에 이월했다.
