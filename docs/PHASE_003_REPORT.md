# PHASE 003 · BARA Render Engine · 0.3.0-alpha

## 기존 기능 확인

변경 전 타입 검사, 단위 30개, Chrome 14개, 빌드 PASS. 001 작업 공간, 문서 생성, 이미지 입력, 탐색, 탭, 언어 전환과 002 프로젝트 저장 및 재개, 손상 파일 격리, 자동 저장, 복구와 닫기 흐름은 변경 후에도 PASS.

## 구현과 검증

- src/engines/render의 Renderer와 RenderEngine이 뷰포트, 일정, 세션별 무효화와 해제를 담당한다. Canvas 2D 백엔드와 compositor를 stage, Navigator, 썸네일, 출력에 연결했다. src/workspace와 stores/display에서 보기 품질, 타일 크기, 모니터 및 메모리 설정을 조정한다. [구조](RENDER_ENGINE.md)와 [좌표계](COORDINATE_SYSTEM.md)를 참고한다.
- 512px 기본 [타일](TILE_RENDERING.md), 노출 영역 갱신, LRU 캐시(기본 96 MiB), 요청 통합을 추가했다. 4K 다중 이미지에서 회당 전체 갱신이 22→6회, 부분 갱신은 0→16회였다. 이동 중앙값은 15.6→2.2ms였다. 8192² 첫 표시는 80.2→89.8ms로 느려졌다. [5개 장면 전후 비교표와 한계](PERFORMANCE.md)에 상세 수치가 있다.
- 투명도, 합성 순서, 클리핑, 행렬과 8가지 혼합 연산, 원본 크기 출력, 재열기와 탭 해제를 확인했다. 25%에서 발생한 축소 샘플 차이를 작은 문서의 원본 크기 타일 결합으로 해결하고, 중복 손상 영역과 배경 클립을 수정했다. 1031×777 시험 장면은 25/100/125/400%에서 경계 및 숨김 복원 오차 0. 프로젝트 1.0.0에 필요한 기능만 플래그로 기록하며 캐시는 저장하지 않는다.

## 최종 검사

- PASS · format:check, typecheck, lint, Vitest 40/40, Chrome Playwright 20/20(기존 14개 포함), 프로덕션 빌드, 렌더 측정 5종. Zod 주석 2건을 Rollup이 제거하는 기존 경고가 있다.
- FAIL · 최종 검사 없음. 첫 표시 성능 저하는 위에 별도 기록했다.
- NOT RUN · 다른 브라우저와 실물 고밀도 모니터, 장시간 GPU 메모리 추적. DPR 1.5는 에뮬레이션했다. GPU 백엔드는 확장 인터페이스만 제공하며 초대형 축소 타일의 모든 필터 조합은 보증하지 않는다.
- BLOCKED · 없음.

## 실행

Node 22.13 이상과 pnpm 11에서 `pnpm install --frozen-lockfile`, `pnpm dev`를 실행한다. 4K 이미지를 열고 보기 메뉴에서 모니터를 켠 뒤 포인터 확대, 화면 이동, Navigator 드래그, 레이어 투명도와 혼합 모드를 확인한다. 프로젝트를 저장해 다시 열고 PNG와 JPEG 크기를 확인한다. `pnpm test`, `pnpm test:e2e --workers=1`, `pnpm build`로 재검사할 수 있다. 다음 단계는 그룹 및 다중 선택, 레이어 순서 변경과 안전한 병합을 같은 합성기에 연결하는 것이다.
