# Effect performance · 015

Chrome, one Playwright worker, procedural 150² ring on a transparent page. The measured unit is a **256×192 visible region**. Values are first draw / repeat / parameter edit in ms for each requested page size. Prior effect data may still be resident between rows. The two-layer case combines strokes and glows. This is not a full-page 8K export benchmark.

| Page      | Stroke            | Shadow            | Glow              | Bevel             | 5 effects         | 10 effects        | 2 layers           |
| --------- | ----------------- | ----------------- | ----------------- | ----------------- | ----------------- | ----------------- | ------------------ |
| 1920×1080 | 17.2 / 3.8 / 11.1 | 21.8 / 3.2 / 16.4 | 25.8 / 5.3 / 28.3 | 25 / 4.9 / 26.3   | 55.9 / 3.3 / 26.7 | 37.5 / 3.5 / 37.8 | 36.4 / 11.6 / 24.9 |
| 3840×2160 | 10.9 / 4.9 / 11.1 | 20.9 / 3.1 / 15.1 | 10.7 / 3.1 / 10.6 | 38.7 / 5.4 / 27.8 | 28.8 / 3.3 / 23.1 | 40.1 / 3.2 / 26.2 | 34.5 / 10.7 / 24.6 |
| 4096×4096 | 16.8 / 5 / 16.6   | 33.8 / 5.3 / 25.5 | 17.2 / 5.2 / 11.8 | 15.1 / 2.8 / 15.3 | 20.6 / 3.3 / 21.7 | 28.5 / 3.1 / 25.9 | 29.4 / 10.9 / 24.8 |
| 8192×8192 | 16.8 / 4.9 / 16.6 | 36.7 / 5.2 / 21.7 | 11.7 / 3.3 / 10.7 | 15.2 / 3 / 15.5   | 27.1 / 5.2 / 35   | 42.2 / 5.3 / 40   | 48.6 / 10.9 / 24.9 |

A separate 664×192 PNG export took 62.1 ms. Tile seam maximum 0. Peak style cache 24612864 bytes. Tracked mask bytes before release 10094144, after release 0. Browser heap and GPU memory were not measured. See e2e/shading.spec.ts.

A 40 MiB cache matches alpha planes exactly and reuses signed distances, blurs and height maps. A separate 24 MiB style cache checks expanded source identity, matrix, parameters, light and source pixels. Masks requiring more than 384 device pixels of border are sampled at a power-of-two reduction. The source tile and full-resolution output stay at their requested dimensions. Very broad effects can lose fine detail. Bounds use conservative expansion. Styled groups invalidate the full document.

Interactive sample jobs have priority over grid jobs. Each sends a copy of the typed array, cancels queued requests and checks revision before painting. Worker sample run completed 22 jobs with 119 cancellations, 7 discarded results, 0 fallbacks and last task 15.2 ms. Main-document and export passes run synchronously. No dedicated GPU path.
