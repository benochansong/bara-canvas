# 4.0.0-alpha · 통합 QA

**CONDITIONAL**. Windows NT 10.0.26300, Ryzen AI 9 365, Node 24.22.3, pnpm 11.25.0, Vite 7.3.8, Vitest 4.1.12, Playwright의 별도 사용자 데이터. 기본 브라우저 Chrome 159.0.8154.112. 모든 이미지 시험은 자체 생성 문서와 합성 이미지다.

## 명령과 집계

```powershell
pnpm.cmd typecheck
pnpm.cmd lint
pnpm.cmd qa:audit
pnpm.cmd test --maxWorkers=2 --reporter=verbose --silent=false
$env:BARA_BROWSER='chrome'
pnpm.cmd test:e2e --workers=4
pnpm.cmd build
pnpm.cmd package:web
pnpm.cmd format:check
```

Vitest 42파일 716/716, Chrome 253/253(7.0분). 최종 계획한 자동화 969건 중 실행 969건, 통과 969건, 실패·건너뜀 0건. 실행률과 통과율은 각각 100%다. 개별 반복이나 아래 브라우저 점검은 분모에서 제외했다. 첫 전체 브라우저 실행은 248/249였다. 전선 시험의 MSE 0에서 수학적으로 정상인 무한 PSNR을 거부한 오류를 고치고 재실행했다. 별도 시나리오에서 100개 이력 제한에 걸린 시험을 도구별로 분리하고, 실제 원본 픽셀과 취소 상태를 계속 확인했다. 단일 도장 축소 오류와 복제본 알파 중첩은 수정 후 같은 입력으로 통과했다.

로컬 ZIP 앱에 e2e/platforms.mjs를 사용했다. Chrome 159, Edge 159, Chromium 161, Firefox 162, WebKit 27.2별 시작·생성·열기·포인터·회전·자르기·저장·재열기·PNG·JPEG·IndexedDB·복구 및 크기·관계 13단계 통과. 추가 로컬 배포본 시나리오는 각 브라우저에서 North Cape 이미지, 흐림, 문지르기, 선명 효과, 비교, 5개 레이어 저장·재열기, 필터 91→45 변경, Undo·Redo를 검증했다. WebKit은 실제 Safari 기기 시험에 해당하지 않는다.

## 필수 게이트

| 항목                                        | 결과         | 근거                                         |
| ------------------------------------------- | ------------ | -------------------------------------------- |
| 01. 프로덕션 빌드 성공                      | 통과         | vite build                                   |
| 02. 프로그램 정상 실행                      | 통과         | 5개 브라우저 ZIP                             |
| 03. 이미지 열기 및 편집 가능                | 통과         | editor, files                                |
| 04. 기본 브러시 정상 작동                   | 통과         | brush-engine                                 |
| 05. 연필 및 픽셀 정밀 드로잉 정상 작동      | 통과         | master-display, drawing-ui                   |
| 06. 일반 지우개 정상 작동                   | 통과         | master.test, drawing-scenes                  |
| 07. 배경 지우개 및 자동 지우개 정상 작동    | 통과         | drawing-ui, master-selection                 |
| 08. 필압 데이터 처리 경로 검증              | 범위 내 통과 | dynamics-ui, master.test 합성 펜             |
| 09. 사용자 브러시 생성 및 저장 가능         | 통과         | library-ui, master-scenes                    |
| 10. 브러시 라이브러리 정상 작동             | 통과         | master-library                               |
| 11. .bbrush 가져오기 및 내보내기 가능       | 통과         | library-load                                 |
| 12. .bbrushpack 복원 가능                   | 통과         | library.test, library-load                   |
| 13. 복제 도장 정상 작동                     | 통과         | clone-ui, master-workspace                   |
| 14. Healing Brush 및 Spot Healing 정상 작동 | 통과         | healing-scenes, master-history               |
| 15. Patch Tool 정상 작동                    | 통과         | patch-scenes                                 |
| 16. 자동 이미지 복원 처리 경로 검증         | 통과         | patch-materials                              |
| 17. Dodge 및 Burn 정상 작동                 | 통과         | retouch-scenes                               |
| 18. Sponge 채도 보정 정상 작동              | 통과         | retouch.test                                 |
| 19. Blur 정상 작동                          | 통과         | filter-scenes                                |
| 20. Sharpen 정상 작동                       | 통과         | filter.test                                  |
| 21. 실제 방향 기반 Smudge 정상 작동         | 통과         | filter.test, filter-ui                       |
| 22. 레이어 마스크 호환성 확인               | 통과         | refine-output, retouch-project               |
| 23. 선택 영역 Coverage 보존                 | 통과         | master-selection                             |
| 24. Alpha 데이터 정확성 확인                | 통과         | brush.test, patch-scenes                     |
| 25. Undo 및 Redo 복원 검증                  | 통과         | master-history                               |
| 26. 작업 취소 시 원본 보호                  | 통과         | clone-safety, drawing-safety                 |
| 27. 다중 문서 작업 독립성 확인              | 통과         | master-workspace                             |
| 28. .bcanvas 저장 및 다시 열기 성공         | 통과         | master-scenes, ZIP                           |
| 29. 투명 PNG 내보내기 성공                  | 통과         | master-scenes A2                             |
| 30. 자동 저장 및 복구 경로 검증             | 통과         | master-workspace, milestone-recovery         |
| 31. 주요 Worker 취소 및 최신 상태 검증      | 범위 내 통과 | integration-scenes, healing-load, patch-load |
| 32. 영어 및 한국어 전환 정상 작동           | 통과         | master-picker, master-display                |
| 33. 주요 화면에서 심각한 UI 겹침 없음       | 범위 내 통과 | master-display, integration-display          |
| 34. 해결되지 않은 P0 오류 없음              | 범위 내 통과 | 회귀 및 복구 표본                            |
| 35. 해결되지 않은 P1 오류 없음              | 범위 내 통과 | 040-01과 02 수정·재시험                      |
| 36. 필수 검증 결과와 제한사항 기록          | 통과         | 기능 원장과 성능 보고서                      |

## 통합 결과

- master-history는 220×120 문서에서 21개 편집의 앞뒤 22상태를 10회 비교했다. 레이어 ID·순서·위치·활성 레이어·변환·마스크·효과·선택 속성·stateId·dirty·렌더 RGBA를 확인했다. 분기 뒤 미래 이력 폐기와 저장 재열기도 확인했다. 입력·결과가 없는 조합은 별도 시험을 참조한다.
- master-selection은 14도구 × 선택 없음, 빈 선택, 전체, 사각형, 타원, 올가미, 페더, 128, 부분 계단, 반전에서 제외 범위 2,077,544바이트 차이 0건. 패치는 선택과 국소 사각형의 교집합이다. 스팟과 자동 채우기, 마스크는 별도 경로다.
- master-workspace는 1920×1080, 3840×2160, 1024², 64² 네 탭에서 선택, 뷰와 실행 이력을 격리했다. 진행 중 스머지를 전환해 폐기하고 원본 탭 종료 뒤 복제 편집을 되돌렸다. 미확정 브러시 상태에서 복구본 2개를 보관한 뒤 강제 새로고침해 다시 저장했다.
- master-display는 12.5~3200% 9개 확대 × DPR 1, 1.25, 1.5, 2의 단일 셀, 여섯 화면 1280×720~3840×2160의 한영 O·K 옵션 접근을 검증했다. integration-display는 CSS 화면 조합이다. OS별 물리 배율은 미검증이다.
- 투명 브러시 50% 반복 중심 128, 새 획 192, 흐름 10% 세 도장 0.271, 선택 128 결합 64, 0% 무변경. 지우기 255 전부 0, 절반 128, 128 절반 64. 연필 16~256 제곱 5종에서 1~3px 바이트 확인. 필압 입력 0, .1, .25, .5, .75, .9, 1과 안정화 6단계 검증.

### 사용자 작업 표본

| 장면 | 확인 결과와 한계                                                                                                                        |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A1   | 2048² 투명, Ink Pen, 채색, 알파 잠금, 명암, 스머지와 디테일 선명, PNG·프로젝트. 단순화한 선화                                           |
| A2   | 64², 16배, 격자, 연필과 픽셀 지우개, 복제, PNG 디코딩 후 RGBA 동일                                                                      |
| A3   | 사용자 별 팁, 분산·색상, 문지르기·흐림, 효과, 검정·흰 배경                                                                              |
| B1   | 합성 결함 장면에서 스팟·수동·패치와 O 3종, 표면 흐림, 선명, JPEG와 프로젝트. 인물 세부는 retouch-scenes에서 별도                        |
| B2   | library-scenes, refine-output, clone-scenes, patch-scenes, filter-scenes의 건축·조경·교체·보정 경로 분리 검증. 한 사진의 전 과정 미실행 |
| B3   | quick-design, matting-ui, refine-output, style-pixels와 보정 표본. 동일 1280×720 썸네일 전 과정 미실행                                  |
| C1   | healing-quality와 patch-materials의 점·균열·질감 및 필터 노이즈 차트. 실제 고사진 미시험                                                |
| C2   | lasso-design과 복제·보정의 장신구 합성 표본. 실제 금속이나 한 파일 전 과정 미시험                                                       |
| C3   | 3840×2160 반복 무늬에 Grass, 복제, 스팟, 복원, 패치, 국소 보정, 효과, 4회 Undo·Redo와 프로젝트                                          |
| C4   | 108회 이상 그리기와 전환, 확대, 취소, 복제와 왕복. 탭과 패널 반복은 별도 시험. 장시간 연속 운전은 미측정                                |

프로젝트 표본 A 단순 이미지, B 복합 레이어, C 마스크·투명, D 페인팅, E 복원, F 고해상도는 projects, milestone-design, refine-output, master-scenes와 master-history에서 분리했다. 동일 브라우저 무손실 렌더 비교는 오차 0 기준이다. JPEG는 손실 출력이므로 동일 픽셀 판정에서 제외했다.

### 정답을 가진 복원 표본

수동 복원 경사면 MAE 40.5076→0.2098, SSIM 0.9993. 자동 패치 경사면 MAE 0.1152, SSIM 0.9996. 원본 외부 차이 0. 패치 재질 시험은 손상 안쪽 밝기의 전역 SSIM, 가장자리 평균 절대 오차와 4방향 기울기 오차를 썼다. 원본보다 손상된 검정 결손 대비 오차가 줄어야 하고 외부는 같아야 한다. 원본 질감의 위치까지 추정한다고 가정하지 않았다.

| 합성 장면 | MAE     | MSE      | PSNR dB | SSIM   | 경계    | 기울기  | 평균 채움 MAE |
| --------- | ------- | -------- | ------- | ------ | ------- | ------- | ------------- |
| grass     | 15.2489 | 360.5494 | 22.5612 | 0.3165 | 13.3296 | 17.2169 | 13.6425       |
| noise     | 7.1479  | 78.843   | 29.1632 | 0.4378 | 7.5595  | 10.3284 | 5.839         |
| stone     | 15.2737 | 361.916  | 22.5447 | 0.5416 | 13.5408 | 17.7099 | 16.3673       |
| wood      | 17.1575 | 436.583  | 21.7301 | 0.2436 | 16.202  | 13.8794 | 15.4104       |
| wire      | 0       | 0        | ∞       | 1      | 0       | 0       | 1.6167        |
| crack     | 3.3709  | 17.1939  | 35.7771 | 0.819  | 3.5595  | 4.4523  | 3.432         |

2,567색 차트 +4 EV에서 보호 시 클리핑 2159→119. 선명 효과 노이즈 분산 28.34→7.11, 오버슈트 30과 언더슈트 70은 보호 시 0. 정답 없는 장면에는 수치 점수를 매기지 않았다.

### 미실행과 잔여 위험

실물 펜과 macOS, 실제 사진의 주관 평가, 색 보정 모니터, 프로세스·전원 강제 중단, 각 도구마다 모든 비동기 중단과 자동 저장 조합, 브라우저별 전체 253건, 초대형 전 조합과 GPU 메모리는 미시험이다. [기능 감사](IMPLEMENTATION_AUDIT_040.md), [성능](PERFORMANCE_REPORT.md), [제한](KNOWN_ISSUES.md)을 참조한다.
