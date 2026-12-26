import { accumulator, type Result, type Tile } from './engine'
import type { Options, ScopeSource } from './model'
import { ScopeGPU } from './gpu'
import { index, type Frame } from './sampling'
import { maskBuilder, type MaskSpec } from './mask'
import type { Mask } from '../../../engines/selection/mask'
export type Summary = { result: Result; preview: Frame & { coverage: Uint8Array } }
export type Job = {
  source: ScopeSource
  options: Options
  width: number
  height: number
  mask?: MaskSpec
}
export type Reply = { next: number } | { error: true } | { done: Summary | Mask }
export function begin({ source, options: o, width: w, height: h, mask }: Job) {
  const engine = mask ? undefined : accumulator(source, o, w, h),
    builder = mask ? maskBuilder(source, o, mask) : undefined
  const k = Math.max(1, w / 768, h / 540),
    width = Math.ceil(w / k),
    height = Math.ceil(h / k)
  const preview = {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
    coverage: new Uint8Array(width * height),
  }
  const gpu = new ScopeGPU()
  let row = 0
  return {
    async push(t: Tile): Promise<Reply> {
      const end = t.y + t.data.length / (4 * w)
      if (builder) builder.push(t)
      if (engine) {
        const can =
          o.gpu &&
          source.region.shape === 'Full' &&
          !t.coverage &&
          (o.alpha === 'All' || opaque(t.data))
        const out = can ? await gpu.run(t.data, w, o.resolution) : undefined
        engine.push(t, !!out)
        if (out) engine.mergeGPU(out, t.data.length / 4)
        const pixels = new Uint32Array(t.data.buffer, t.data.byteOffset, t.data.length / 4),
          dest = new Uint32Array(preview.data.buffer)
        while (row < height && index(row, height, h) < end) {
          const y = index(row, height, h) - t.y
          for (let x = 0; x < width; x++) {
            const i = y * w + index(x, width, w),
              j = row * width + x
            dest[j] = pixels[i]!
            preview.coverage[j] = t.coverage?.[i] ?? 255
          }
          row++
        }
      }
      if (end < h) return { next: end }
      gpu.dispose()
      return { done: builder ? builder.finish() : { result: engine!.finish(), preview } }
    },
  }
}
function opaque(data: Uint8ClampedArray) {
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false
  return true
}
