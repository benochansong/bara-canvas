# Gradient interpolation

색상은 CHROMA의 확장 sRGB 실수 3개와 0–1 알파로 유지한다. HEX는 표시와 일부 교환 형식에서 쓴다.

1. 위치에 Pad, Repeat, Reflect, Transparent Outside 또는 Custom Repeat를 적용한다. Repeat는 t − floor(t), Reflect는 주기 2의 삼각파다. 사용자 반복은 시작점과 횟수, 위상, 틈을 반영하고 범위 밖과 틈은 투명하다. 그다음 Reverse를 적용한다.
2. 색과 불투명도 배열을 각각 위치와 order 순으로 안정 정렬한다. 위치가 같은 경우 그 점의 색은 마지막 순서가 결정한다. 왼쪽에서는 첫 순서로 접근한다. 두 배열은 각각 2–256개를 허용한다.
3. 구간 진행률 x를 x^(log(0.5)/log(midpoint))로 바꾼다. 0과 1은 고정한다. 왼쪽 포인트의 Linear, Smoothstep, Smootherstep, Ease In, Ease Out, Ease In Out, Step, Cubic Bezier, Custom Curve 중 하나를 적용한다. 사용자 곡선은 단일 3차 Bézier이며 x를 이분 탐색한다. 마지막으로 smoothness 비율만큼 smoothstep 결과와 섞는다. 비대칭 easing은 최종 50% 지점을 옮길 수 있다.
4. 기본 공간은 OKLab이다. sRGB, Linear RGB, Display P3, D50 Lab/LCH, OKLCH, HSL, HSV도 선택할 수 있다. 원통형은 shorter, longer, increasing, decreasing 경로를 사용한다. 채도가 매우 낮으면 상대편 각도를 빌린다.
5. Premultiplied에서는 A = (1−t)A₀ + tA₁, 색 혼합 비율 k = tA₁/A를 사용한다. 각도 자체에 알파를 곱하지 않고 선택한 호를 따라 k만큼 이동한다. 합계가 0이면 나누지 않는다. Straight는 k = t를 쓴다. 최종 알파는 색상 알파 × 독립 불투명도다. Transparency를 끄면 곡선은 불투명해진다.
6. 기본 곡선은 CHROMA 색역 매핑 후 1024–8192개 구간의 룩업 테이블로 읽는다. 경계 인접 칸과 Step 또는 극단적인 중간점은 직접 평가한다. 디더는 8비트로 양자화할 때 적용한다.

Ordered는 교차 패턴, Bayer는 4×4 행렬, Random은 좌표 해시, Blue Noise는 이웃 평균을 뺀 고주파 근사다. Error Diffusion은 행 간 오차를 7/3/5/1로 분배하고 다음 렌더링 블록으로 이어 간다. 순서가 없는 스타일과 맵 샘플러에서는 오차 확산을 사용하지 않는다. 공간 혼합은 각 전용 엔진의 규칙을 따른다.
