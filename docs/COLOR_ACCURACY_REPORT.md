# CHROMA 051 · 색상 정확도 및 성능

## 052 · Color Wheel & Harmony

- Geometry covers 0/360°, negative angles, center retention, reversed rotation and linked wraparound. The 360 integer RYB angle samples invert to nine decimal places. Reference HSV output checks all six vertices. The wheel background samples at pixel centers, with 0.25° steps for the RYB and OKLCH display tables.
- Boundary tests use 12 directions at L=0.64 with offsets −0.000001 and +0.00001. The selected OKLCH value is preserved beyond the sRGB boundary. The test also distinguishes P3 and sRGB limits. Exact PNG bytes are checked independently.
- Contrast tests cover 1, 21, below-threshold rounding, alpha composition, restricted suggestions and actual RGB8 results. Simulated linear red is checked against a Machado coefficient. These checks are software tests. See [Harmony](COLOR_HARMONY.md) for sources and interpretation.

## 계산 기준

[CSS Color 4 변환 예제와 정의](https://www.w3.org/TR/css-color-4/#color-conversion-code)를 기준으로 D65 원색 행렬과 Bradford 원추 응답을 사용한다. 행렬은 행 단위로 저장하고 열벡터에 곱한다. 역행렬은 같은 상수에서 한 번 계산한다. D65는 xy=(0.3127,0.3290), D50은 (0.3457,0.3585)다. CIE Lab은 216/24389 경계의 구간별 함수다. OKLab은 선형 RGB에서 LMS로 변환 후 부호 보존 세제곱근을 쓴다.

- 순수 빨강, 초록, 파랑의 상대 휘도 0.2126, 0.7152, 0.0722와 회색 sRGB 0.5의 선형값 약 0.214041을 확인했다. 흑백 중간색은 인코딩 RGB에서 128, 선형에서 188이다.
- [Sharma, Wu, Dalal 공개 기준](https://hajim.rochester.edu/ece/sites/gsharma/ciede2000/) 34쌍을 CIEDE2000으로 계산했다. 양방향 대칭성과 기준 오차 0.000051 미만을 검사했다. 색상 비교는 같은 D50 Lab에 맞추고 투명도는 따로 표시한다. RGB 거리와 OKLab 거리는 각 모델의 원래 단위다.
- 무손실 RGB 정수 왕복은 동일 바이트, 행렬 왕복은 기본 소수점 6자리, 공개 입력값의 자릿수에 따라 3~7자리로 검사했다. 색역 허용 오차는 선형 성분 1e-7이다. 최대 24회 이분 탐색을 사용한다. 매핑 및 최종 정수화로 발생하는 손실은 무손실 왕복과 구분했다.
- 입력 RGB를 직접 클리핑하기 전에 색역을 검사한다. 순백 부근 OKLab 역변환의 잔여 오차로 040 검사가 실패했다. 마지막 매핑 출력에서 대상 RGB로 제한한 후 재통과했다. 모든 실수와 임의 색역의 오차 상한을 증명한 결과는 아니다.

## 작업자 1개 · Windows Chrome 개발 빌드에서 측정한 단일 실행

[측정 코드](../e2e/chroma-scale.spec.ts). 연속 RGB 바이트를 16,384개 Float32 임시 공간으로 선형화·재인코딩하고 전체 원소를 비교했다. 1 / 1,000 / 100,000 / 1,000,000색에서 0.1 / 0.7 / 12.1 / 121.5 ms였다. 가장 작은 시료는 타이머 해상도와 초기화 영향을 받는다.

| 문서      |   전송 함수 패턴 처리 ms | 전체 문서 히스토그램 ms | 전후 JS 힙 표본 MiB |
| --------- | -----------------------: | ----------------------: | ------------------: |
| 1920×1080 |                     11.3 |                   347.3 |             41 → 53 |
| 3840×2160 |                    100.4 |                   294.1 |             53 → 88 |
| 7680×4320 |                    352.7 |                   840.8 |             88 → 79 |
| 8192×8192 | 원시 R 통계와 복사 314.5 |          색상 계산 생략 |             79 → 88 |

전체 문서 히스토그램은 균일한 #3366cc 배경을 합성하고 128행씩 Worker에 전달했다. 처음 세 크기에서 평균 휘도 약 0.145662, 선형 재지정 이후 0.388041을 확인했다. 실행 취소와 복구, 작업 취소, 상태 변경 시 오래된 요청의 거부도 확인했다. 패턴 처리는 128행 버퍼를 반복 사용한다. 8192² 입력은 알파 0을 포함한 같은 타일을 순회하고 재사용 버퍼를 확인했다. 8192² PNG 파일 전체를 메모리에 적재한 시험은 아니다. 장시간 메모리 정점 및 모니터 측색은 검사하지 않았다.

## 핵심 검사 80개

번호가 붙은 Vitest 항목은 [chroma.test.ts](../src/tests/chroma.test.ts)에 있다. 056~059의 상태 전이는 브라우저에서 하나의 통합 시험으로 수행했다. 기준 항목 개수와 러너의 시험 개수를 구분한다.

| 번호 | 대상                            | 실행 위치             | 판정 |
| ---- | ------------------------------- | --------------------- | ---- |
| 01   | RGB 8bit 정규화                 | Vitest                | PASS |
| 02   | RGB 역정규화                    | Vitest                | PASS |
| 03   | RGBA Alpha 보존                 | Vitest                | PASS |
| 04   | HEX 3자리 변환                  | Vitest                | PASS |
| 05   | HEX 4자리 변환                  | Vitest                | PASS |
| 06   | HEX 6자리 변환                  | Vitest                | PASS |
| 07   | HEX 8자리 변환                  | Vitest                | PASS |
| 08   | 잘못된 HEX 입력                 | Vitest                | PASS |
| 09   | RGB에서 HSL 변환                | Vitest                | PASS |
| 10   | HSL에서 RGB 변환                | Vitest                | PASS |
| 11   | RGB에서 HSV 변환                | Vitest                | PASS |
| 12   | HSV에서 RGB 변환                | Vitest                | PASS |
| 13   | RGB에서 HWB 변환                | Vitest                | PASS |
| 14   | HWB에서 RGB 변환                | Vitest                | PASS |
| 15   | Hue 360도 순환                  | Vitest                | PASS |
| 16   | Hue 음수 정규화                 | Vitest                | PASS |
| 17   | 무채색 Hue 처리                 | Vitest                | PASS |
| 18   | 완전 검정색 변환                | Vitest                | PASS |
| 19   | 완전 흰색 변환                  | Vitest                | PASS |
| 20   | 중립 회색 변환                  | Vitest                | PASS |
| 21   | sRGB에서 Linear RGB 변환        | Vitest                | PASS |
| 22   | Linear RGB에서 sRGB 변환        | Vitest                | PASS |
| 23   | sRGB 전달 함수 경계값           | Vitest                | PASS |
| 24   | Linear RGB에서 XYZ 변환         | Vitest                | PASS |
| 25   | XYZ에서 Linear RGB 변환         | Vitest                | PASS |
| 26   | D65에서 D50 적응                | Vitest                | PASS |
| 27   | D50에서 D65 적응                | Vitest                | PASS |
| 28   | XYZ에서 Lab 변환                | Vitest                | PASS |
| 29   | Lab에서 XYZ 변환                | Vitest                | PASS |
| 30   | Lab에서 LCH 변환                | Vitest                | PASS |
| 31   | LCH에서 Lab 변환                | Vitest                | PASS |
| 32   | RGB에서 OKLab 변환              | Vitest                | PASS |
| 33   | OKLab에서 RGB 변환              | Vitest                | PASS |
| 34   | OKLab에서 OKLCH 변환            | Vitest                | PASS |
| 35   | OKLCH에서 OKLab 변환            | Vitest                | PASS |
| 36   | OKLCH Chroma 0 처리             | Vitest                | PASS |
| 37   | sRGB Gamut 판정                 | Vitest                | PASS |
| 38   | Display P3 Gamut 판정           | Vitest                | PASS |
| 39   | 색역 외 원본값 보존             | Vitest                | PASS |
| 40   | Gamut Mapping 수렴              | Vitest                | PASS |
| 41   | 색역 내부 색상 유지             | Vitest                | PASS |
| 42   | RGB Distance 동일 색상          | Vitest                | PASS |
| 43   | CIE76 동일 색상                 | Vitest                | PASS |
| 44   | CIEDE2000 참조값 비교           | Vitest                | PASS |
| 45   | OKLab Distance                  | Vitest                | PASS |
| 46   | 거리 계산 대칭성                | Vitest                | PASS |
| 47   | sRGB 색상 보간                  | Vitest                | PASS |
| 48   | Linear RGB 색상 보간            | Vitest                | PASS |
| 49   | Lab 색상 보간                   | Vitest                | PASS |
| 50   | OKLab 색상 보간                 | Vitest                | PASS |
| 51   | Hue Shorter 경로                | Vitest                | PASS |
| 52   | Hue Longer 경로                 | Vitest                | PASS |
| 53   | 반투명 색상 보간                | Vitest                | PASS |
| 54   | Premultiplied Alpha 계산        | Vitest                | PASS |
| 55   | Alpha 0 예외 처리               | Vitest                | PASS |
| 56   | Color Picker 실시간 갱신        | chroma.spec.ts · A    | PASS |
| 57   | Color Picker Apply              | chroma.spec.ts · A    | PASS |
| 58   | Color Picker Cancel             | chroma.spec.ts · A    | PASS |
| 59   | 숫자 직접 입력                  | chroma.spec.ts · A    | PASS |
| 60   | 전경색 및 배경색 교환           | Vitest                | PASS |
| 61   | 마스크 편집 색상 복원           | Vitest                | PASS |
| 62   | Eyedropper 단일 샘플            | Vitest                | PASS |
| 63   | Eyedropper 평균 샘플            | Vitest                | PASS |
| 64   | Color Sampler 좌표 정확성       | Vitest                | PASS |
| 65   | Color History 중복 관리         | Vitest                | PASS |
| 66   | 사용자 색상 견본 저장           | Vitest                | PASS |
| 67   | 색상 문자열 복사 및 붙여넣기    | Vitest                | PASS |
| 68   | 기존 Adjustment Layer 결과 유지 | Vitest                | PASS |
| 69   | 기존 Color Range 호환성         | Vitest                | PASS |
| 70   | Luminosity Mask 계산 일치       | Vitest                | PASS |
| 71   | 데이터 텍스처 감마 변환 방지    | Vitest                | PASS |
| 72   | ORM 데이터 보존                 | Vitest                | PASS |
| 73   | 기존 프로젝트 호환성            | Vitest                | PASS |
| 74   | 프로젝트 저장 후 색상 복원      | Vitest                | PASS |
| 75   | Undo 및 Redo                    | Vitest                | PASS |
| 76   | Worker 작업 취소                | Vitest + chroma-scale | PASS |
| 77   | 오래된 연산 결과 폐기           | Vitest + chroma-scale | PASS |
| 78   | 대량 RGB 왕복 변환              | Vitest                | PASS |
| 79   | 전체 이미지와 타일 연산 일치    | Vitest                | PASS |
| 80   | 원본 이미지 데이터 보존         | Vitest                | PASS |
