# 파일 호환성 표 · 1.0.0-alpha

실측 환경은 Windows 11, Chrome 159, Canvas 2D와 모듈 Worker다. 입력은 RGB 8비트 편집 픽셀로 변환한다. PASS는 기재한 표본의 통과를 뜻한다. PARTIAL은 하위 형식 제한, EXPERIMENTAL은 외부 편집 호환성 검증 부족을 나타낸다. — 는 NOT SUPPORTED다. 상세 표본에는 PHASE 009의 독립 교차 판독 결과를 포함한다. PHASE 010에서 여러 브라우저로 확인한 범위는 [브라우저 검증](BROWSER_COMPATIBILITY.md)에서 구분한다.

| 형식     | 읽기    | 출력         | 알파 / 레이어          | 모드·심도                | 해상도                  | EXIF / ICC       | 압축·표본 및 한계                                                               |
| -------- | ------- | ------------ | ---------------------- | ------------------------ | ----------------------- | ---------------- | ------------------------------------------------------------------------------- |
| .bcanvas | PASS    | PASS         | 예 / 예                | RGB8                     | PPI                     | 요약 정보        | ZIP 1.0.0, 002·008 및 PSD 편집 후 저장                                          |
| PNG      | PASS    | PASS         | 예 / —                 | RGB·Gray·Indexed → RGBA8 | pHYs                    | 감지 / 감지      | Deflate, 팔레트·회색·반투명. 16비트 변환 및 인터레이스 별도 표본 NOT RUN        |
| JPEG     | PASS    | PASS         | 배경 합성 / —          | RGB8                     | JFIF, EXIF 읽기         | 방향 8종 / 감지  | 기본·프로그레시브 입력, 품질 1–100. CMYK 정확도 미보장                          |
| WebP     | PASS    | PASS         | 예 / —                 | RGB8                     | —                       | 감지 / 감지      | 브라우저 VP8, WASM VP8L 확인. 애니메이션은 대표 프레임                          |
| BMP      | PARTIAL | PASS         | 명시적 마스크 입력 / — | 24·32 입력, 24 출력      | 픽셀/m                  | — / —            | BGR 패딩·상하 방향. BI_RGB와 지정된 BGRA 마스크. 압축 BMP 미지원                |
| TIFF     | PARTIAL | PARTIAL      | 예 / —                 | Gray·RGB(A)8 → RGBA8     | inch·cm 읽기, inch 출력 | 일부 태그 / 감지 | 연속 스트립, Raw·Deflate. 2페이지 선택 판독. 타일·LZW·예측기·CMYK·16비트 제외   |
| GIF      | PARTIAL | PARTIAL      | 이진 / —               | Indexed ≤256             | —                       | — / —            | LZW, 2프레임 입력 중 첫 프레임, 정적 팔레트·디더링                              |
| AVIF     | PARTIAL | PASS         | 예 / —                 | RGB8                     | —                       | — / colr         | 정지 AV1. 브라우저 입력·WASM 출력. HDR 편집 및 시퀀스 제외                      |
| SVG      | PARTIAL | —            | 예 / —                 | RGBA8 변환               | 문서 PPI                | — / —            | 안전한 경로·도형·그라데이션·클립·텍스트 표본 2048². CSS·참조 파일·스크립트 제외 |
| ICO      | PARTIAL | PASS         | 예 / —                 | PNG, 24·32 DIB           | —                       | — / —            | Pillow PNG·DIB 입력, PNG 7크기 컨테이너 출력                                    |
| TGA      | PARTIAL | PASS         | 예 / —                 | 24·32                    | —                       | — / —            | True Color 2/10, Raw·RLE, 위·아래 원점, 색상표 제외                             |
| PSD      | PARTIAL | EXPERIMENTAL | 예 / 기본 그룹         | RGB8                     | ResolutionInfo          | — / 감지         | 기본 래스터 및 합성. [세부 제한](PSD_COMPATIBILITY.md)                          |

Pillow 13으로 외부 표본을 생성했다. 73×41 PNG를 BARA에서 10개 형식으로 출력해 Pillow의 load로 모두 읽었다. ICO는 최대 256², 나머지는 73×41이었다. PSD의 외부 검증 범위는 합성 픽셀이다. 이 테스트는 전체 형식 규격이나 다른 앱의 모든 편집 기능을 보증하지 않는다.

한 변 한도는 기본 8192, 저메모리 4096, TIFF·GIF·AVIF·TGA·PSD 4096, ICO 각 항목 256이다. 아이콘 생성 시 원본을 정사각형에 맞춘다. 프로젝트의 개별 원본은 최대 64개, 펼친 원본 총량은 384 MiB다.

기본 PNG·JPEG 출력과 프로젝트 저장은 OffscreenCanvas가 없는 환경에서 일반 캔버스로 전환한다. 모든 코덱이 동일한 환경에서 작동한다는 의미는 아니다. 개별 프로젝트와 작업 공간 형식 버전은 모두 1.0.0이다.

## Phase 011 · Advanced layers

PNG, JPEG, WebP, TIFF, TGA and asset workflows use the shared compositor. [Layer Comp export](LAYER_COMPS.md) evaluates an independent design for each file. PSD receives baked layer content with normal layer opacity kept separately. Group effects, custom group Fill or Pass Through require a single composite raster layer in PSD. Preserve advanced locks, editable effects and comp metadata in .bcanvas.
