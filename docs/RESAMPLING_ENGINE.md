# Raster resampling

src/engines/image/filters.ts builds horizontal and vertical normalized contributions in pixel-center coordinates. End samples clamp to the closest valid pixel. The floating row cache holds at most 32 filtered rows. The worker draws the transferred source once onto a CPU-readable OffscreenCanvas, closes the worker copy and reads and writes 32-row bands. The source surface costs one additional RGBA plane. It receives a separate ImageBitmap and transfers the finished bitmap back. Cancellation terminates the worker and staged resources are released. Late results cannot replace another session. Progress is measured in completed destination rows.

| Method       | Kernel and intended use                                                    |
| ------------ | -------------------------------------------------------------------------- |
| Automatic    | Lanczos 3 on shrinking axes and bicubic on growing axes                    |
| Nearest      | Closest source center, crisp sprite colors                                 |
| Bilinear     | Separable triangle over two samples per axis, fast with potential aliasing |
| Bicubic      | Keys cubic convolution with a = −0.5, radius 2                             |
| Lanczos 3    | sinc(x) sinc(x/3) inside radius 3, sharper with possible ringing           |
| Area Average | Exact overlap of the destination footprint and source pixel cells          |

Cubic and Lanczos expand support for reductions. Color accumulation uses premultiplied alpha. Unpremultiply after the second pass and clamp to 8-bit RGBA. Zero-alpha hidden colors contribute no weight. Linear light optionally applies the sRGB transfer curve. There is no general ICC workflow. The interactive transform sampler is separate. A crop retains its original sources and offers renderer interpolation rather than rewriting source samples. See [measured timings](PHASE_008_REPORT.md).
