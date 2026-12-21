import { backdrops } from './cache'
import { linear, clamp } from '../healing/model'
import { falloff } from '../range/membership'
import { transfer } from '../retouch/color'
import type { Pixels } from '../magnetic/edges'
import { byte, decode, directional, gaussian, light, type Field } from './convolution'
import { extent, radii, type Settings } from './model'
import type { Snapshot } from '../clone/sampler'
import { bounds, intersection, expand } from '../render/regions'

export function unsharp(original: number, blurred: number, amount: number) {
  return original + (original - blurred) * amount
}
function local(p: Field, i: number) {
  const { data, width: w, height: h } = p,
    x = (i / 4) % w,
    y = Math.floor(i / 4 / w)
  let lo = 1,
    hi = 0,
    sum = 0,
    sq = 0,
    n = 0
  for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++)
    for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
      const j = (v * w + u) * 4
      if (!data[j + 3]) continue
      const l = light(data, j)
      sum += l
      sq += l * l
      n++
      lo = Math.min(lo, l)
      hi = Math.max(hi, l)
    }
  const stride = w * 4
  const dx = light(data, x < w - 1 ? i + 4 : i) - light(data, x ? i - 4 : i)
  const dy = light(data, y < h - 1 ? i + stride : i) - light(data, y ? i - stride : i)
  return {
    lo,
    hi,
    sd: Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)),
    gradient: Math.sqrt(dx * dx + dy * dy),
  }
}
export function sharpen(p: Field, s: Settings, mask = false) {
  const planes = radii(s).map((r) => gaussian(p, r, Math.max(0.2, r * 0.5)))
  const texture = s.texture ? gaussian(p, s.detailRadius).data : undefined
  const data = p.data.slice(),
    weights = [s.fine / 100, s.medium / 100, s.large / 100]
  const base = p.data
  const detail = (i: number, l: number, lum: boolean) => {
    let d = 0
    for (let j = 0; j < planes.length; j++) {
      const plane = planes[j]!.data
      const v = lum ? light(plane, i) : plane[i]!
      d += (l - v) * (planes.length === 1 ? 1 : weights[j]!)
    }
    return d
  }
  for (let i = 0; i < data.length; i += 4) {
    if (!base[i + 3]) continue
    const y = light(base, i),
      d = detail(i, y, true),
      stats = local(p, i)
    const difference = mask ? Math.abs(d) * 255 : Math.abs(transfer(y) - transfer(clamp(y - d)))
    const normalized = (stats.sd * 255) / Math.max(0.2, Math.sqrt(y) * 2)
    const structure = 1 - falloff(stats.gradient * 255, s.noiseLimit, s.noiseLimit * 3 + 1)
    let k = s.amount / 100
    if (s.threshold) k *= 1 - falloff(difference, s.threshold * 0.5, s.threshold * 1.5)
    if (s.noise) {
      const flat = falloff(normalized, s.noiseLimit * 0.4, s.noiseLimit * 1.8 + 0.01)
      const random = falloff(stats.gradient, stats.sd * 0.25, stats.sd * 1.4 + 1e-6)
      k *= 1 - (s.reduction / 100) * (1 - structure) * Math.max(s.flat ? flat : 0, random * 0.65)
    }
    if (s.details) k /= 1 + Math.abs(d) * k * 1.25
    if (s.sharpen === 'fbPass') k *= 4 * y * (1 - y)
    if (texture)
      k *=
        1 + (s.textureStrength / 100) * (1 - falloff(Math.abs(y - light(texture, i)) * 255, 2, 16))
    if (s.saturated && !mask) {
      const hi = Math.max(base[i]!, base[i + 1]!, base[i + 2]!),
        lo = Math.min(base[i]!, base[i + 1]!, base[i + 2]!)
      k *= 1 - 0.65 * (hi - lo)
    }
    if (s.halo && d && k) {
      const excursion = k * d
      const allowed = d > 0 ? (s.high ? stats.hi - y : Infinity) : s.low ? y - stats.lo : Infinity
      k *= 1 - (s.limit / 100) * (1 - clamp(allowed / Math.abs(excursion)))
    }
    const peak = Math.max(base[i]!, base[i + 1]!, base[i + 2]!)
    const gain = y > 1e-8 ? Math.min(1 / Math.max(1e-8, peak), Math.max(0, 1 + (d * k) / y)) : 1
    for (let c = 0; c < 3; c++) {
      const j = i + c,
        v = base[j]!
      data[j] = s.luminosity && !mask ? v * gain : clamp(v + detail(j, v, false) * k)
    }
  }
  return data
}
export function filtered(p: Pixels, s: Settings, mask = false) {
  const input = decode(p, mask)
  if (s.tool === 'fbSharpen') return sharpen(input, s, mask)
  if (!s.radius && s.blur !== 'fbDirectional') return input.data
  const guide = s.blur === 'fbEdge' || s.blur === 'fbSurface' ? s : undefined
  const soft = s.blur === 'fbSoft'
  const result =
    s.blur === 'fbDirectional'
      ? directional(input, s.distance, s.angle).data
      : gaussian(input, s.radius, soft ? Math.max(0.2, s.radius * 0.18) : s.sigma, guide).data
  if (s.texture || soft) {
    const low = s.texture ? gaussian(input, s.detailRadius).data : undefined
    for (let i = 0; i < result.length; i += 4) {
      if (!input.data[i + 3]) continue
      const d = Math.abs(light(input.data, i) - light(result, i))
      const k = s.texture
        ? (s.textureStrength / 100) * (0.15 + 0.85 * (1 - falloff(d, 0, 0.045)))
        : 0
      for (let c = 0; c < 3; c++) {
        const j = i + c
        const source = input.data[j]!
        result[j] = clamp(
          (soft ? source * 0.35 + result[j]! * 0.65 : result[j]!) +
            (low ? (source - low[j]!) * k : 0),
        )
      }
    }
  }
  return result
}
export type SampleTile = { x: number; y: number; width: number; height: number; data: Float32Array }
export type Source = Pick<Snapshot, 'size' | 'copy'>
// Cache only the interior of each patch. The input includes a kernel halo.
// Lazy evaluation also lets adjustment layers ask for tiles of earlier layers.
export class FilterField {
  private cache = new Map<number, SampleTile>()
  private last?: SampleTile
  peak = 0
  bytes = 0
  constructor(
    readonly source: Source,
    private s: Settings,
    private mask = false,
    private limit = 96,
    private backdrop?: string,
  ) {}
  clear() {
    this.cache.clear()
    this.last = undefined
    this.bytes = 0
  }
  angle(angle: number) {
    if (this.s.angle !== angle) {
      this.s = { ...this.s, angle }
      this.clear()
    }
  }
  tile(x: number, y: number) {
    const prev = this.last
    if (prev && x >= prev.x && x < prev.x + prev.width && y >= prev.y && y < prev.y + prev.height)
      return prev
    const pad = extent(this.s),
      side = pad > 32 ? 256 : 128
    const left = Math.floor(x / side) * side,
      top = Math.floor(y / side) * side,
      key = top * 65536 + left
    let t = this.cache.get(key)
    if (t) this.cache.delete(key)
    else {
      const end = bounds(this.source.size)
      const b = intersection(end, { x: left, y: top, width: side, height: side })
      const box = intersection(end, expand(b, pad))
      const src = this.source.copy(box)
      const compute = () => {
        const result = filtered(src, this.s, this.mask)
        const data = new Float32Array(b.width * b.height * 4)
        for (let row = 0; row < b.height; row++) {
          const j = ((row + b.y - box.y) * box.width + b.x - box.x) * 4
          data.set(result.subarray(j, j + b.width * 4), row * b.width * 4)
        }
        return data
      }
      const data = this.backdrop
        ? backdrops.get(this.backdrop, box, b, this.s, src.data, compute)
        : compute()
      if (this.cache.size >= this.limit) {
        const [first, old] = this.cache.entries().next().value!
        this.cache.delete(first)
        this.bytes -= old.data.byteLength
      }
      t = { ...b, data }
      this.bytes += data.byteLength
      this.peak = Math.max(this.peak, this.bytes)
    }
    this.cache.set(key, t)
    this.last = t
    return t
  }
}
export const offset = (t: SampleTile, x: number, y: number) =>
  4 * ((Math.floor(y) - t.y) * t.width + Math.floor(x) - t.x)
export function mix(
  out: Uint8ClampedArray,
  src: Uint8ClampedArray,
  i: number,
  d: Float32Array,
  j: number,
  k: number,
  preserve: boolean,
  mask = false,
) {
  if (!k) return false
  if (mask) {
    const base = src[i]!
    out[i] = base + (byte(d[j]!, true) - base) * k
    return base !== out[i]
  }
  const a = src[i + 3]! / 255,
    b = d[j + 3]!
  if ((preserve && !a) || (!b && preserve)) return false
  const alpha = preserve ? a : a + (b - a) * k
  const weight = preserve ? k : alpha > 1e-9 ? (b * k) / alpha : 0
  let changed = false
  for (let c = 0; c < 3; c++) {
    const v = src[i + c]!
    const original = linear[v]!
    out[i + c] = alpha > 1e-9 ? transfer(original + (d[j + c]! - original) * weight) : v
    if (out[i + c] !== v) changed = true
  }
  out[i + 3] = alpha * 255
  return changed || a !== out[i + 3]! / 255
}
