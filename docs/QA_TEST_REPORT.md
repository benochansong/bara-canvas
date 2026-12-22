# PHASE 050 · QA 실행 원장

## 최종 결과 · 5.0.0-alpha

| 대상                            |  등록 |  실행 |  통과 | 실패 | 미실행 |
| ------------------------------- | ----: | ----: | ----: | ---: | -----: |
| Vitest · 53파일                 | 1,117 | 1,117 | 1,117 |    0 |      0 |
| Playwright · Chrome, 작업자 4개 |   318 |   318 |   318 |    0 |      0 |
| 합계                            | 1,435 | 1,435 | 1,435 |    0 |      0 |

Vitest 34.64초, Playwright 8.4분. 아래의 핵심 기준 100/100과 작업 A~J 10/10을 충족했다. ESLint와 타입 검사, 프로덕션 빌드가 통과했다. 번들 크기와 의존성 주석 경고가 남았다. ZIP을 푼 후 Chrome, Edge, Chromium, Firefox, WebKit에서 각각 기본 13단계와 기존 합성 프로젝트 재편집을 확인했다. Chrome에서는 022~050 예제 29개를 사본으로 저장하고 다시 열었다. 비교 범위는 [파일 형식](FILE_FORMAT.md)에 적었다.

### 화면 확인

로컬 자료 `release/BARA-CANVAS-050-QA.zip`에는 PNG 30장과 실행 기록이 있다. 시작과 문서 생성 01~02, 작업 영역·도구·패널 03~11, 선택·마스크·클리핑 12~15, 조정·곡선·필터 16~18, 텍스처·광도·합성 19~21, 입출력·설정 22~24, 언어와 화면 크기 25~29, 결과 30을 검토했다. 주요 창과 도구의 노출, 편집 영역, 한글과 영어, 좁은 화면에서의 배치를 확인했다. 긴 탭의 가로 스크롤은 남는다. 캡처 검토와 수치 기반 픽셀 검사를 구분했고 모든 화면의 모든 픽셀 또는 실물 모니터를 검사하지 않았다.

## 집계와 판정

Windows, Node 24.22.3, pnpm 11.25.0. 본문의 PASS는 적힌 입력과 조건에서 기대 결과를 확인했다는 의미다. 제품 전체의 상태는 [기능 원장](PHASE_050_MASTER_AUDIT.md)에 별도로 표시했다. 테스트, 시나리오, 기준 항목, 브라우저별 반복은 합산하지 않는다.

- 개발 서버는 127.0.0.1의 5187 포트에서 Playwright가 시작한다. Vitest 53파일 1,117건과 최종 Playwright 318건이 기본 등록 집합이다. 이전 312건 실행과 수정 중 재시험은 중복 제외했다.
- TypeScript AST로 UI 모듈 577개, 버튼 선언 1,191개 중 조건부 비활성 선언 410개를 확인했다. 이벤트 재검토 후보 1개는 Blending.tsx의 폼 제출 버튼이다. blend-ui에서 실제 적용 경로를 확인했다. 정적 import 순환 0건, 감사 패턴 경고 0건이다. 영어·한국어 각 4,290개 메시지 키에서 누락, 빈 문자열 및 중복이 없었다. 동적 문구의 번역 품질을 자동 판정하지 않았다.
- 한글·영어 각각 메뉴 10개, 하위 메뉴 29개에서 뒤로 가기 포함 표시 행 532개와 비활성 185개의 제목을 확인했다. 실제 메뉴에는 Object가 있으며 독립 Type 메뉴는 없다. 문자 삽입은 도구 모음에 있다. 메뉴를 여는 검사와 개별 동작 검사를 구분했다. 모든 상태 조합에서 1,191개 선언을 하나씩 클릭한 기록은 없다.
- 1280×720, 1366×768, 1440×900, 1536×864, 1920×1080, 2560×1440, 3440×1440, 3840×2160. 각각의 DPR은 1, 1.25, 1.5, 1.75, 1, 1, 1, 1이며 1280×720을 2에서도 확인했다. OS 배율 전체 조합과 실물 펜을 대체하는 결과가 아니다.
- [파일 형식](FILE_FORMAT.md)과 [성능](PERFORMANCE_REPORT.md)을 함께 본다. `platforms`는 e2e/platforms.mjs, `corpus`는 로컬에서 보관한 생성 예제 검사, `full`은 전체 등록 집합이다. 나머지 이름은 e2e의 .spec.ts다.

## 핵심 100개

| 번호 | 항목                         | 결과 | 근거                                                    | 검사 범위                                |
| ---- | ---------------------------- | ---- | ------------------------------------------------------- | ---------------------------------------- |
| 001  | 프로그램 개발 서버 실행      | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 002  | Production Build 실행        | PASS | platforms                                               | 배포 ZIP을 푼 후 HTTP에서 시작           |
| 003  | 초기 화면 정상 표시          | PASS | [workflows50](../e2e/workflows50.spec.ts)               | 시나리오 단언                            |
| 004  | 새 문서 생성                 | PASS | [master50](../e2e/master50.spec.ts)                     | 시나리오 단언                            |
| 005  | 여러 문서 열기               | PASS | [milestone-recovery](../e2e/milestone-recovery.spec.ts) | 시나리오 단언                            |
| 006  | 문서 탭 전환                 | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 007  | 저장되지 않은 문서 닫기 경고 | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 008  | 최근 문서 관리               | PASS | [projects](../e2e/projects.spec.ts)                     | 최근 파일 비우기                         |
| 009  | 작업 환경 저장 및 복원       | PASS | [workspace](../e2e/workspace.spec.ts)                   | 시나리오 단언                            |
| 010  | 언어 실시간 전환             | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 011  | PNG 불러오기                 | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 012  | JPEG 불러오기                | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 013  | WebP 불러오기                | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 014  | .bcanvas 저장                | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 015  | .bcanvas 다시 열기           | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 016  | 이전 프로젝트 파일 호환성    | PASS | corpus                                                  | 022~049 예제와 050 사본                  |
| 017  | 자동 저장                    | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 018  | 비정상 종료 복구             | PASS | [workflows50](../e2e/workflows50.spec.ts)               | 두 탭의 unload 생략 후 복구              |
| 019  | 투명 PNG 출력                | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 020  | 손상된 파일 오류 처리        | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 021  | 캔버스 확대 및 축소          | PASS | [render](../e2e/render.spec.ts)                         | 시나리오 단언                            |
| 022  | 화면 이동                    | PASS | [editor](../e2e/editor.spec.ts)                         | 시나리오 단언                            |
| 023  | Device Pixel Ratio 좌표      | PASS | [milestone-display](../e2e/milestone-display.spec.ts)   | milestone-display 및 workflows50         |
| 024  | 이미지 크기 변경             | PASS | [image](../e2e/image.spec.ts)                           | 시나리오 단언                            |
| 025  | 캔버스 크기 변경             | PASS | [image](../e2e/image.spec.ts)                           | 시나리오 단언                            |
| 026  | Crop                         | PASS | [image](../e2e/image.spec.ts)                           | 시나리오 단언                            |
| 027  | Rotate                       | PASS | [transform](../e2e/transform.spec.ts)                   | 시나리오 단언                            |
| 028  | Free Transform               | PASS | [transform](../e2e/transform.spec.ts)                   | 시나리오 단언                            |
| 029  | Perspective Transform        | PASS | [transform](../e2e/transform.spec.ts)                   | 시나리오 단언                            |
| 030  | 타일 경계 렌더링             | PASS | [clipping-pixels](../e2e/clipping-pixels.spec.ts)       | 511·512·513·1023·1024 경계               |
| 031  | 레이어 생성 및 삭제          | PASS | [layers](../e2e/layers.spec.ts)                         | 시나리오 단언                            |
| 032  | 레이어 복제                  | PASS | [layers](../e2e/layers.spec.ts)                         | 시나리오 단언                            |
| 033  | 레이어 순서 변경             | PASS | [layers](../e2e/layers.spec.ts)                         | 시나리오 단언                            |
| 034  | 그룹 생성 및 해제            | PASS | [layers](../e2e/layers.spec.ts)                         | 시나리오 단언                            |
| 035  | 레이어 잠금                  | PASS | [layers](../e2e/layers.spec.ts)                         | 시나리오 단언                            |
| 036  | 레이어 표시 상태             | PASS | [projects](../e2e/projects.spec.ts)                     | 시나리오 단언                            |
| 037  | Layer Opacity 및 Fill        | PASS | [advanced](../e2e/advanced.spec.ts)                     | 시나리오 단언                            |
| 038  | Blend Mode                   | PASS | [blend-pixels](../e2e/blend-pixels.spec.ts)             | 시나리오 단언                            |
| 039  | Layer Styles                 | PASS | [style-pixels](../e2e/style-pixels.spec.ts)             | 시나리오 단언                            |
| 040  | Smart Object 수정            | PASS | [smart-ui](../e2e/smart-ui.spec.ts)                     | 스마트 콘텐츠와 공유 상태                |
| 041  | Rectangle Selection          | PASS | [selection-ui](../e2e/selection-ui.spec.ts)             | 시나리오 단언                            |
| 042  | Elliptical Selection         | PASS | [selection-engine](../e2e/selection-engine.spec.ts)     | 시나리오 단언                            |
| 043  | Lasso                        | PASS | [lasso-ui](../e2e/lasso-ui.spec.ts)                     | 시나리오 단언                            |
| 044  | Magnetic Lasso               | PASS | [magnetic-ui](../e2e/magnetic-ui.spec.ts)               | 시나리오 단언                            |
| 045  | Magic Wand                   | PASS | [wand-ui](../e2e/wand-ui.spec.ts)                       | 시나리오 단언                            |
| 046  | Quick Selection              | PASS | [quick-ui](../e2e/quick-ui.spec.ts)                     | 시나리오 단언                            |
| 047  | Color Range                  | PASS | [range-ui](../e2e/range-ui.spec.ts)                     | 시나리오 단언                            |
| 048  | Feather                      | PASS | [modify-ui](../e2e/modify-ui.spec.ts)                   | 시나리오 단언                            |
| 049  | Select and Mask              | PASS | [refine-ui](../e2e/refine-ui.spec.ts)                   | 시나리오 단언                            |
| 050  | Alpha Matting                | PASS | [integration-scenes](../e2e/integration-scenes.spec.ts) | 합성 이미지 기반                         |
| 051  | Brush Painting               | PASS | [brush-ui](../e2e/brush-ui.spec.ts)                     | 시나리오 단언                            |
| 052  | Pencil                       | PASS | [drawing-ui](../e2e/drawing-ui.spec.ts)                 | 시나리오 단언                            |
| 053  | Eraser                       | PASS | [drawing-safety](../e2e/drawing-safety.spec.ts)         | 시나리오 단언                            |
| 054  | Brush Dynamics               | PASS | [dynamics-scenes](../e2e/dynamics-scenes.spec.ts)       | 가상 펜 입력                             |
| 055  | Brush Preset                 | PASS | [master-library](../e2e/master-library.spec.ts)         | 시나리오 단언                            |
| 056  | Clone Stamp                  | PASS | [clone-scenes](../e2e/clone-scenes.spec.ts)             | 시나리오 단언                            |
| 057  | Healing Brush                | PASS | [healing-scenes](../e2e/healing-scenes.spec.ts)         | 시나리오 단언                            |
| 058  | Patch Tool                   | PASS | [patch-scenes](../e2e/patch-scenes.spec.ts)             | 시나리오 단언                            |
| 059  | Dodge 및 Burn                | PASS | [retouch-scenes](../e2e/retouch-scenes.spec.ts)         | 시나리오 단언                            |
| 060  | Blur, Sharpen 및 Smudge      | PASS | [filter-scenes](../e2e/filter-scenes.spec.ts)           | 시나리오 단언                            |
| 061  | Raster Mask 생성             | PASS | [mask-ui](../e2e/mask-ui.spec.ts)                       | 시나리오 단언                            |
| 062  | 마스크 브러시 편집           | PASS | [integration-scenes](../e2e/integration-scenes.spec.ts) | 경계 수정 전후 원본 ID 비교              |
| 063  | Mask Density 및 Feather      | PASS | [mask-precision](../e2e/mask-precision.spec.ts)         | 시나리오 단언                            |
| 064  | Mask Transform               | PASS | [mask-studio](../e2e/mask-studio.spec.ts)               | 시나리오 단언                            |
| 065  | Vector Mask 생성             | PASS | [vector-studio](../e2e/vector-studio.spec.ts)           | 시나리오 단언                            |
| 066  | Pen Tool                     | PASS | [vector-studio](../e2e/vector-studio.spec.ts)           | 시나리오 단언                            |
| 067  | Bézier Handle 수정           | PASS | [vector-studio](../e2e/vector-studio.spec.ts)           | 시나리오 단언                            |
| 068  | Boolean Path Operations      | PASS | [vector-scenes](../e2e/vector-scenes.spec.ts)           | 시나리오 단언                            |
| 069  | Clipping Mask                | PASS | [clipping-pixels](../e2e/clipping-pixels.spec.ts)       | 128 기준 알파에 3개 클립                 |
| 070  | Group Mask                   | PASS | [clip-scenes](../e2e/clip-scenes.spec.ts)               | Pass Through 배경 보존                   |
| 071  | Brightness and Contrast      | PASS | [adjust-scenes](../e2e/adjust-scenes.spec.ts)           | 시나리오 단언                            |
| 072  | Levels                       | PASS | [systems50](../e2e/systems50.spec.ts)                   | 시나리오 단언                            |
| 073  | Curves                       | PASS | [adjust](../e2e/adjust.spec.ts)                         | 시나리오 단언                            |
| 074  | Exposure                     | PASS | [adjust](../e2e/adjust.spec.ts)                         | 시나리오 단언                            |
| 075  | Hue and Saturation           | PASS | [adjust-scenes](../e2e/adjust-scenes.spec.ts)           | 시나리오 단언                            |
| 076  | Color Balance                | PASS | [systems50](../e2e/systems50.spec.ts)                   | 시나리오 단언                            |
| 077  | Gradient Map                 | PASS | [systems50](../e2e/systems50.spec.ts)                   | 시나리오 단언                            |
| 078  | Smart Filter Stack           | PASS | [smart-gallery](../e2e/smart-gallery.spec.ts)           | 시나리오 단언                            |
| 079  | Gaussian 및 Motion Blur      | PASS | [smart-gallery](../e2e/smart-gallery.spec.ts)           | 22종 모두 실행                           |
| 080  | 필터 마스크 편집             | PASS | [smart-masks](../e2e/smart-masks.spec.ts)               | 시나리오 단언                            |
| 081  | 개별 RGB 채널 편집           | PASS | [channels-ui](../e2e/channels-ui.spec.ts)               | 시나리오 단언                            |
| 082  | Alpha Channel 생성           | PASS | [channels-scenes](../e2e/channels-scenes.spec.ts)       | 시나리오 단언                            |
| 083  | Channel Calculations         | PASS | [channels-scenes](../e2e/channels-scenes.spec.ts)       | 시나리오 단언                            |
| 084  | Texture Packing 및 Unpacking | PASS | [channels-ui](../e2e/channels-ui.spec.ts)               | 투명 데이터 (185,91,38,0)                |
| 085  | Luminosity Mask              | PASS | [master50](../e2e/master50.spec.ts)                     | 그룹 자식 변경 및 이력                   |
| 086  | Auto Align Layers            | PASS | [composite-scenes](../e2e/composite-scenes.spec.ts)     | 시나리오 단언                            |
| 087  | Panorama Stitching           | PASS | [composite-ui](../e2e/composite-ui.spec.ts)             | 시나리오 단언                            |
| 088  | Focus Stacking               | PASS | [systems50](../e2e/systems50.spec.ts)                   | 수동 마스크와 Smart Sharpen              |
| 089  | Exposure Fusion              | PASS | [systems50](../e2e/systems50.spec.ts)                   | 시나리오 단언                            |
| 090  | Color Matching               | PASS | [composite-scenes](../e2e/composite-scenes.spec.ts)     | 시나리오 단언                            |
| 091  | Undo 및 Redo 반복            | PASS | [brush-load](../e2e/brush-load.spec.ts)                 | 105회 추가 입력 뒤 잔존 100단계          |
| 092  | 저장 시점 Dirty State        | PASS | [history](../e2e/history.spec.ts)                       | 시나리오 단언                            |
| 093  | 대용량 이미지 불러오기       | PASS | [image-load](../e2e/image-load.spec.ts)                 | 8K 하위 부하 포함                        |
| 094  | 다수 레이어 렌더링           | PASS | [clip-scale](../e2e/clip-scale.spec.ts)                 | 시나리오 단언                            |
| 095  | Worker 취소                  | PASS | [composite-scale](../e2e/composite-scale.spec.ts)       | 중단과 후속 요청 확인                    |
| 096  | 메모리 리소스 해제           | PASS | [large50](../e2e/large50.spec.ts)                       | 자원 참조 수와 표본 힙. 장기 누수 미판정 |
| 097  | 입력 도중 문서 전환          | PASS | [integration-scenes](../e2e/integration-scenes.spec.ts) | 분석·문서 전환 및 드로잉 취소            |
| 098  | 미리보기와 최종 출력 비교    | PASS | [smart-scale](../e2e/smart-scale.spec.ts)               | 타일·합성·PNG 및 저장 전후 비교          |
| 099  | 기존 기능 회귀 검사          | PASS | full                                                    | Vitest 및 Chrome 전수                    |
| 100  | 전체 사용자 작업 흐름 검증   | PASS | [workflows50](../e2e/workflows50.spec.ts)               | 아래 A~J 범위                            |

## 합성 시료를 사용한 작업 A~J

실제 브라우저에서 실행했다. 엔진을 직접 호출한 단계와 사용자 조작을 모사한 단계를 혼용했다. 시료는 기하 패턴과 생성한 풍경, 마스크와 도형을 사용했다.

| 작업          | 수행과 결과                                                                                                                                                                 | 근거                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| A · 배경 제거 | PNG 디코딩, 빠른 선택, 머리카락 보정, 새 마스크, 가장자리 브러시, 배경 교체와 숨김, 투명 PNG 확인 및 복구한 마스크 합 비교                                                  | integration-scenes, mask-ui               |
| B · 건축      | 건물 윤곽 벡터, 투영된 하늘, 외벽 클리핑, 광도 마스크 적용 노출 조정, 출력과 복원. 테스트 데이터 초기 구성 중 투영 버전 누락을 판독기가 거부해 정상 변형 메타데이터로 교정  | systems50, transform, vector-studio       |
| C · 아이콘    | 1024² 투명 문서, 타원 경계, 이미지 클립, 획과 외부 광선, 광도 보정, 1024/512/256 PNG 크기 및 재열기 픽셀 비교                                                               | systems50                                 |
| D · 포스터    | 펜과 동일한 앵커 모델, 제품 벡터 마스크, 배경, 접촉 그림자·반사·색과 빛, 문자 도구로 STUDIO 입력 및 PNG 출력. 펜 포인터 조작은 별도 검사                                    | systems50, vector-studio                  |
| E · 풍경      | Levels, Curves, Color Balance, 광도 마스크, Gradient Map, 원본 레이어에 Add Noise, 원본 대비 변경 및 재열기 일치                                                            | systems50                                 |
| F · 텍스처    | AO·Roughness·Metallic 별도 입력, ORM과 알파 0, 3D 프리뷰, PNG와 ZIP의 RGBA 재판독 및 설정 재열기                                                                            | channels-ui, channels-scenes              |
| G · 다중 노출 | 3개 입력 정렬과 잔상 지도, 우선 영역 브러시, 융합, 조정, 저장, 재판독 및 설정 변경 후 revision 2 확인                                                                       | systems50, composite-scenes               |
| H · 다중 초점 | 3개 입력 정렬과 초점 지도, 수동 보정, 초점 합성, Smart Sharpen과 PNG, 5입력 추가 검증                                                                                       | systems50, composite-scenes               |
| I · 대형 문서 | 4K 문서, 그룹·클리핑, 필터, 조정 2개, 획 10개, 확대·이동과 이력 왕복, 저장, 페이지 재시작 후 레이어 관계 확인                                                               | large50                                   |
| J · 복구      | 서로 다른 이미지 두 개 편집, 실제 자동 저장 함수 호출, 종료 핸들러 없이 닫기, 새 페이지에서 모두 복구, 추가 편집 및 새 파일 저장. 타이머·공간 부족·손상 행 분리는 별도 검사 | workflows50, projects, milestone-recovery |

## 오차와 경계

- clipping-pixels는 원본 128/255에 래스터 128/255, 벡터 0.5, 레이어 0.5를 곱한 알파를 16±1로 검사한다. 벡터 안쪽은 32±1이다. 기준 레이어 알파와 Fill 조합은 양자화 오차 2 이내, 0 마스크 밖의 배경은 완전 일치다.
- systems50은 저장 직전·복원 직후 렌더 RGBA 바이트를 비교한다. master50은 128 선택의 출력 알파와 빈 선택의 적용 금지를 검사한다. 일반 투명 이미지에서 보이지 않는 RGB는 바뀔 수 있다. 데이터 전용 PNG는 원시 바이트를 검사한다.
- 실물 기기·장시간 누수, 모든 브라우저에서의 전체 회귀, 원격 엔진 로더, 강제 GPU 장치 제거, 모든 플러그인과 OS 파일 권한 조합은 검증을 유보했다. 오류 조건은 합성 손상 파일과 통제된 저장 실패를 사용했다.
