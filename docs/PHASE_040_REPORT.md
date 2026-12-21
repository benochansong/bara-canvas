# PHASE 040 · 4.0.0-alpha 통합 검증

**CONDITIONAL · 041 진행 가능.** 039 커밋 0fc9220의 698개 단위 시험과 245개 고유 브라우저 시험 및 빌드 결과를 기준으로 삼았다. 001~039의 문서, 소스 구조, 도구와 메뉴, 일시 상태와 프로젝트 저장, 테스트 및 실제 ZIP을 점검했다. 외부 서비스 배포와 사용자 파일 전송은 하지 않았다.

## 구현과 수정

- [기능 원장](FEATURE_MATRIX.md) 315개 중 구현 확인 286개(90.79%), 검증 완료 274개(86.98%). [산정과 예외](IMPLEMENTATION_AUDIT_040.md)에 부분 15개, 기반 2개, UI 4개, 미구현 7개와 실기기 미시험을 분리했다. 40단계 진행률과 구분한다.
- P0 발견 0건, P1 2건 수정, 현재 표본에서 미해결 0건. 반투명 패치 복제 시 범위 밖 알파가 128에서 192로 변했다. 필터와 패치의 복제 명령을 공유하고 원본 숨김까지 되돌리도록 바꿨다. Ink Pen 이후 단일 클릭 크기가 110px에서 0.1px로 축소되는 경우를 찾아 거리 테이퍼 없이 같은 시드로 다시 계산했다. 회귀 시험은 patch-scenes, master.test와 master-scenes다.
- [공통 브러시](BRUSH_ENGINE_ARCHITECTURE.md) 사용 판정과 색상 샘플 설정을 통합했다. I와 Alt 클릭으로 양쪽 색을 읽고 X로 교환한다. 보정 옵션의 좌우 이동과 소수 반경, 영문·한글 레이블을 보완했다. 마우스와 합성 펜 입력 및 49개 내장 팁의 실제 획을 반복 비교했다. 사용자 브러시와 팩에서 압력 곡선도 검사했다.
- [QA 전체 기록](QA_4_0_0_ALPHA.md)에 36개 게이트와 A1~C4를 기록했다. 손상 정답이 있는 경사면과 전선은 복원 오차가 작았고 잔디와 나무결은 평균 채움보다 밝기 오차가 컸다. 톤 보호는 과노출 클리핑, 선명 효과 보호는 노이즈와 경계 과장을 줄였다.
- 선택 140조합, 마스크 채색과 지우기, 복제, 정적 필터 재편집, 이력 10회, 프로젝트 재열기 및 복구를 확인했다. 저장에는 미확정 획과 세션 이력이 들어가지 않는다. 스머지는 래스터로 확정된다.

## 실행과 재현

Node 22.13 이상과 pnpm 11.25.0에서 `pnpm install --frozen-lockfile` 후 `pnpm dev`로 로컬 주소를 연다. 빌드 후 `pnpm preview`로도 확인 가능하다. TypeScript, ESLint, 구조 감사 및 프로덕션 빌드 성공. Zod 주석과 500kB 초과 청크 경고가 있다. ZIP은 4,652,871바이트였다. 자동화 716+253건 최종 통과, 실패 0건. 5개 브라우저의 13단계와 편집·저장·재열기도 통과했다.

[사용자 안내](USER_GUIDE_PAINTING_RET0UCH.md)를 따라 반투명 그림의 복제 출력 후 원본 가시성, B와 I로 채색, J·O·K 적용, Ctrl+Z와 Ctrl+Shift+Z, 다른 이름 저장, 재열기 및 PNG를 확인한다. 1080p 10개 편집 레이어에서 최초 타일 중앙값 0.4ms, 다음 프레임까지 32.7ms였다. 종료 후 추적한 이미지와 브러시·필터 캐시는 10회 모두 0으로 돌아왔다. 브라우저 전체 메모리 누수와 60fps 보장은 검증 범위 밖이다. [측정 결과](PERFORMANCE_REPORT.md)

041에서는 [이행 계획](PHASE_041_PREPARATION.md)에 따라 기존 선택·도형·최종 알파와 국소 보정 마스크의 의미, 적용 순서, 연결 전후 변환, 하위 호환을 먼저 검증한다. [미해결 제약](KNOWN_ISSUES.md) 중 대형 필터 지연, 실기기와 복잡한 실제 사진 검증은 별도 추적한다.

## 변경 파일

신규 18개

`docs/BRUSH_ENGINE_ARCHITECTURE.md`, `docs/IMPLEMENTATION_AUDIT_040.md`, `docs/PHASE_041_PREPARATION.md`, `docs/QA_4_0_0_ALPHA.md`, `docs/USER_GUIDE_PAINTING_RET0UCH.md`, `e2e/master-display.spec.ts`, `e2e/master-history.spec.ts`, `e2e/master-library.spec.ts`, `e2e/master-load.spec.ts`, `e2e/master-picker.spec.ts`, `e2e/master-scenes.spec.ts`, `e2e/master-selection.spec.ts`, `e2e/master-workspace.spec.ts`, `src/engines/brush/tools.ts`, `src/services/retouchCopy.ts`, `src/tests/master.test.ts`, `src/workspace/tools/OptionStrip.tsx`, `docs/PHASE_040_REPORT.md`

수정 32개

`CHANGELOG.md`, `README.md`, `docs/ALPHA_RELEASE_NOTES.md`, `docs/FEATURE_MATRIX.md`, `docs/KNOWN_ISSUES.md`, `docs/PERFORMANCE_REPORT.md`, `docs/USER_GUIDE_EN.md`, `docs/USER_GUIDE_KO.md`, `e2e/patch-materials.spec.ts`, `e2e/patch-scenes.spec.ts`, `package.json`, `src/app/App.tsx`, `src/engines/brush/engine.ts`, `src/engines/brush/pipeline.ts`, `src/engines/library/archive.ts`, `src/i18n/messages.ts`, `src/services/local.ts`, `src/services/patchOutput.ts`, `src/stores/dynamics.ts`, `src/stores/library.ts`, `src/stores/workspace.ts`, `src/tests/library.test.ts`, `src/workspace/brush/Controls.tsx`, `src/workspace/brush/Overlay.tsx`, `src/workspace/clone/Panel.tsx`, `src/workspace/layout/menus.tsx`, `src/workspace/local/Panel.tsx`, `src/workspace/retouch/Panel.tsx`, `src/workspace/retouch/retouch.css`, `src/workspace/tools/Options.tsx`, `src/workspace/tools/Toolbar.tsx`, `src/workspace/viewport/Canvas.tsx`
