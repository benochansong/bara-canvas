# Blend registry · 013

![27 modes on the same surface and highlight, opacity 72%](BLEND_COMPARISON.png)

이 표의 범위는 Chrome RGB/8, sRGB 부호화 값, [공통 알파](ALPHA_COMPOSITION.md) 및 [수학 규칙](BLEND_MATH.md)이다. 각 행에서 b는 배경, s는 소스다. 결과는 0~1로 제한한다. 두 식은 소스 0.5 전후를 뜻한다. Overlay는 인수를 뒤집는다. Native는 7개 표본 최대 채널 차이로 정한다. 실패하거나 연산이 없으면 소프트웨어로 계산한다. Alpha는 부분 투명 및 경계 표본, If와 PNG는 채널 조건이 적용된 출력, Project는 컴프 복원 후 픽셀 비교다. GPU는 연결 규약만 있다. 모든 모드에서 PSD 편집 호환은 제한적이다.

| Mode                           | ID             | Category | Formula                                 | Native          | Software | GPU             | Alpha    | If       | PNG      | Project  | PSD / limits        |
| ------------------------------ | -------------- | -------- | --------------------------------------- | --------------- | -------- | --------------- | -------- | -------- | -------- | -------- | ------------------- |
| Normal · 표준                  | `normal`       | Basic    | `s`                                     | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Dissolve · 디졸브              | `dissolve`     | Basic    | `s if noise < coverage`                 | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | flatten · seed      |
| Darken · 어둡게 하기           | `darken`       | Darken   | `min(b,s)`                              | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Multiply · 곱하기              | `multiply`     | Darken   | `bs`                                    | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Color Burn · 색상 번           | `colorBurn`    | Darken   | `1−(1−b)/s, b=1 wins, else zero at s=0` | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Linear Burn · 선형 번          | `linearBurn`   | Darken   | `b+s−1`                                 | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Darker Color · 어두운 색상     | `darkerColor`  | Darken   | `lower RGB sum, tie b`                  | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Lighten · 밝게 하기            | `lighten`      | Lighten  | `max(b,s)`                              | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Screen · 스크린                | `screen`       | Lighten  | `b+s−bs`                                | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Color Dodge · 색상 닷지        | `colorDodge`   | Lighten  | `b/(1−s), b=0 wins, else one at s=1`    | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Linear Dodge (Add) · 선형 닷지 | `linearDodge`  | Lighten  | `b+s`                                   | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · RGB tested |
| Lighter Color · 밝은 색상      | `lighterColor` | Lighten  | `higher RGB sum, tie b`                 | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Overlay · 오버레이             | `overlay`      | Contrast | `Hard(s,b)`                             | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Soft Light · 소프트 라이트     | `softLight`    | Contrast | `b−(1−2s)b(1−b) or b+(2s−1)(D−b)`       | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Hard Light · 하드 라이트       | `hardLight`    | Contrast | `2bs or 1−2(1−b)(1−s)`                  | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Vivid Light · 선명한 라이트    | `vividLight`   | Contrast | `Burn(b,2s) or Dodge(b,2s−1)`           | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Linear Light · 선형 라이트     | `linearLight`  | Contrast | `b+2s−1`                                | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Pin Light · 핀 라이트          | `pinLight`     | Contrast | `min(b,2s) or max(b,2s−1)`              | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Hard Mix · 하드 믹스           | `hardMix`      | Contrast | `Vivid ≥ .5`                            | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Difference · 차이              | `difference`   | Compare  | `abs(b−s)`                              | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Exclusion · 제외               | `exclusion`    | Compare  | `b+s−2bs`                               | FAIL · Δ3       | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Subtract · 빼기                | `subtract`     | Compare  | `b−s`                                   | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Divide · 나누기                | `divide`       | Compare  | `b/s, one at s=0`                       | BLOCKED · no op | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Hue · 색조                     | `hue`          | Color    | `L(S(s,sat(b)),lum(b))`                 | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Saturation · 채도              | `saturation`   | Color    | `L(S(b,sat(s)),lum(b))`                 | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Color · 색상                   | `color`        | Color    | `L(s,lum(b))`                           | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |
| Luminosity · 광도              | `luminosity`   | Color    | `L(b,lum(s))`                           | COMPLETE · Δ1   | COMPLETE | FOUNDATION ONLY | COMPLETE | COMPLETE | COMPLETE | COMPLETE | mapped · PARTIAL    |

Partial merges accept contiguous visible siblings. A non-normal root can depend on a lower backdrop, so these merges require the bottom of the sibling stack or all Normal roots. Hidden descendants also block partial merges. Merge Visible retains hidden subtrees and their ancestor paths. Flatten drops hidden content. Merged Copy preserves every original and adds the visible composite on top. With translucent originals this added layer can change the combined appearance. Merges use the document clip and keep alpha. Undo retains the original off-canvas data.
