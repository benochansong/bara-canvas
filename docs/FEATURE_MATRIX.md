# PHASE 001–009 기능 검증표 · 1.0.0-alpha

판정 단위는 아래에 명시한 기능과 지원 범위다. COMPLETE는 해당 범위의 구현과 표본 검증, PARTIAL은 일부 범위 지원, EXPERIMENTAL은 호환성 검증이 제한된 구현이다. NOT IMPLEMENTED는 실제 편집 경로가 없고 NOT TESTED는 실행 증거가 없다. 필수 경로의 실패는 BROKEN, 환경 때문에 판단할 수 없으면 BLOCKED로 분류한다.

| 단계 | 계획 및 판정 대상                                                  | 상태            | 실제 근거 또는 한계                                                                 |
| ---- | ------------------------------------------------------------------ | --------------- | ----------------------------------------------------------------------------------- |
| 001  | 시작 화면, 탭, 프리셋 7개와 사용자 지정 크기, 배경 4종             | COMPLETE        | alpha.spec에서 8개 독립 문서의 크기, PPI, 배경 픽셀 확인                            |
| 001  | 기본 영문, 한국어 전환, 환경 설정                                  | COMPLETE        | 언어 유지, 키 동등성, 조합 입력 차단, 한영 화면 검사                                |
| 001  | 도구 모음의 미구현 페인팅 도구와 Gaussian 필터                     | NOT IMPLEMENTED | 비활성 항목. 브러시와 AI 편집 제외                                                  |
| 002  | 저장, 다른 이름, 모두 저장, 닫기 취소, 손상 파일 격리              | COMPLETE        | projects.spec 및 5개 탭의 저장 아카이브별 치수, 줌, 이미지 비교                     |
| 002  | 자동 저장, 재시작, 정상·손상 사본 격리                             | COMPLETE        | 저장 거부와 할당량 실패 후 재시도, 복구 상태와 파일 핸들 검사                       |
| 002  | 브라우저 밖 다운로드 완료 감지                                     | PARTIAL         | 확인 단계 제공. 실제 디스크 확인은 사용자에게 필요                                  |
| 003  | Canvas 2D, 타일, 영역 갱신, 좌표 및 합성                           | COMPLETE        | render.spec, 512px 경계, DPR 변환과 원본 크기 출력                                  |
| 003  | WebGL 및 WebGPU 렌더러                                             | NOT IMPLEMENTED | Canvas 2D 사용                                                                      |
| 004  | 레이어 생성, 이동, 잠금, 숨김, 복제, 그룹, 혼합과 병합             | COMPLETE        | 레이어 및 history 테스트, 공유 이미지 500행, 그룹 2단계 저장 전후 픽셀 비교         |
| 004  | 클리핑, 레이어 스타일, 마스크, 조정 레이어                         | NOT IMPLEMENTED | 향후 단계 대상                                                                      |
| 005  | 명령, Undo, Redo, 분기, 스냅샷, 메모리 정리                        | COMPLETE        | 100단계 픽셀 동일성, 내역 이동과 탭 격리, 스냅샷 복원                               |
| 005  | 세션 간 실행 취소 내역 저장                                        | NOT IMPLEMENTED | 프로젝트를 열면 새 내역 시작                                                        |
| 006  | 패널 도킹, 분리, 크기, 레이아웃 저장, 단축키 설정                  | COMPLETE        | workspace.spec의 50회 반복, 재시작, 한글 .bworkspace, 키 충돌 검사                  |
| 006  | 모든 기기와 사용자 배율의 접근성                                   | PARTIAL         | 7개 뷰포트와 8개 UI 배율. 모바일·화면 낭독기 인증 제외                              |
| 007  | 이동, 다중 선택, 정렬, 분배, 스냅, 자유 변형                       | COMPLETE        | 포인터, 수치 입력, 내역 통합, 원본 보존 검사                                        |
| 007  | 고급 원근 변형                                                     | EXPERIMENTAL    | 프로젝션 왕복과 픽셀 표본. 모든 왜곡 및 확대 조합의 정밀도 미보장                   |
| 008  | 이미지·캔버스 크기, PPI, 앵커, 회전, 필터, 비파괴 자르기           | COMPLETE        | 드래그, 작업 취소, 재열기, 숨었던 영역 표시 및 ZIP 배치                             |
| 008  | 원근 자르기와 기울기 보정                                          | PARTIAL         | 비대칭 격자와 사각형 표본, 극단적 투영 제외                                         |
| 009  | PNG·JPEG, 출력 비교, 레이어 추출, 일괄 변환, 게임 에셋             | COMPLETE        | 실제 파일과 ZIP 검사, 취소 및 개별 실패 격리, Pillow 교차 판독                      |
| 009  | WebP·AVIF·BMP·GIF·TIFF·ICO·TGA·SVG                                 | PARTIAL         | [형식별 검증](FILE_COMPATIBILITY.md). 브라우저별 코덱, 정적 프레임과 하위 규격 제한 |
| 009  | PSD 읽기·쓰기                                                      | EXPERIMENTAL    | [RGB8 래스터, 그룹 및 합성](PSD_COMPATIBILITY.md) 중심                              |
| 009  | Photoshop과의 직접 왕복, 실제 Safari 장치, BARA ENGINE 직접 임포트 | NOT TESTED      | 독립 합성 판독과 범용 게임 파일 생성까지만 검증                                     |

세부 실행 범위와 통과 기준은 [QA 보고서](QA_REPORT.md), 수정 전후 상태는 [결함 보고서](BUG_FIX_REPORT.md)에 기록했다.

## Phase 011 · Advanced layers

| 기능                                                 | 상태            | 근거                                                                  |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------- |
| 효과 4종, 칠, 잠금 6종, 격리, 속성 복사, 구성과 출력 | COMPLETE        | advanced.test.ts, advanced.spec.ts, advanced-pixels.spec.ts           |
| 그룹 통과, 래스터화, PSD 전달                        | PARTIAL         | 중립 그룹만 통과, 효과 있는 변형 단독 굽기 제외, 고급 그룹은 PSD 병합 |
| 레이어 연결, 클리핑, 마스크, 스마트 오브젝트, 조정   | FOUNDATION ONLY | 참조, 알파, 재귀 및 합성 입력 계약                                    |
| 대형 이미지와 반복 편집                              | PARTIAL         | [측정값과 한계](PHASE_011_REPORT.md)                                  |

## Phase 012 · 레이어 관계

| 기능                                     | 상태            | 범위                                                                |
| ---------------------------------------- | --------------- | ------------------------------------------------------------------- |
| 연결과 임시 해제, 이동 및 공통 변형      | COMPLETE        | 부모가 다른 대상, 위치 잠금, 부분 해제, 복제와 실행 취소            |
| 알파 클리핑, 다중 합성, 미리보기 및 출력 | COMPLETE        | [합성 규칙](CLIPPING_COMPOSITION.md), [테스트](PHASE_012_REPORT.md) |
| 그룹 클리핑과 체인 래스터화              | PARTIAL         | 독립 합성 그룹만 기준과 콘텐츠로 사용. 새 래스터는 표준 기준만 허용 |
| PSD 교환                                 | EXPERIMENTAL    | 클리핑 포함 문서는 단일 래스터, 이동 연결 제외                      |
| 픽셀·벡터 마스크, 고급 스타일과 Blend If | FOUNDATION ONLY | 관계와 효과 확장 지점만 존재                                        |

## 013 · 혼합

[27종 표](BLEND_MODES.md), 분리 범위, 조건 미리보기, [채널](CHANNEL_BLENDING.md), 프로젝트 복원 및 PNG는 COMPLETE. PSD PARTIAL. 전용 GPU 경로 FOUNDATION ONLY.

## Phase 014

Color, Gradient, Pattern overlays COMPLETE. Shading parameters and margins FOUNDATION ONLY. PSD PARTIAL. [Style engine](LAYER_STYLE_ENGINE.md).
