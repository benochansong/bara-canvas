# PHASE 027 · 선택 영역 수정과 형태학 엔진

2.7.0-alpha · Windows · 로컬 실행과 합성 시험 이미지

## 기존 프로젝트와 구현

1. COMPLETE. main의 2.6.0-alpha에서 시작했다. React, TypeScript strict, Vite, Zustand, Canvas 2D와 Worker 구성을 유지했다. 015의 거리장, 018 단위, 020~026 보고서, 기존 선택·파일·이력 코드를 대조했다.
2. COMPLETE. 021의 타일 선택은 도형, 알파 선택, 022 수동·다각형·혼합 및 023 자석 올가미, 024 마술봉, 025 빠른 선택, 026 색상 범위가 공유한다. 기존 저장·편집 흐름을 유지했다. 027 시나리오로 모든 도구·명령의 가능한 조합을 전수 검사한 것은 아니다.
3. COMPLETE. Select → Modify Selection, Modify, Cleanup, Cleanup Selection과 Layer → Matting을 추가했다. 한영 표시, 25개 기본 프리셋, 사용자 목록, 보호 시드, 단계 관리, 통계, 전후 비교, 단일 이력 확정을 지원한다.
4. 주요 경로는 src/engines/modify, src/services/modify.ts, src/stores/modify.ts, src/workspace/modify, src/workers/modify.worker.ts, 파일 프로젝트 코덱, selection의 필터와 저장 형식, styles/masks, 메뉴, 명령, i18n, src/tests/modify.test.ts와 e2e/modify-*.spec.ts다.

## 연산과 정밀도

5. COMPLETE. [처리 엔진](MORPHOLOGY_ENGINE.md)이 입력 타일을 누적 반경만큼 확보하고 작업 평면을 만든다. [구조 요소](STRUCTURING_ELEMENTS.md) 7종, 이진·회색조·정규화 부동소수와 5가지 경계 규칙을 사용한다. 사용자 커널은 API 기반이다.
6. COMPLETE. 팽창은 주변 최댓값, 침식은 최솟값이다. Disk의 이진 제곱거리와 일반 커널 결과를 전수 표본 기준과 비교했다.
7. COMPLETE. 열기는 침식 후 팽창, 닫기는 반대 순서다. 충분한 패딩에서 회색조·이진 멱등성 I/J가 일치했다. 보호는 별도 처리한다.
8. COMPLETE. A/B 사각형 100×100, Square 10에서 120×120과 80×80, 면적 14400과 6400이 나왔다. H의 0 반경과 0 대비는 동일 참조다.
9. COMPLETE. [테두리](SELECTION_BORDER.md) C/D/E는 3600, 4400, 4000px²다. 홀수 너비의 남는 1px은 바깥쪽이다.
10. COMPLETE. [평활화](SELECTION_SMOOTHING.md)는 모서리와 얇은 구조 보호를 선택할 수 있다. [페더](ADVANCED_FEATHER.md)는 가우시안, 거리 감쇠, 선형, Smoothstep 및 방향 제한을 지원한다. 상자 근사는 계단 신호에서 정확한 σ=8 결과와 강도 차이 7 미만을 요구했다.
11. COMPLETE. [거리장](DISTANCE_FIELD_SELECTION.md)은 세로 최근접 행과 가로 포락선을 결합했다. 인접 중심 ±0.5 및 대각선 거리를 확인했다.
12. COMPLETE. 이동량 −25% × 20px = −5px, 소수부 혼합 또는 거리 기반 처리가 가능하다. 대비는 중간값 중심이다. K의 128 이상 임계에서 입력 128은 255다.
13. COMPLETE. [연결 영역](CONNECTED_COMPONENTS.md)은 비재귀 가로 구간 탐색으로 성분, 구멍과 노출 변 수를 측정한다. 대각선 접촉은 전경 4·8방향에서 각각 2개·1개다.
14. COMPLETE. F의 내부 구멍 채우기는 30000에서 40000px², G는 1500px² 두 성분이다. 최소값 10과 같은 성분 및 보호 시드를 남긴다.
15. PARTIAL. 축 방향 너비 추정으로 1px 획 17개를 모두 보호했다. 교차점, 대각선, 반투명 털 전반에는 같은 결과를 보장하지 않는다.
16. COMPLETE. [Defringe와 흰색·검은색 매트](DEFRINGE_AND_MATTING.md)는 내부 표본을 통해 새 레이어의 경계 RGB를 조절한다. 매트는 재합성 오차가 줄어드는 경우에만 역산한다. 신뢰할 이웃이 없으면 원래 값을 유지한다.
17. COMPLETE. N은 원본 배열과 알파 바이트 일치, 0과 1의 보존, 추정 RGB ±1을 검사했다. 브라우저에서 활성 이미지의 원본 자원 ID와 출력 레이어 추가, 숨김, Undo·Redo를 검증했다.
18. COMPLETE. L은 세 분류의 배타성과 총 픽셀 수를 확인했다. 부분 알파는 미분류다. FOUNDATION ONLY. [정밀 매팅](TRIMAP_FOUNDATION.md)의 전경·배경 추정과 신뢰도는 계약만 있다.

## 실행과 검증

19. COMPLETE. [실측표](MORPHOLOGY_PERFORMANCE.md)에 다섯 크기와 10개 반경의 Chrome 왕복 시간을 기록했다. 8192²에서 Disk 팽창 100은 2851ms, 팽창 100 → 축소 50 → 페더 50과 분석은 7558ms다. M은 타일을 넘는 희소 결과와 전체 계산을 바이트 단위로 비교했다.
20. COMPLETE. 8192²의 작업 입력 평면은 67108864B, 원본·결과 타일은 12320768B와 8650752B다. 실행 중 요청 세 개를 취소하고 다른 결과를 확인했다. NOT RUN. 전체 프로세스 최고 메모리, 강제 메모리 부족과 장시간 누수 추적은 측정하지 않았다.
21. COMPLETE. pnpm typecheck, lint, test 27개 파일 494개 검사(신규 34개), build와 qa:audit를 실행했다. 분석 모듈 330개, 순환 0개다. 기존 Blending.tsx의 수동 확인 후보가 남아 있다.
22. COMPLETE. 1280×720, 1366×768, 1920×1080, 2560×1440과 25, 50, 100, 200, 400, 800, 1600%에서 하단 버튼을 확인했다. 언어, 단계, 시드, 차이·분할·지도, 취소와 이름 저장을 확인했다. 합성 A 제품·B 게임 아이콘·C 반지는 PNG를 다시 디코드했다. D 도면은 끊긴 선과 노이즈 후 저장, E 크로마키는 2104픽셀 색상 보정, F 올가미와 사각형은 한 번의 이력·프로젝트·복구본 일치, G는 8K 취소·재실행이다.
23. 얇은 획 시험에서 원형 커널 중심 (58,35)가 (60,35)까지 닿으므로 비보호 결과의 첫 픽셀이 남는다. 좌표까지 검증하도록 수정했다. 매트 테스트의 바탕 레이어 참조를 이미지 레이어로 교정했다. 선택적 지도 타입과 린트 오류도 수정했다.
24. COMPLETE. Chrome 전체 164개가 6.1분에 통과했다. Chrome, Edge, Chromium, Firefox, WebKit의 공통 편집·저장·내보내기 점검과 002·008 프로젝트 재열기도 통과했다. 로컬 배포 ZIP에서 026 카메라 프로젝트를 불러와 Expand와 Feather를 적용했다. 027 프로젝트로 저장 후 다시 열고 Edge sample을 불러왔다. 콘솔 페이지 예외는 없었다.
25. PARTIAL. 2048px까지의 원본 미리보기, 조밀한 회색조 대형 커널의 지연, 그룹 자체 및 33554432픽셀 초과 매트 처리 제한과 sRGB 가정을 고려한다. 실제 사진과 모든 브러시·합성 조합은 NOT RUN이다.
26. Node 22.13 이상, 프로젝트의 pnpm 버전으로 pnpm install --frozen-lockfile 후 pnpm dev를 실행한다. Windows는 pnpm.cmd도 가능하다. 배포 ZIP은 압축을 풀고 동봉된 로컬 실행 안내를 따른다.
27. [조작법](SELECTION_MODIFICATION.md)을 참고한다. 사각형 선택 → Modify → Expand → Square, 반경 10 → Statistics → Add step → Feather → Difference Mask → Apply → Ctrl+Z와 Ctrl+Shift+Z 순으로 확인한다. [자동 정리](SELECTION_CLEANUP.md)와 Layer → Matting은 각각 선택과 이미지에 적용한다.
28. FOUNDATION ONLY. [028 준비](PHASE_028_PREPARATION.md)에 독립 세션, 전역 보정, 도구, 비파괴 출력과 029 정밀 추정의 경계를 기록했다.
