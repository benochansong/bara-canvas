# PHASE 013 · 1.3.0-alpha · 혼합 모드 및 Blend If

## 1–7 기존 기능, 구현 범위와 구조

001~012에서 쓰던 Canvas 연산 16종과 기존 프로젝트를 기준으로 변경 전 타입 검사·빌드와 테스트 137개를 확인했다. 기존 레이어 트리·클리핑·복구·명령을 유지했다. src/core/layer/blend.ts가 모드와 분류를 정의한다. src/engines/blend의 settings, math, renderer, presets와 render/compositor.ts, workspace/panels/blending, services/advanced, file/project 및 psd 모듈을 연결했다. src/tests/blend.test.ts와 e2e/blend-*.spec.ts에 검사 코드를 두었다.

[27종별 상태와 공식](BLEND_MODES.md) · [구조](BLEND_ENGINE.md) · [비교 이미지](BLEND_COMPARISON.png)

모드 27종의 소프트웨어 합성과 검증은 COMPLETE. Chrome에서 15개 연산이 7개 기준 표본 허용치 2 이내였다. Exclusion의 최대 차이 3은 FAIL로 처리해 소프트웨어를 사용한다. 11개는 직접 대응 연산이 없다. 120×80 그라데이션에서 실제 경로와 강제 소프트웨어의 최대 차이는 1이었다.

## 8–14 픽셀 및 색상

RGB/8 sRGB에서 비선형 채널을 혼합하고 [알파 규칙](ALPHA_COMPOSITION.md)에 따라 누적한다. A~O 표본과 경계 팔레트를 검사했다. Multiply 64, Screen 192, Difference 120/50/25, Linear Dodge 200/255/255, Linear Burn 45/25/0, Subtract 120/0/10, Overlay .375, Hard Light .625를 확인했다. 투명 배경에서 Multiply가 검게 변하지 않는다. Hue 등 색상 4종은 무채색을 포함해 [기준 계산](BLEND_MATH.md)과 비교했다. Dissolve는 문서 좌표와 시드 기반으로 확대, 이동, 타일, 저장, 다시 열기, PNG 및 밀도를 검사했다.

## 15–23 조건부 합성과 편집

[Blend If](BLEND_IF.md)에서 원본과 아래쪽 합성의 회색·RGB 범위를 곱한다. 기본 범위 전체 1, 분리 구간 중간값 .5, 결합 .25를 확인했다. [출력 채널](CHANNEL_BLENDING.md)은 별도 스위치다. Alt 드래그, 숫자, 키보드, 흑백 분리, 결합 범위 보기, 모드 탐색, 적용과 취소, [프리셋](BLEND_PRESETS.md) 복제·삭제·새로고침을 확인했다. 미리보기는 탭에만 남는다.

## 24–33 결합과 저장

본문 Fill과 전체 불투명도를 한 번씩 적용한다. 클리핑 체인은 기준 레이어 자체에서 조건을 읽고 체인 색을 아래 합성에 적용한다. 통과 그룹과 격리 그룹을 구분한다. 보정 효과 처리 후 조건을 계산한다. 컴프 27개 복원과 PNG를 확인했다. 편집 100회, 분리와 결합, 실행 취소·다시 실행, 변경 없는 창 6회, IndexedDB 복구 및 실제 다운로드 재열기 통과. .bcanvas 1.0.0은 advancedBlendV1로 구분한다. [PSD](PSD_COMPATIBILITY.md)는 PARTIAL. Linear Dodge 이름 복원과 복합 조건 평면화를 확인했다. 전용 GPU는 FOUNDATION ONLY. 512² 타일은 원본과 배경의 모든 값을 대조해 재사용한다.

## 34–39 재현 및 성능

- pnpm lint, test 168/168, build(tsc 포함), qa:audit 순환 0, package:web 통과. Chrome Playwright 전체 92/92(4.2분). 압축 해제한 패키지의 편집·저장·재열기·내보내기·복구·클리핑 공통 검사를 Chrome, Edge, Chromium, Firefox, WebKit에서 통과했다.
- B~F는 절차적 이미지의 엔진 검사다. 실제 사진 파일 대신 합성 텍스처로 Soft Light, 조명 JPEG, 원근 벽면, 금·은색 반지 컴프, 투명 게임 PNG를 확인했다. A·I·N의 픽셀 검사와 G~J의 실제 UI 검사를 병행했다. 영어·한국어 4개 화면 크기 × 3개 배율을 확인했다.
- 독립 Chrome 1회 측정. 같은 원본 비트맵 하나를 바닥과 Linear Dodge에 공유하고 모든 타일을 순회했다. 1920×1080 89.7ms, 2560×1440 156.3ms, 3840×2160 357.8ms, 4096² 669ms, 8192² 2747.8ms. 8192² 원본 RGBA 추정 256MiB, 캐시 최고 24MiB, 임시 타일 추정 4MiB. 반복 타일 10회 캐시 끔 101ms, 켬 24.1ms(9회 적중). 전체 브라우저 검사 병행 중 8192²는 4724.2ms로 늘었다.
- 192² 경량 혼합 1/5/10/30/50장 3.8/13/24/75.6/102ms. 네이티브 1ms, 조건 3.6ms(합성 루프 2ms), RGB 2.3ms, 미리보기 3.2ms, 클리핑 4.5ms, 그룹 6.9ms, 보정 6ms, 컴프 20회 80.6ms. PNG 55.9ms, JPEG 22.7ms, 프로젝트 저장 62.4ms, 복원 47.3~51.1ms. 닫은 뒤 관리 비트맵과 캐시 0. 자동 드래그 두 번 329ms에는 이벤트 전달 시간이 포함된다. 모드 변경 단독 지연, 브라우저 전체 장기 누수 검사는 NOT RUN.
- 확대된 타일에서 좌표와 픽셀 정렬이 어긋나 역매핑으로 고치고 다시 검사했다. 기본값의 키 순서 때문에 생길 수 있는 불필요한 기록, 기준 조건이 클리핑 색을 읽는 문제도 교정했다.

## 40–43 실행과 제한

pnpm dev 후 투명 이미지를 열고 Ctrl+J로 복제한다. 레이어 → 혼합 옵션에서 모드를 바꾸고 Alt로 검정점을 분리한다. 범위를 확인하고 적용, Ctrl+Z, 다시 실행, .bcanvas 재열기와 PNG 결과를 비교한다. HDR, 다른 편집기의 고유 Fill 곡선과 PSD 전 모드 상호 운용성은 검증 범위 밖이다. 다음 단계에서는 스타일의 형태 알파와 본문 Fill을 분리하고 외부 효과 영역을 추가한다.
