# PHASE 057 · BARA CHROMA 시네마틱 색보정

## 1. 구현 결과

5.7.0-alpha는 정지 이미지와 가져온 한 프레임의 색상 보정, 영역 편집, 비파괴 조정 레이어와 휴대 설정을 지원한다. 다음은 요청서 49절의 검사 번호별 상태다. COMPLETE는 기재한 경로에서 실제 동작을 확인한 범위다.

| 번호  | 상태     | 확인 사항                                                                                   |
| ----- | -------- | ------------------------------------------------------------------------------------------- |
| 01–02 | PARTIAL  | 열기, 패널 이동, 너비 조절과 취소. 스튜디오 내부 패널을 개별 창으로 분리할 수 없다.         |
| 03–12 | COMPLETE | 노출·밝기·대비·피벗·4개 톤 및 화이트 밸런스와 중립화의 수치 검사                            |
| 13–22 | COMPLETE | 8개 휠의 출력 변화와 비활성화, 분할 색조, 채도와 생동감                                     |
| 23–34 | COMPLETE | 13개 채널의 표본, 중복점, 이미지 위 조정과 믹서 연결                                        |
| 35–39 | PARTIAL  | 0도 경계, 표본, 매트, 부분 보정, 피부색 보호 및 8개 창. 개별 외부 마스크 연결은 제한적이다. |
| 40–41 | PARTIAL  | 6개 매칭과 현재 문서 참고 비교. 054 저장 보고서 직접 참조 미지원                            |
| 42–49 | COMPLETE | 필름·입자·렌즈·비네팅의 픽셀 변화와 강도 0, 83개 룩                                         |
| 50–53 | COMPLETE | 조정 레이어 재편집, 순서가 있는 스택 저장, 버전 복원, 전후 비교                             |
| 54–60 | COMPLETE | 파일 3종 직렬화, 프로젝트 호환과 복구, 적용 시 실행 취소·다시 실행 및 초안 취소             |
| 61    | PARTIAL  | 영어 및 한국어 실시간 전환. 일부 세부 옵션과 전문 용어는 영문                               |
| 62–64 | PARTIAL  | 4K·8K 타일 처리와 반복 작업 메모리 관찰. 장기 부하와 목표 FPS에 제한                        |
| 65    | COMPLETE | 배포용 웹 빌드, 압축 해제 후 Chrome 실행                                                    |

## 2. 신규 파일

- `docs/CINEMATIC_LOOKS.md`
- `docs/COLOR_CURVES.md`
- `docs/COLOR_GRADING.md`
- `docs/COLOR_GRADING_FILE_FORMATS.md`
- `docs/COLOR_GRADING_PERFORMANCE.md`
- `docs/COLOR_GRADING_PIPELINE.md`
- `docs/COLOR_MATCHING.md`
- `docs/COLOR_WHEELS.md`
- `docs/FILM_EMULATION.md`
- `docs/HSL_QUALIFIER.md`
- `docs/PHASE_057_REPORT.md`
- `docs/PHASE_058_PREPARATION.md`
- `docs/PRIMARY_CORRECTION.md`
- `docs/SECONDARY_CORRECTION.md`
- `e2e/grade.spec.ts`
- `src/core/chroma/grade/curves.ts`
- `src/core/chroma/grade/files.ts`
- `src/core/chroma/grade/looks.ts`
- `src/core/chroma/grade/matching.ts`
- `src/core/chroma/grade/matte.ts`
- `src/core/chroma/grade/model.ts`
- `src/core/chroma/grade/pipeline.ts`
- `src/core/chroma/grade/primary.ts`
- `src/core/chroma/grade/spatial.ts`
- `src/core/chroma/grade/thread.ts`
- `src/core/chroma/grade/worker.ts`
- `src/services/grading.ts`
- `src/tests/grading.test.ts`
- `src/workspace/grade/Curves.tsx`
- `src/workspace/grade/Monitor.tsx`
- `src/workspace/grade/Primary.tsx`
- `src/workspace/grade/Secondary.tsx`
- `src/workspace/grade/Studio.tsx`
- `src/workspace/grade/Tools.tsx`
- `src/workspace/grade/style.css`
- `src/workspace/grade/ui.tsx`

## 3. 수정 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/engines/adjust/color.ts`
- `src/engines/adjust/model.ts`
- `src/engines/adjust/render.ts`
- `src/engines/file/project/migration.ts`
- `src/i18n/messages.ts`
- `src/workspace/adjust/Editor.tsx`
- `src/workspace/adjust/chooser.tsx`
- `src/workspace/panels/layers/Panel.tsx`
- `src/workspace/theme/Dock.tsx`
- `src/workspace/theme/studio.css`

## 4–6. 처리 순서와 정밀도

[처리 순서](COLOR_GRADING_PIPELINE.md)에 따라 합성 RGBA8을 읽고, 선형 sRGB에서 화이트 밸런스와 노출, 휠, 대비를 처리한다. 인코딩한 sRGB와 OKLCH에서 곡선·혼합·부분 보정·매칭을 처리한 후 필름과 공간 효과를 합성한다. 스택 내부는 JS Number와 Float32, 조정 레이어 경계는 RGBA8이다. 노출은 x × 2^EV, 선형 대비는 p + (x − p) × (1 + c)다. [기본 보정](PRIMARY_CORRECTION.md)에서 보호 구간과 안개 제거 근사를 설명한다.

## 7–9. 편집기와 마스크

[색상 휠](COLOR_WHEELS.md)은 HSV 방향과 채널별 승수·편차를 결합한다. [곡선](COLOR_CURVES.md)은 4,097칸 표, 좌표 입력, 잠금과 이미지 위 조정을 지원한다. [부분 보정](SECONDARY_CORRECTION.md)은 [색상 선택](HSL_QUALIFIER.md)과 공간 창을 결합한다. 피부색은 색상 범위로 추정해 비슷한 배경도 포함될 수 있다. 기존 선택은 새 레이어의 마스크로 적용한다.

## 10–13. 매칭, 필름, 룩과 파일

- [색상 매칭](COLOR_MATCHING.md)은 알파 가중 통계, 히스토그램 누적 분포, Lab, 팔레트, 명도 및 세 구간별 변환을 쓴다. 참고 이미지 자체는 문서에 저장하지 않는다.
- [필름 효과](FILM_EMULATION.md)는 토·숄더·채널 반응, 휘도 기반 광학 효과와 좌표 기반 입자를 계산한다. 물리적 필름 측정값에 대한 보정은 없다.
- [시네마틱 룩](CINEMATIC_LOOKS.md)은 15개 분류 75종과 Silent Blade 8종을 합쳐 83종이다. 시그니처 38종이 포함된다. 합성 차트 출력이 전부 달랐다.
- [파일](COLOR_GRADING_FILE_FORMATS.md)은 .bgrade, .blook, .blookpack 및 프로젝트 .bcanvas다. IndexedDB 사용자 라이브러리는 문서와 따로 저장한다.

## 14. 수치 검증 A–H

| 검사  | 결과                                                                    |
| ----- | ----------------------------------------------------------------------- |
| A·C·D | 기본 설정, 휠 0·1·1·0과 직선 RGB 곡선에서 합성 차트의 모든 바이트 일치  |
| B     | 선형 0.25의 +1 EV는 0.5, −1 EV는 0.125. +5 EV까지 클리핑 이전 결과 확인 |
| E     | 350°~10°에서 빨강과 359° 선택, 녹색 제외                                |
| F     | 알파 0·100·255와 완전 투명 픽셀의 RGB 유지                              |
| G     | 같은 시드 반복 및 타일 분할 결과 일치. 시드 변경 시 출력 변화           |
| H     | 자기 참조 통계에서 6개 매칭 방식의 검사 RGB 일치                        |

## 15–17. 성능과 메모리

[측정 조건과 원자료](COLOR_GRADING_PERFORMANCE.md)를 참조한다. CPU의 단순 노출 타일 처리 시간은 512 정사각형부터 FHD, 4K, 8K, 12000 × 8000 순으로 3, 19, 66, 276, 787ms였다. 개발 환경의 슬라이더 이벤트는 25.80 및 19.88 FPS로 목표 미달이다. 전용 GPU 처리와 전 해상도 실시간 조작 보장은 없다.

배포용 예제에서 스튜디오를 열고 노출을 −0.25로 바꾸고 취소했다. 1·6·11회에 강제 GC 후 메인 힙은 16.12, 16.36, 16.48MB였다. 각 시점에 페이지 Worker는 0개였다. 잔여 힙이 조금 늘어 장기 누수 여부는 확정할 수 없다. 저장한 프로젝트 7,874,000바이트에서 다시 출력한 PNG 888,227바이트는 적용 직후와 일치했다.

## 18–19. 실행 검증과 수정

- pnpm lint와 qa:audit 통과. 704개 모듈의 순환 의존성 0개, 양 언어 4,311개 키, 기존 Blending.tsx의 검토 항목 1개가 있다.
- pnpm test로 Vitest 60개 파일 1,534개가 통과했다. 새 보정 검사 56개를 포함한다. pnpm test:e2e의 Chrome 선택 회귀 103개에는 새 검사 8개와 기존 레이어, 선택, 마스크, 브러시, 필터, 채널, 명도 마스크, 색상 관리, 하모니, 팔레트, 추출, 그라디언트와 테마가 포함된다.
- 기존 Color Studio 메뉴에 새 보정 명령이 겹쳐 3개 시나리오가 실패했다. 새 메뉴에 Grading을 붙이고 기존 명령 순서를 유지했다. 너비 100% 슬라이더의 기본 여백을 제거해 양쪽 패널의 4픽셀 초과를 해결했다. 1280 × 720, 1366 × 768, 1920 × 1080 및 2560 × 1440 DPR 2에서 재검증했다. 테마 전후 캔버스의 절대 위치 상속도 수정했다.
- pnpm build의 TypeScript 및 Vite 빌드, package:web의 웹 ZIP 134개 파일 검증을 완료했다. Zod 주석 처리와 큰 번들 경고가 남는다. 이전 예제의 PNG 569,035바이트가 두 빌드에서 일치했다. 5.7 프로젝트를 다시 열어 최종 룩 출력과 저장된 Frozen Duel 버전 복원을 확인했다.

## 20–21. 한계

65개 항목 각각을 모든 조합으로 검사하지 않았다. 광색역 실제 사진의 전 과정, 장시간 누수, 극단적인 중첩 블러, 반복된 그룹 격리와 위쪽 레이어의 특수 혼합은 별도 시험이 필요하다. 문서의 최종 합성은 적용 후 확인한다. 스튜디오 초안 전체가 하나의 실행 취소로 기록된다. 세부 사항은 [알려진 문제](KNOWN_ISSUES.md)를 참조한다.

## 22–24. 실행 및 사용

Node 22.13 이상과 pnpm 11.25에서 `pnpm install --frozen-lockfile` 후 `pnpm dev`를 실행한다. 문서를 열고 창 → 색보정 스튜디오를 선택한다. 기본 보정과 휠 조정 후 버전을 저장하고 룩을 골라 분할 비교한다. 적용 후 조정 레이어 썸네일을 더블클릭하면 다시 편집한다. Esc는 초안을 폐기한다. [사용법](COLOR_GRADING.md) 및 [다음 단계](PHASE_058_PREPARATION.md)에 픽셀 단위 변환과 위치 의존 효과의 구분을 정리했다.
