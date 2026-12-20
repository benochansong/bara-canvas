import { checkSize } from './units'
import type { Size } from '../../core/types/geometry'
export const filters = [
  'autoFilter',
  'nearest',
  'bilinear',
  'bicubic',
  'lanczos3',
  'areaAverage',
] as const
export type Filter = (typeof filters)[number]
const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x))
export function weight(kernel: Filter, t: number) {
  const x = Math.abs(t)
  if (kernel === 'lanczos3') return x < 3 ? sinc(x) * sinc(x / 3) : 0
  if (kernel === 'bicubic')
    return x <= 1 ? 1 + x * x * (1.5 * x - 2.5) : x < 2 ? 2 + x * (-4 + x * (2.5 - 0.5 * x)) : 0
  return Math.max(0, 1 - x)
}
export function contributions(before: number, after: number, method: Filter) {
  const step = before / after
  const mode = method === 'autoFilter' ? (step > 1 ? 'lanczos3' : 'bicubic') : method
  return Array.from({ length: after }, (_, j) => {
    const p = (j + 0.5) * step - 0.5
    if (mode === 'nearest' || step === 1)
      return { indices: [Math.min(before - 1, Math.floor(p + 0.5))], weights: [1] }
    const area = mode === 'areaAverage'
    const stretch = mode === 'bilinear' ? 1 : Math.max(1, step)
    const radius = area
      ? (step + 1) / 2
      : stretch * (mode === 'lanczos3' ? 3 : mode === 'bicubic' ? 2 : 1)
    const indices: number[] = [],
      weights: number[] = []
    let total = 0
    for (let k = Math.ceil(p - radius); k <= p + radius; k++) {
      const w = area
        ? Math.max(0, Math.min(k + 1, (j + 1) * step) - Math.max(k, j * step))
        : weight(mode, (p - k) / stretch)
      if (!w) continue
      indices.push(Math.max(0, Math.min(k, before - 1)))
      weights.push(w)
      total += w
    }
    return { indices, weights: weights.map((v) => v / total) }
  })
}
const linearTable = Array.from({ length: 256 }, (_, i) => {
  const v = i / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
})
const encode = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
// Two separable passes, bounded horizontal row cache. Accumulate alpha-weighted RGB.
export function filterRows(
  source: Size,
  to: Size,
  method: Filter,
  linear: boolean,
  read: (row: number) => Uint8ClampedArray,
  write: (row: number, data: Uint8ClampedArray) => void,
) {
  checkSize(source)
  checkSize(to)
  const x = contributions(source.width, to.width, method),
    y = contributions(source.height, to.height, method)
  const cache = new Map<number, Float32Array>(),
    buffer = new Float32Array(to.width * 4),
    out = new Uint8ClampedArray(to.width * 4)
  let peak = 0
  function row(index: number) {
    const old = cache.get(index)
    if (old) return old
    let next: Float32Array
    if (cache.size >= 32) {
      const k = cache.keys().next().value!
      next = cache.get(k)!
      cache.delete(k)
    } else next = new Float32Array(buffer.length)
    const data = read(index)
    for (let j = 0; j < x.length; j++) {
      const { indices, weights } = x[j]!
      let r = 0,
        g = 0,
        b = 0,
        a = 0
      for (let k = 0; k < indices.length; k++) {
        const i = indices[k]! * 4,
          alpha = data[i + 3]! * weights[k]!
        a += alpha
        r += alpha * (linear ? linearTable[data[i]!]! : data[i]!)
        g += alpha * (linear ? linearTable[data[i + 1]!]! : data[i + 1]!)
        b += alpha * (linear ? linearTable[data[i + 2]!]! : data[i + 2]!)
      }
      next[4 * j] = r
      next[4 * j + 1] = g
      next[4 * j + 2] = b
      next[4 * j + 3] = a
    }
    cache.set(index, next)
    peak = Math.max(peak, cache.size)
    return next
  }
  for (let j = 0; j < to.height; j++) {
    buffer.fill(0)
    const { indices, weights } = y[j]!
    for (let k = 0; k < indices.length; k++) {
      const data = row(indices[k]!),
        w = weights[k]!
      for (let i = 0; i < data.length; i++) buffer[i] = buffer[i]! + data[i]! * w
    }
    for (let i = 0; i < buffer.length; i += 4) {
      const alpha = buffer[i + 3]!
      out[i + 3] = alpha
      for (let k = 0; k < 3; k++) {
        const v = out[i + 3] ? buffer[i + k]! / alpha : 0
        out[i + k] = linear ? encode(v) : v
      }
    }
    write(j, out)
  }
  return (peak + 1) * buffer.byteLength + out.byteLength
}
