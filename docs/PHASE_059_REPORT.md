# BARA CHROMA · Scope Studio · PHASE 059

## 1. 구현 결과

5.9.0-alpha에서 정지 이미지와 가져온 단일 프레임을 분석한다. bf0c0f5 기준으로 이전 단계의 보고서, 색상·합성·선택·마스크·작업자·파일 경로와 준비 문서를 검토했다. 아래 번호는 요청서 49절과 대응한다. COMPLETE는 명시한 사용 범위에서 구현과 검증을 마친 항목이다.

| 번호         | 상태            | 검증 범위와 한계                                                                                                                                                                                   |
| ------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01~02, 04~07 | COMPLETE        | 메뉴, 활성 문서, 레이어, 다중 레이어, 선택, 레이어 마스크. 새 마스크·선택 실행 취소와 읽기 전용 이력 확인                                                                                          |
| 03           | PARTIAL         | 현재 조정·효과 전 합성 및 외부 원본을 읽는다. 문서의 삭제된 초기 픽셀 복원과 별도 아트보드 모델은 없다                                                                                             |
| 08~23        | COMPLETE        | 인코딩된 신호, 선형 휘도, 코드와 IRE, 실제 밀도 기반 파형·퍼레이드, CbCr 좌표 및 타깃                                                                                                              |
| 24~25        | PARTIAL         | 확대와 편집 가능한 참고 방향, 각도 차이, 색차 마스크를 제공한다. 기준각은 사용자 참고치다. 확대 배율별 수동 시각 전수 검사는 NOT RUN                                                               |
| 26~31        | COMPLETE        | 히스토그램과 가중 통계, CDF, xy와 u′v′, 원색과 백색점 비교. 표준 분광 궤적은 MISSING                                                                                                               |
| 32~42        | PARTIAL         | 출력 선형 RGB 검사, 채널 경계와 노출, 중립·채도, 노출 색상과 제브라를 구현했다. 카메라별 규격과 과거 손실은 판정하지 않는다. ICC 프로필 원본 역변환은 제공하지 않는다                              |
| 43~48        | PARTIAL         | 미리보기 표본과 색차, 그래프 드래그, 선택·마스크·ROI와 A/B. 원본 해상도 마스크 재평가를 검증했다. 미리보기 좌표의 색은 원본 단일 픽셀과 다를 수 있다. 모든 보조 명령 조합의 UI 자동 검증은 NOT RUN |
| 49~52        | COMPLETE        | 두 편집기에서 보정 중 입력·출력 갱신, 독립 단계별 비교, 패널 교체·다중 배치·파일 복원                                                                                                              |
| 53           | FOUNDATION ONLY | HDR 입력과 출력은 MISSING. SDR 범위와 확장 신호 수학만 검증                                                                                                                                        |
| 54~60        | COMPLETE        | 19개 패턴, 새 문서 생성, 고정·스냅샷, PNG·SVG·JSON·CSV, IndexedDB 및 휴대 설정. SVG 내부는 래스터, PDF는 기존 내장 출력이 없어 제외                                                                |
| 61~64        | COMPLETE        | 중단, 이전 요청 폐기, CPU 대 WebGPU 원자 누적과 장치 종료 처리. 강제 브라우저 메모리 고갈은 NOT RUN                                                                                                |
| 65           | PARTIAL         | 영어·한국어 전환과 주요 도구명. 기술 표기와 일부 신호명은 영문 유지                                                                                                                                |
| 66~68        | PARTIAL         | 실제 RGBA 배열 기반 표본 측정, 반복 검사. 대형 문서 전체 픽셀 속도, 30·15 FPS 목표와 장시간 누수 부재는 보장하지 않는다                                                                            |
| 69~70        | COMPLETE        | 이력, 일반 PNG와 배포 패키지 재실행 검증. 외부 배포는 수행하지 않았다                                                                                                                              |

## 2. 신규 파일

- `docs/CIE_CHROMATICITY.md`
- `docs/EXPOSURE_MONITOR.md`
- `docs/FALSE_COLOR.md`
- `docs/GAMUT_ANALYSIS.md`
- `docs/HDR_MONITORING.md`
- `docs/HISTOGRAM.md`
- `docs/PHASE_059_REPORT.md`
- `docs/PHASE_060_PREPARATION.md`
- `docs/RGB_PARADE.md`
- `docs/SCOPE_PERFORMANCE.md`
- `docs/SCOPE_SIGNAL_PROCESSING.md`
- `docs/SCOPE_STUDIO.md`
- `docs/SCOPE_VALIDATION.md`
- `docs/VECTORSCOPE.md`
- `docs/WAVEFORM_MONITOR.md`
- `docs/ZEBRA_MONITOR.md`
- `e2e/scopes.spec.ts`
- `src/core/chroma/scopes/engine.ts`
- `src/core/chroma/scopes/files.ts`
- `src/core/chroma/scopes/gpu.ts`
- `src/core/chroma/scopes/job.ts`
- `src/core/chroma/scopes/mask.ts`
- `src/core/chroma/scopes/model.ts`
- `src/core/chroma/scopes/patterns.ts`
- `src/core/chroma/scopes/runner.ts`
- `src/core/chroma/scopes/sampling.ts`
- `src/core/chroma/scopes/scope.worker.ts`
- `src/core/chroma/scopes/signal.ts`
- `src/services/scopes.ts`
- `src/tests/scopes.test.ts`
- `src/workspace/scopes/Inspect.tsx`
- `src/workspace/scopes/Live.tsx`
- `src/workspace/scopes/Monitor.tsx`
- `src/workspace/scopes/Panels.tsx`
- `src/workspace/scopes/Plot.tsx`
- `src/workspace/scopes/Settings.tsx`
- `src/workspace/scopes/Studio.tsx`
- `src/workspace/scopes/chart.ts`
- `src/workspace/scopes/report.ts`
- `src/workspace/scopes/style.css`
- `src/workspace/scopes/ui.tsx`

## 3. 수정 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/chroma/lut/compute.ts`
- `src/core/chroma/math.ts`
- `src/i18n/messages.ts`
- `src/services/grading.ts`
- `src/workspace/grade/Studio.tsx`
- `src/workspace/lut/Monitor.tsx`
- `src/workspace/theme/Dock.tsx`

## 4~8. 데이터와 신호

ScopeSource는 문서·리비전·레이어·처리 단계·해상도·프레임 식별자·영역·입력 신호 정보를 보관한다. Options에는 계산 설정, Look에는 렌더링과 패널 상태가 있다. 결과의 settingsRevision은 계산 옵션 직렬화로 구성한다. Result는 데이터, 경고, 통계, 표본 수와 가중치, 분석 해상도·정밀도·측정 시각과 처리 시간을 가진다. 급격한 변경 시 AbortController로 작업을 종료하고 완료 시에도 취소 여부를 확인한다.

[신호 처리](SCOPE_SIGNAL_PROCESSING.md)에 규칙을 정리했다. 709 선형 휘도와 영상 루마는 같은 계수를 각각 선형 RGB와 비선형 RGB에 적용한다. 영상 행렬은 601·709·2020 NCL을 지원한다. 입력은 sRGB D65 직선 알파 RGBA8이며 XYZ·Lab·OKLab과 출력 후보는 공통 CHROMA에서 변환한다. Full 입력의 코드 표시에만 Limited를 한 번 적용한다.

## 9~13. 스코프

[파형](WAVEFORM_MONITOR.md), [RGB 퍼레이드](RGB_PARADE.md), [벡터스코프](VECTORSCOPE.md), [히스토그램](HISTOGRAM.md)은 같은 행 데이터를 쓴다. [CIE 색도도](CIE_CHROMATICITY.md)는 D65와 원색 정밀도를 소수 여섯 자리로 확인했다. [색역](GAMUT_ANALYSIS.md)은 매핑 전 음수·상한을 검사하고 [노출](EXPOSURE_MONITOR.md)은 경계 근처 후보를 구분한다. [False Color](FALSE_COLOR.md)와 [Zebra](ZEBRA_MONITOR.md)는 독립 표시 레이어다.

## 14~16. 지원 경계와 두 편집기

[HDR 경계](HDR_MONITORING.md)에 따라 니트, PQ와 HLG 출력을 활성화하지 않는다. Color Studio와 LUT Studio의 Scopes는 축소된 실제 입력과 보정 결과를 Draft로 분석한 뒤 편집이 멈추면 Balanced로 갱신한다. 마스크와 강도가 반영된 화면용 최종 프레임을 쓴다. LUT 직전·직후의 문서 합성 결과는 따로 선택할 수 있다. 개별 기술 LUT의 변환 전 부동소수점 데이터는 복원하지 않는다.

## 17~21. 정확도, 성능, 메모리, 자동 검사

[필수 수치 A~L](SCOPE_VALIDATION.md)과 패턴을 포함한 신규 단위 42건, 신규 브라우저 7건을 통과했다. [해상도별 성능 및 GPU 검증](SCOPE_PERFORMANCE.md)에 환경과 소요 시간을 기록했다. 65,661픽셀 RGB 원자 누적 최대 오차는 0이었다. 4K Balanced 단일 표본 실행은 358 ms였다. 1280×720, 1366×768, 1920×1080, 2560×1440 및 DPR 2에서 차트 픽셀 크기와 배치 경계를 검사했다.

tsc, ESLint, qa:audit와 Vitest 62개 파일 1,595건이 통과했다. 모듈 747개에서 순환 의존 0, 중앙 번역 키는 언어별 4,315개였다. Chrome 선별 회귀 119건이 통과했고 표시 좌표 수정 후 Chrome 스코프 7건을 다시 통과했다. 119건에 같은 7건이 포함된다.

실제 058 North Cape의 99,788표본에서 Y′ 평균은 Grade 전 0.259665, Grade 후와 LUT 전 0.276483, LUT 후와 최종 0.296571이었다. 최종 경계 후보는 24,662개였다. 이전 배포본과 새 배포본에서 일반 PNG 897,520바이트가 분석 전후에 일치했다.

Chrome 배포본에서 11회 열고 닫았다. 1·6·11회 종료 후 강제 가비지 수집 시 JS 힙은 각각 15,916,060 / 16,177,448 / 16,270,276바이트였으며 살아 있는 전용 워커는 매번 0개였다. 전체 프로세스나 장기 누수 검증으로 확대 해석하지 않는다.

pnpm.cmd build와 package:web으로 웹 ZIP 5,917,253바이트, 파일 143개를 생성했다. SHA-256은 6c0d8f272c138d4324d403fee15f1ba9ddbbf91e96b8605e1eee8eb622460289이다. Zod 주석, formats와 geometry 수동 청크 간 순환, 500 kB 초과 번들 경고가 남는다.

## 22~24. 수정과 남은 문제

배포본을 시각 검토하면서 색차 기준점이 부호 있는 값과 0.5 오프셋을 혼용하는 문제를 발견했다. 기준점을 표본과 같은 좌표계로 바꾸고 세 매트릭스에서 두 레벨의 여섯 색 좌표가 정확히 일치하는지 추가 검증했다. 퍼레이드 사이 여백도 역변환에 반영했다. 부분 Coverage 길이 검사가 잘못된 문제, 기존 다이얼로그 여백에 의해 상태 표시가 가려지는 문제, DPR 변경 시 이전 캔버스 해상도가 남는 문제를 수정하고 실패한 검사를 다시 실행했다. 4,096색까지 신호 계산을 재사용한다. 스코프 재배치와 표시 변경은 기존 분석 결과를 쓴다. 8개 스냅샷과 IndexedDB 사용자 설정을 구분한다.

편집기의 일반 문서 합성 비용은 측정용 메모리 램프보다 클 수 있다. 부분 변경 영역 단위 재누적, 벡터 형식 그래프 출력, 연속 영상과 장시간 실시간 동작, 원본 HDR 분석은 남아 있다. 제한된 브라우저 메모리에서 대형 작업이나 고해상도 스냅샷 병행은 주의가 필요하다. 설정의 FPS는 실제 프레임 속도를 의미하지 않는다.

## 25~27. 실행과 다음 단계

Node 22.13 이상과 저장소의 pnpm을 사용한다. 패키지가 설치된 작업 폴더에서 pnpm.cmd dev를 실행하고 표시되는 로컬 주소를 연다. 문서를 열고 Window → Scope Studio에서 분석 대상을 선택한다. [조작법](SCOPE_STUDIO.md)에 영역, 저장, 비교와 적용을 설명했다. 배포 ZIP은 압축 해제 후 app 폴더를 로컬 HTTP로 제공한다. [060 준비](PHASE_060_PREPARATION.md)에 전체 색상 통합 확인 경로를 정리했다.
