# BARA CHROMA · Gradient Engine

정의는 `src/core/chroma/gradient/model.ts`, 적용과 이력 경계는 `src/services/gradients.ts`에서 관리한다. 색상 곡선, 불투명도 곡선, 기하, 변형, 자유형, 메시, 디더, 노이즈와 맵 설정이 한 정의에 들어간다. 각 출력 경로는 필요한 필드만 읽는다.

## 좌표와 형태

샘플은 픽셀 중심에서 시작한다. 정규화된 좌표는 대상 크기를 곱해 픽셀로 변환한다. 중심 기준으로 축별 크기와 반전, 전단, 회전, 이동을 적용한다. 픽셀을 역행렬로 되돌린 뒤 시작점 A, 끝점 B, 축 D = B − A에 대해 u = dot(P − A,D)/dot(D,D), v = cross(D,P − A)/dot(D,D)/aspect를 구한다. 길이가 0이면 t = 0이다. 축 크기는 0.001 이상이고 특이행렬은 거절한다.

| 유형               | 위치 t                                                                                                                                              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Linear, Reflected  | u, abs(u)                                                                                                                                           |
| Diamond, Square    | abs(u) + abs(v), max(abs(u),abs(v))                                                                                                                 |
| Radial, Elliptical | 단위원에 초점을 놓고 초점부터 샘플까지의 거리를 같은 광선의 원 경계 거리로 나눈다. 초점 길이는 0.9999 이내로 제한한다. inner 이후를 0–1로 조정한다. |
| Angular, Conic     | atan2(v,u) 방향을 한 바퀴로 접은 뒤 sweep으로 나눈다. 시작선은 0이며, 연결 모드는 왕복 삼각파로 양끝을 맞춘다.                                      |
| Polygon            | 반각 k = π/n, 반지름 r, 극각 θ에 대해 r cos((θ mod 2k) − k)/cos(k)                                                                                  |
| Star               | 접은 부채꼴 각 φ = k − abs((θ mod 2k) − k)에 대해 r [sin(k−φ) + sin(φ)/star]/sin(k)                                                                 |
| Spiral             | frequency × r ± θ/(2π) + phase/360. Repeat로 여러 회전을 표시한다.                                                                                  |
| Wave               | u + amplitude × sin(2π × (frequency × v + phase/360))                                                                                               |
| Noise              | 시드로 만든 격자의 Value, Perlin 또는 여섯 옥타브 Fractal을 색상 곡선에 투영하고 HSV와 알파 범위를 적용한다.                                        |
| Freeform, Mesh     | [자유형 혼합](FREEFORM_GRADIENT.md)과 [Coons 패치](MESH_GRADIENT.md)                                                                                |

## 적용 경계

- Fill은 편집 가능한 정의와 대상 크기의 캐시를 래스터 레이어에 함께 기록한다. 일반 브러시로 캐시를 직접 칠할 수 없다. Rasterize는 현재 캐시를 유지하고 정의를 제거한다. Edit fill은 작업자에서 다시 렌더링한 뒤 교체한다.
- 일반 채우기의 Layer, Normalized, Object는 레이어 사각형을 공유한다. Document는 문서 좌표에 캐시를 고정하고 이동한 레이어의 사각형으로 자른다. 변형·크기 변경 후 캐시 재표본화에는 기존 렌더러가 관여한다.
- Raster는 레이어 좌표에서 타일을 복제하고 문서 좌표의 선택 커버리지를 곱한다. Alpha Lock이면 원본 알파를 복원한다. 달라진 타일만 기록한다.
- Map은 Linear Y, Lab L, OKLab L 또는 R/G/B 중 하나를 입력 범위와 중간점으로 정규화한다. 색상 곡선의 알파와 강도로 입력 RGB를 섞고 소스 알파를 유지한다. 공간 형태는 무시한다.
- Overlay와 Stroke는 스타일 렌더러의 거리장과 원래 합성 순서를 쓴다. Object와 Document는 각각 객체와 페이지 범위를 사용한다. Across는 부호 거리와 획의 위치·두께를 이용한다. Path는 적용할 때 첫 벡터 마스크 부분 경로를 월드 좌표로 평탄화해 저장한다. 가장 가까운 선분의 누적 길이로 색을 찾는다. 경로를 다시 변형하면 재적용한다.
- 레이어·조정 레이어 마스크, 필터 스택 마스크, 선택 영역은 기존 단일 채널과 새 회색값(0.2126 R + 0.7152 G + 0.0722 B)을 강도 × 알파로 섞는다. 기존 커버리지가 없으면 0에서 시작한다. Quick Mask와 공유할 때 Selection을 사용한다.

미리보기는 축소한 편집 캔버스에서 처리한다. Overlay와 Stroke는 현재 합성기를 쓴다. 새 Map은 합성 이미지의 색을 직접 치환해 보여 주므로 별도 블렌드, 선택, 불투명도와 그룹 범위는 적용 후 확인한다. [편집 안내](GRADIENT_EDITOR.md)와 [성능 기록](GRADIENT_PERFORMANCE.md)을 함께 참고한다.

## Legacy Layer Style gradients

Use Color stops or Opacity stops. Double-click the ramp to insert, drag a point or type its position. Keep 2–64 points per bank. The midpoint between adjacent stops is the location of 50% interpolation, bounded to 1–99%. Stable sorting makes the last point win at a duplicate coordinate. Interpolate encoded sRGB and alpha independently. Sixteen built-ins include several multi-stop metal ramps.

Document coordinates are inverse-mapped at device pixel centers. Rotate around the selected frame with the signed offsets. Linear uses projected position, reflected uses absolute position, radial uses radius, diamond uses the Manhattan norm and angle uses the wrapped polar angle. Reverse precedes interpolation. Dither hashes floored document positions.
