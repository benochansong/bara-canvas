# PHASE 034 · 사용자 브러시와 라이브러리

BARA CANVAS 3.4.0-alpha · Windows, Node 24, pnpm 11.25

## 1–2. 범위와 사용법

기존 레이어·필압·브러시 엔진에 이미지와 선택 영역으로 만든 팁, 반복 패턴, 색상 도장, 텍스처와 라이브러리를 연결했다. 렌더 경로는 미리보기와 실제 레이어가 공유한다. 설정·이력·파일은 별도로 관리한다. 실제 래스터 픽셀을 저장하므로 브러시를 삭제해도 프로젝트 그림은 유지된다.

1. `pnpm.cmd install --frozen-lockfile` 후 `pnpm.cmd dev`를 실행하고 출력된 로컬 주소를 연다. 패키지는 [README](../README.md)의 로컬 서버 방식으로 실행한다.
2. 투명 레이어에서 무늬를 그려 선택하고 편집 → 브러시 사전 설정 정의를 연다. 레이어·선택 메뉴 또는 창 → 브러시 → 새 브러시에서도 시작할 수 있다. 외부 이미지는 라이브러리에 끌어 놓는다.
3. 브러시 유형, 자르기, 크기, 간격, 분산과 색상을 조절한다. 편집 → 패턴 정의로 반복용 이미지를 만들 수 있다. 원본 타일에 이음매가 있다면 반복 결과에도 보인다.
4. 이름과 태그를 입력해 저장 및 사용을 누른다. 보기에서 별표를 누르면 즐겨찾기다. 우클릭으로 복제, 수정, 이동, 삭제 또는 기본값 복원이 가능하다.
5. 하나를 골라 내보내면 .bbrush, Ctrl로 여러 개를 선택하면 .bbrushpack이다. 라이브러리 백업에서 분류 또는 전체도 내보낼 수 있다. 파일 → 가져오기 → 브러시에서 중복 처리 방식을 확인한 뒤 적용한다.

## 3–4. 파일 목록

신규 파일은 이 보고서와 `docs/BBRUSHPACK_FORMAT.md`, `docs/BBRUSH_FORMAT.md`, `docs/PHASE_035_PREPARATION.md`, `e2e/library-load.spec.ts`, `e2e/library-scenes.spec.ts`, `e2e/library-ui.spec.ts`, `src/engines/library/archive.ts`, `src/engines/library/catalog.ts`, `src/engines/library/collection.ts`, `src/engines/library/definition.ts`, `src/engines/library/extract.ts`, `src/engines/library/extract.worker.ts`, `src/engines/library/preview.ts`, `src/engines/library/procedural.ts`, `src/engines/library/shader.ts`, `src/engines/library/source.ts`, `src/engines/library/vault.ts`, `src/i18n/library.ts`, `src/stores/library.ts`, `src/tests/library.test.ts`, `src/workspace/library/Editor.tsx`, `src/workspace/library/Exchange.tsx`, `src/workspace/library/Fields.tsx`, `src/workspace/library/Library.tsx`, `src/workspace/library/library.css`이다.

수정 파일은 `CHANGELOG.md`, `README.md`, `docs/ALPHA_RELEASE_NOTES.md`, `docs/ARCHITECTURE.md`, `docs/FEATURE_MATRIX.md`, `docs/KEYBOARD_SHORTCUTS.md`, `docs/KNOWN_ISSUES.md`, `docs/PROJECT_FORMAT.md`, `docs/USER_GUIDE_EN.md`, `docs/USER_GUIDE_KO.md`, `package.json`, `src/app/App.tsx`, `src/engines/brush/composite.ts`, `src/engines/brush/dynamics.ts`, `src/engines/brush/engine.ts`, `src/engines/file/project/compression.ts`, `src/i18n/messages.ts`, `src/services/brush.ts`, `src/workspace/brush/Controls.tsx`, `src/workspace/brush/Drawing.tsx`, `src/workspace/brush/Group.tsx`, `src/workspace/brush/Pad.tsx`, `src/workspace/brush/Panel.tsx`, `src/workspace/brush/Preview.tsx`, `src/workspace/menus/MenuBar.tsx`, `src/workspace/panels/layers/Panel.tsx`, `src/workspace/selection/Menus.tsx`이다.

## 5–6. 팁 만들기

현재 레이어, 선택 범위, 보이는 합성, 도형, PNG·JPEG·WebP를 입력으로 사용한다. 선택 알파는 캡처에 한 번만 반영한다. 파일은 실제 형식과 확장자, 해상도를 검사한다. 원본을 읽기 전 64 MiB, 변 16384, 총 33554432픽셀을 제한한다. 캡처와 재표본화는 최대 4096px다. 작업자는 회색조에서 (1 − 밝기) × 원본 알파, 반전 회색조에서 밝기 × 원본 알파를 구한다. 알파, 임계값, 색상 보존 모드도 지원한다. 밝기·대비·감마, 흰색·검은색 제거, 자르기, 좌우 및 상하 반전, 회전, 가장자리, 비율, 최근접 또는 알파 가중 보간을 적용한다. 폭과 높이의 0은 자동값이다. 기본 긴 변은 최대 512px다. 도장은 한 번 또는 경로에 반복해 찍는다.

## 7–10. 재질 합성

- 텍스처는 문서, 브러시, 각 팁, 진행 방향 기준이다. 스케일·회전·오프셋, 명암, 반전과 필압 깊이를 적용한다. 깊이가 0이면 기존 피복을 유지한다. 100% 곱하기에서 0.8 × 0.5는 0.4다. 10가지 절차적 질감과 9가지 패턴, 사용자 이미지, 양축 반복·반사·문서 정렬을 지원한다.
- 이중 브러시는 보조 팁의 크기, 위치, 개수, 간격, 회전, 반전, 분산에 따라 표본의 최대 피복을 구한다. 곱하기·교차·어둡게·빼기를 강도에 따라 섞는다. 기본 외곽의 0을 보존한다. 보조 팁을 별도 색상 획으로 그리지 않는다.
- 분산은 진행 방향과 수직 축을 사용한다. 시드, 도장 순번과 하위 인덱스, 항목별 난수로 위치·개수·크기·각도와 반전을 결정한다. 기본 개수는 최대 16개다.
- 전경과 배경을 고정값, 무작위, 필압, 기울기, 속도, 이동 거리로 섞고 HSV와 불투명도를 조절한다. 원본 색상 유지 시 이미지의 RGB가 우선한다. 마스크는 전경 명도와 피복을 사용한다. 픽셀 연필은 격자 경로를 따른다. 그린 결과는 기존 스트로크 하나로 취소·재실행한다.

## 11–13. 기본 브러시 49종

영어와 한국어 이름을 제공한다. 외부 브러시 파일은 사용하지 않았다. 엔진에서 352 × 124의 고정 경로로 그려 지우개를 포함한 49개가 모두 픽셀을 변경했고 결과가 각각 달랐다.

| 분류             | 실제 표시 이름                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| 기본 6           | Hard Round, Soft Round, Medium Round, Hard Ellipse, Soft Ellipse, Flat Brush                                 |
| 선화·연필·제도 6 | Fine Line, Sketch Pencil, Ink Pen, Pressure Pen, Calligraphy, Technical Pen                                  |
| 페인팅·수채화 7  | Soft Shading, Hard Painting, Flat Painting, Dry Brush, Blending Texture, Concept Art Brush, Watercolor Style |
| 종이·질감 6      | Fine Paper, Rough Paper, Canvas Fabric, Charcoal Grain, Pencil Grain, Crosshatch                             |
| 자연 6           | Grass, Thin Grass, Leaf Scatter, Tree Foliage, Cloud, Flower Petals                                          |
| 효과 6           | Star Scatter, Spark Particles, Snow, Dust, Smoke Texture, Light Dots                                         |
| 모발 4           | Fine Hair, Hair Strands, Short Fur, Long Fur                                                                 |
| 픽셀 4           | Pixel Pencil 1px, Pixel Pencil 2px, Square Pixel 4px, Pixel Eraser                                           |
| 지우개 4         | Hard Eraser, Soft Eraser, Precision Eraser, Pressure Eraser                                                  |

다중 키워드, 분류·태그·설명·작성자, 사용자 항목, 최근 30개, 즐겨찾기, 이름·날짜·분류·수동 정렬을 제공한다. 기본 브러시 편집은 사본을 만든다. 분류를 지우면 그 안의 항목은 내 브러시로 이동한다.

## 14–16. 저장과 이식

IndexedDB의 bara.brushes에 카탈로그와 불변 픽셀을 원자적으로 저장한다. 참조가 끊긴 에셋을 삭제한다. 버전 없는 기존 설정에는 기본 보기를 채우고 v1 손상 시 유효한 메타데이터 사본을 시도한다. 저장소가 지워지면 복구용 외부 백업이 필요하다. 사이트 주소나 프로필이 다르면 별개 라이브러리다.

[.bbrush](BBRUSH_FORMAT.md)와 [.bbrushpack](BBRUSHPACK_FORMAT.md)은 스키마 1의 ZIP이다. RGBA8을 그대로 보존한다. 이미지 팁만 PNG로 따로 내보낼 수도 있다. 프로젝트 안에 개인 라이브러리를 저장하지 않는다.

## 17. 외부 호환성

PNG, JPEG, WebP는 일반 이미지 입력만 지원한다. 별도의 필압·산포 정보는 없으므로 설정은 사용자가 정한다. ABR, GBR, GIH 가져오기는 미지원이다.

- 설치된 MIT 라이선스 ag-psd 34.2.8의 [ABR 판독기](https://github.com/Agamnentzar/ag-psd/blob/master/src/abr.ts)는 주요 버전 1, 2 및 6·7·9·10의 일부 레코드를 읽는다. 표본과 설정의 BARA 매핑은 구현·검증하지 않았다.
- [GIMP GBR](https://developer.gimp.org/core/standards/gbr/)의 v2는 헤더, 간격과 그레이 또는 RGBA 래스터가 있다. [GIH](https://developer.gimp.org/core/standards/gih/)는 텍스트 헤더와 여러 GBR을 인덱싱한다. 기존 프로젝트에는 두 형식의 리더가 없다. 라이브러리나 외부 자산을 추가하지 않았다.

## 18–19. 가져오기와 복구

PNG, JPEG, WebP 파일 입력, 편집, 별표, 복제·개명·삭제, 새로고침 후 .bbrush 내보내기와 별도 브라우저 컨텍스트 재수입을 검사했다. 사용자 5개와 전체 54개를 각각 독립 DB에 복원해 공용 팁, 텍스처, 보조 팁, 분류, 태그, 곡선, 색상·분산 설정과 동일 경로·시드 1022의 픽셀 일치를 확인했다. 잘못된 압축, 누락 참조, 범위 오류, 취소된 요청과 모의 용량 초과를 검사했다. 또한 배포 ZIP의 별도 Chrome 프로필에서 자연 6종 팩을 가져온 뒤 깨진 팩의 적용을 거절해 55개가 유지되는지 확인했다. 해당 테스트 프로필에서 v1 카탈로그만 손상시킨 뒤 재실행해 로컬 사본으로 55개가 복구되고 안내가 나타나는 것을 확인했다. 실제 개인 저장소를 변경하지 않았다.

## 20–21. 검증과 빌드

- Vitest 34개 파일, 592개 통과, 0개 실패. 형식, 타입, 린트, qa:audit 검사에서 순환 참조와 신규 오류가 없었다. 라이브러리 전용 Playwright 5개는 모두 통과했다. Chrome 전체 204개 중 첫 실행은 203개 통과, 1개 실패였다. 선택 영역이 없을 때 정의 메뉴를 표시하지 않도록 고쳤다. 기존 선택 도구와 새 브러시 검사 8개를 다시 실행해 모두 통과했다. 중복 제외 204개 통과, 남은 실패 0개다.
- 나뭇잎 선택·분산, 게임용 효과, 합성된 건물 조경과 선화, 색상 도장과 패턴을 검사했다. 고정 입력 데이터로 투명 PNG와 .bcanvas 재열기 결과의 RGBA를 비교했다. 한영 전환과 1280 × 720, 1366 × 768, 1920 × 1080, 2560 × 1440, 3840 × 2160에서 창과 주요 버튼의 표시를 확인했다.
- Vite 최종 빌드 16.16초, 500 kB 초과 청크 경고가 있다. 로컬 ZIP 90개 항목, 4514599바이트. 선택 메뉴 수정 전 ZIP을 추출한 뒤 Chrome, Edge, Chromium, Firefox, WebKit에서 각 13단계의 기본 생성·편집·프로젝트 재열기·출력을 통과했다. 실제 Chrome 프리뷰에서 자연 6종 팩 내보내기, 나뭇잎·잔디·별 드로잉, 레이어에서 Garden 만들기와 재실행, 프로젝트 저장·재열기까지 페이지 오류 0건이었다.

## 22–23. 성능과 메모리

별도 Chrome Playwright 실행에서 측정한 한 차례의 경과 시간이다. UI는 1280 × 720, 병렬 작업자 3개다. 첫 표시는 메모리에 준비된 목록을 열고 두 번의 화면 갱신을 기다렸다. 선택에는 설정 적용과 최근 목록 기록이 포함된다. 전체 브라우저 시작 시간은 제외한다.

| 개수 | 표시 ms | 검색 및 즐겨찾기 ms | 선택 ms |
| ---- | ------- | ------------------- | ------- |
| 48   | 119.2   | 0.1                 | 214.4   |
| 50   | 77.6    | 0.1                 | 175.8   |
| 100  | 50.6    | 0.1                 | 109.4   |
| 500  | 67.3    | 0.4                 | 107.6   |
| 1000 | 108     | 0.8                 | 260.7   |

49개 96px 썸네일 생성 374.6ms. 80개 초과 목록은 보이는 행 주변만 마운트한다. 썸네일 캐시 6709248바이트, 테스트 저장소들에서 읽은 RGBA 캐시 589824바이트다. 각각 16 MiB와 96 MiB로 제한한다. 브라우저가 보고한 실행 중 JS 힙 한 표본은 341877048바이트다. 전체 프로세스 최대 메모리나 누수 측정치는 아니다.

| 내보낸 개수 | ZIP 바이트 | 생성 ms | 해제·병합·저장·재열기 ms |
| ----------- | ---------- | ------- | ------------------------ |
| 5           | 204873     | 15.1    | 38.5                     |
| 54          | 264355     | 21.6    | 86.6                     |

중앙에 단일 입력을 넣었다. 전체 시간은 경로 입력부터 타일 계산 완료까지이며 실제 화면·펜 지연을 포함하지 않는다. 0은 타이머 해상도 이하다. 문서 밖은 잘린다. 큰 지름은 해상도별로 대표 모드를 하나씩 실행했다.

| 문서 폭 | 지름 px | 모드    | 입력 ms | 전체 ms | 타일 예산 사용 MiB |
| ------- | ------- | ------- | ------- | ------- | ------------------ |
| 1920    | 5       | texture | 0.2     | 1       | 0.75               |
| 1920    | 5       | dual    | 0.1     | 0.4     | 0.75               |
| 1920    | 5       | scatter | 0       | 0.3     | 0.75               |
| 1920    | 30      | texture | 0       | 1.5     | 0.75               |
| 1920    | 30      | dual    | 0       | 1.3     | 0.75               |
| 1920    | 30      | scatter | 0       | 1.4     | 0.75               |
| 1920    | 100     | texture | 0       | 5.9     | 1.50               |
| 1920    | 100     | dual    | 0.1     | 3.3     | 1.50               |
| 1920    | 100     | scatter | 0.1     | 3.1     | 1.50               |
| 1920    | 500     | texture | 0       | 60.2    | 6.75               |
| 1920    | 500     | dual    | 0       | 43.4    | 6.75               |
| 1920    | 500     | scatter | 0.1     | 43.1    | 6.75               |
| 1920    | 1000    | texture | 0       | 228.9   | 15.82              |
| 1920    | 2500    | texture | 0.1     | 539.9   | 23.73              |
| 1920    | 5000    | texture | 0.1     | 543.5   | 23.73              |
| 3840    | 5       | texture | 0.1     | 0.3     | 0.75               |
| 3840    | 5       | dual    | 0.1     | 0.3     | 0.75               |
| 3840    | 5       | scatter | 0       | 0.2     | 0.75               |
| 3840    | 30      | texture | 0       | 0.4     | 0.75               |
| 3840    | 30      | dual    | 0.1     | 0.4     | 0.75               |
| 3840    | 30      | scatter | 0.1     | 0.4     | 0.75               |
| 3840    | 100     | texture | 0       | 2.1     | 0.75               |
| 3840    | 100     | dual    | 0       | 1.9     | 0.75               |
| 3840    | 100     | scatter | 0       | 2       | 0.75               |
| 3840    | 500     | texture | 0       | 56.5    | 6.75               |
| 3840    | 500     | dual    | 0.1     | 38.4    | 6.75               |
| 3840    | 500     | scatter | 0.1     | 43      | 6.75               |
| 3840    | 1000    | dual    | 0.1     | 145.6   | 18.75              |
| 3840    | 2500    | dual    | 0.1     | 863.4   | 69.61              |
| 3840    | 5000    | dual    | 0       | 1654.2  | 94.92              |
| 7680    | 5       | texture | 0       | 0.4     | 1.50               |
| 7680    | 5       | dual    | 0       | 0.4     | 1.50               |
| 7680    | 5       | scatter | 0       | 0.4     | 1.50               |
| 7680    | 30      | texture | 0       | 0.5     | 1.50               |
| 7680    | 30      | dual    | 0       | 0.4     | 1.50               |
| 7680    | 30      | scatter | 0       | 0.6     | 1.50               |
| 7680    | 100     | texture | 0       | 2.5     | 1.50               |
| 7680    | 100     | dual    | 0.1     | 2       | 1.50               |
| 7680    | 100     | scatter | 0       | 2.1     | 1.50               |
| 7680    | 500     | texture | 0       | 51.4    | 4.50               |
| 7680    | 500     | dual    | 0       | 36.3    | 4.50               |
| 7680    | 500     | scatter | 0.1     | 38.7    | 6.75               |
| 7680    | 1000    | scatter | 0.1     | 150.9   | 22.50              |
| 7680    | 2500    | scatter | 0       | 997.2   | 107.25             |
| 7680    | 5000    | scatter | 0.1     | 3116    | 265.78             |

## 24–27. 수정, 남은 범위와 다음 단계

- 최근 사용 정렬, 픽셀 원의 반지름 변수 충돌, 브라우저 ImageData를 에셋으로 변환할 때 빠지던 크기와 픽셀, 저장소 사이 캐시 충돌, 백업에서의 원본 팩 참조, 브러시와 팩 버튼의 같은 접근성 이름을 수정했다. 마스크 테스트는 실제 마스크를 먼저 만들고 브러시 대상을 전환하도록 바로잡았다.
- 큰 브러시를 높은 개수로 흩뿌리면 CPU 비용이 높다. 8K의 5000px 분산 한 번은 3초 이상이었다. 타일별로 나눠 처리하며 품질을 자동으로 낮추지 않는다. 획당 임시 타일 512 MiB, 도장 대기 50만 개, ZIP 192 MiB 제한이 있다. 추출은 작업자에서 하고 큰 ZIP 생성은 동기식이다.
- 수채와 목탄은 질감 표현을 제공한다. 물과 안료 물리 시뮬레이션은 없다. 파일은 평면 RGBA8이다. 동시 탭 병합, 손실된 원본 이미지 자체 재생성, 실물 펜 장치별 교차 검증은 남아 있다. 35단계에서 재사용할 색상 공급과 타일·이력 경로는 [준비 문서](PHASE_035_PREPARATION.md)에 정리했다.
