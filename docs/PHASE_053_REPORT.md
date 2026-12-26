# PHASE 053 · Color Palette & Library · 5.3.0-alpha

## 구현 결과

0040911의 051·052 보고서와 053 준비 문서, 기능표와 알려진 문제, 계산 및 저장 소스를 확인했다. 기존 색상과 배색 엔진을 사용하며 원본 이미지를 변경하는 작업은 명시적 스타일 적용으로 제한한다.

| 상태            | 기능과 범위                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| COMPLETE        | 사용자·내장·문서 범위, 팔레트 생성과 분류 변경, 복제, 병합, 분할, 그룹 트리, 견본 다중 편집, 잠금, 즐겨찾기, 최근색, 휴지통과 복구                                                                    |
| COMPLETE        | 7개 보기, 검색과 필터, 안정 정렬, 유사색, 분류, 중복 후보, 대비와 색각 미리보기, Color Picker와 Harmony 전달                                                                                          |
| COMPLETE        | IndexedDB 트랜잭션과 이전 스냅샷, 충돌 감지, 사용자 세션 실행 취소, 문서 이력과 독립 복사, .bpalette와 .bcolorlib                                                                                     |
| PARTIAL         | 전용 영구 도킹은 없고 기존 도크와 Window 메뉴에서 크기 조절 가능한 모달을 연다. 견본·그룹·팔레트와 도구 대상의 드래그를 제공한다. 별도 창 사이 드래그와 임의 텍스트·벡터 채움 편집은 제공하지 않는다  |
| PARTIAL         | ASE 및 외부 형식은 [형식별 지원표](COLOR_FILE_FORMATS.md) 범위다. 템플릿 8가지와 직접 크기 설정을 지원하나 긴 이름이 밀집하면 축소된다. 휴지통에서 다른 팔레트로 직접 복원하는 기능은 견본에 한정한다 |
| FOUNDATION ONLY | 외부 앱 코드 예제 및 Global Color용 원본 ID                                                                                                                                                           |
| NOT RUN         | 외부 게임 엔진·Adobe 앱 호환, 물리적 디스플레이 측색, OS 저장공간 실제 소진, 전체 브라우저 테스트 모음                                                                                                |

## 데이터와 사용 안내

[모델과 분류](COLOR_PALETTE.md)에 편집 색상 공간, 고정밀 원본 RGB와 알파, 역할 및 출처를 정리했다. 신규 palettesV1 필드를 선택적으로 저장하며 이전 문서를 지원한다. 17개 분야 113개와 브랜드 예제 3개로 **총 116개, 784색**을 제공한다. 내장 데이터 전부를 스키마로 검사하고 전체 팔레트 조합의 고유성 및 게임 UI 10종의 기본 텍스트 대비를 검증했다.

pnpm install 후 pnpm dev를 실행하고 Window → Color Library를 연다. 프로젝트에 복사한 뒤 저장하면 해당 문서에 독립적으로 남는다. 사용자 데이터는 해당 브라우저에 남으므로 개발용 주소와 배포본의 주소가 다르면 별도 백업으로 옮긴다. [조작과 백업](COLOR_LIBRARY.md)을 참고한다.

## 검증과 개선

- Vitest 전체 56개 파일 1,330건 중 53번 54건 통과. 별도 브라우저 검사에서 실제 PNG 출력 크기, 영어·한국어 전환, 드래그와 실행 취소, 그룹과 휴지통, 재시작, 프로젝트 저장, Color Picker 취소, 배색 메타데이터, 비교 워커와 ASE·GPL 파일의 재가져오기를 확인했다.
- 1280×720, 1366×768, 1920×1080, 2560×1440에서 Chrome DPR 1.25로 레이아웃과 화면 기록을 확인했다. 라이브러리 화면의 과도한 요소 크기, 썸네일 높이와 Add Swatch 접근성 이름을 수정했다.
- 최초 10,000색 준비 시간이 102.5ms였다. 모든 견본에 RGB·HSL·OKLCH 문자열을 미리 생성하던 작업을 제거하고 검색어의 수치 표기를 해석했다. 전용 실행에서 최초 49.6ms, 준비 후 평균 5.26ms였다. 아래 값은 회귀 검사 중 별도 측정한 밀리초다. 준비된 텍스트 검색은 5회 평균이다. 단일 브라우저의 계산 시간이며 화면 그리기 및 디스크 저장 시간은 제외했다.

|   견본 | 인덱스 | 최초 분류 |  검색 | ΔE₀₀ 전체 비교 |
| -----: | -----: | --------: | ----: | -------------: |
|    100 |    0.1 |       0.8 |  0.06 |            1.3 |
|  1,000 |    0.6 |       6.2 |   0.5 |              7 |
| 10,000 |    4.9 |      64.1 |     9 |           19.7 |
| 50,000 |     24 |     276.3 | 54.38 |             68 |

- IndexedDB에서 오래된 작성자의 저장 거부와 손상된 현재 레코드의 이전 스냅샷 복원을 확인했다. 타입 검사, 린트와 구조 검사 통과. 633개 모듈, 순환 참조 0, 양 언어별 키 4,302개다. 기존 블렌딩 검토 항목 1개가 남는다.

- 최종 개발 서버 Chrome 71/71건 통과. 라이브러리 6개와 052 배색 9개, 기존 주요 회귀 56개를 포함한다. 5.3.0-alpha 프로덕션 빌드와 패키지 116개 파일, 5,357,780바이트를 확인했다. Zod 주석과 대형 청크 경고가 남는다.
- 로컬 5.2와 5.3 ZIP에서 실제 052 예제의 내보내기 PNG가 629,268바이트로 일치했다. Summer Ocean 프로젝트 팔레트 6색 저장, 배색 6색 및 측정점 3개 보존, 다시 열어 PNG 바이트 일치 및 페이지·HTTP·콘솔 오류 0건을 확인했다.

## 수정한 파일

- `CHANGELOG.md`
- `README.md`
- `docs/CHROMA_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
- `docs/KNOWN_ISSUES.md`
- `package.json`
- `src/app/App.tsx`
- `src/core/commands/layers.ts`
- `src/core/document/model.ts`
- `src/engines/file/project/codec.ts`
- `src/engines/file/project/migration.ts`
- `src/engines/file/project/validation.ts`
- `src/i18n/messages.ts`
- `src/stores/chroma.ts`
- `src/workspace/chroma/Picker.tsx`
- `src/workspace/harmony/Studio.tsx`
- `src/workspace/panels/Dock.tsx`

## 추가한 파일

- `docs/COLOR_FILE_FORMATS.md`
- `docs/COLOR_LIBRARY.md`
- `docs/COLOR_PALETTE.md`
- `docs/PHASE_053_REPORT.md`
- `docs/PHASE_054_PREPARATION.md`
- `e2e/palette-storage.spec.ts`
- `e2e/palette.spec.ts`
- `src/core/chroma/palette/ase.ts`
- `src/core/chroma/palette/bridge.ts`
- `src/core/chroma/palette/card.ts`
- `src/core/chroma/palette/collections.ts`
- `src/core/chroma/palette/commands.ts`
- `src/core/chroma/palette/files.ts`
- `src/core/chroma/palette/model.ts`
- `src/core/chroma/palette/search.ts`
- `src/core/chroma/palette/storage.ts`
- `src/stores/palette.ts`
- `src/tests/palette.test.ts`
- `src/workspace/palette/Files.tsx`
- `src/workspace/palette/Filters.tsx`
- `src/workspace/palette/Grid.tsx`
- `src/workspace/palette/Inspector.tsx`
- `src/workspace/palette/Manage.tsx`
- `src/workspace/palette/Preview.tsx`
- `src/workspace/palette/Studio.tsx`
- `src/workspace/palette/Trash.tsx`
- `src/workspace/palette/common.tsx`
- `src/workspace/palette/compare.worker.ts`
- `src/workspace/palette/palette.css`

## 다음 단계

[054 준비](PHASE_054_PREPARATION.md)에 선택·레이어 샘플, 비율, 추출 결과와 팔레트의 연결 방식을 정리했다. [알려진 제한](KNOWN_ISSUES.md)에 저장소와 교환 형식의 한계를 기록했다.
