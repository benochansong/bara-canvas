import { clamp } from '../adjust/curves'
import { luma } from '../adjust/color'
import { noise } from '../blend/math'
import type { Params, Parameters } from './model'
export type Bytes = Uint8ClampedArray
export type Frame = {
  data: Bytes
  width: number
  height: number
  x: number
  y: number
  fullWidth: number
  fullHeight: number
  scale: number
}
export const frame = (data: Bytes, width: number, scale = 1): Frame => ({
  data,
  width,
  height: data.length / 4 / width,
  x: 0,
  y: 0,
  fullWidth: width,
  fullHeight: data.length / 4 / width,
  scale,
})
export const index = (p: Frame, x: number, y: number) =>
  4 * (clamp(y, 0, p.height - 1) * p.width + clamp(x, 0, p.width - 1))
export const light = (d: Bytes, i: number) => luma(d[i]!, d[i + 1]!, d[i + 2]!)
export const radians = (angle: number) => (angle * Math.PI) / 180
export const random = (p: Frame, i: number, seed: number) =>
  noise(
    Math.floor((((i / 4) % p.width) + p.x) / p.scale),
    Math.floor((Math.floor(i / 4 / p.width) + p.y) / p.scale),
    seed,
  )
export function kernel(r: number) {
  if (!r) return [1]
  const n = Math.ceil(r),
    v = Array.from({ length: 2 * n + 1 }, (_, k) => Math.exp(-0.5 * (((k - n) * 3) / r) ** 2)),
    sum = v.reduce((a, b) => a + b)
  return v.map((x) => x / sum)
}
// Match sigma² with three odd windows. Each box has variance k(k+1)/3.
export function boxes(r: number) {
  const variance = (r * r) / 9,
    k = Math.floor((Math.sqrt(1 + 4 * variance) - 1) / 2)
  const upper = Math.round((3 * (variance - k * (k + 1))) / (2 * k + 2))
  return [k, k + Number(upper >= 2), k + Number(upper >= 1)].map((v, i) =>
    i === 0 && upper === 3 ? v + 1 : v,
  )
}
export const support = (r: number) => (r <= 12 ? Math.ceil(r) : boxes(r).reduce((a, b) => a + b, 0))
function axis(
  src: Float32Array,
  dst: Float32Array,
  n: number,
  step: number,
  r: number,
  weights?: number[],
) {
  if (!r) {
    dst.set(src)
    return
  }
  for (let line = 0; line < src.length / n; line++) {
    const start = step === 1 ? line * n : line,
      end = start + (n - 1) * step
    if (weights) {
      for (let j = start; j <= end; j += step) {
        let sum = 0
        for (let k = -r; k <= r; k++) sum += src[clamp(j + k * step, start, end)]! * weights[k + r]!
        dst[j] = sum
      }
    } else {
      let sum = r * src[start]!
      for (let k = 0; k <= r; k++) sum += src[Math.min(end, start + k * step)]!
      for (let j = start; j <= end; j += step) {
        dst[j] = sum / (2 * r + 1)
        sum += src[Math.min(j + (r + 1) * step, end)]! - src[Math.max(j - r * step, start)]!
      }
    }
  }
}
export function blur(p: Frame, r: number, spread = false, ry?: number) {
  const { width: w, height: h, data: d } = p
  if (!(r || ry)) return d.slice()
  const out = d.slice(),
    alpha = new Float32Array(w * h),
    tmp = new Float32Array(w * h),
    plane = new Float32Array(w * h)
  const exact = ry === undefined && r <= 12 ? kernel(r) : undefined
  const passes = ry !== undefined ? [Math.round(r)] : exact ? [Math.ceil(r)] : boxes(r)
  for (let k = 3; k >= 0; k--) {
    const a = k === 3 ? alpha : plane
    for (let i = 0; i < a.length; i++) a[i] = d[4 * i + 3]! * (k === 3 ? 1 : d[4 * i + k]!)
    for (const side of passes) {
      axis(a, tmp, w, 1, side, exact)
      axis(tmp, a, h, w, ry === undefined ? side : Math.round(ry), exact)
    }
    for (let i = 0; i < a.length; i++) {
      const j = 4 * i + k
      if (k === 3) {
        if (spread) out[j] = a[i]!
      } else if (out[i * 4 + 3]) out[j] = alpha[i]! > 1e-5 ? a[i]! / alpha[i]! : 0
    }
  }
  return out
}
export function aperture(
  n: number,
  shape: Params<'lensBlur'>['shape'],
  angle: number,
  blades: number,
) {
  const count = {
    circle: 0,
    triangle: 3,
    square: 4,
    pentagon: 5,
    hexagon: 6,
    octagon: 8,
    polygon: blades,
  }[shape]
  const step = (2 * Math.PI) / Math.max(1, count)
  return Array.from({ length: n }, (_, i) => {
    const a = i * 2.399963229728653,
      limit = count ? Math.cos(step / 2) / Math.cos((a % step) - step / 2) : 1
    const r = Math.sqrt(i / n) * limit
    return [Math.cos(a + radians(angle)) * r, Math.sin(a + radians(angle)) * r] as const
  })
}
type Spatial = Extract<
  Parameters,
  { type: 'lensBlur' | 'motionBlur' | 'radialBlur' | 'surfaceBlur' }
>
export function sampleBlur(p: Frame, v: Spatial, depth?: Uint8Array) {
  const d = p.data,
    out = d.slice(),
    s = p.scale,
    radial = v.type === 'radialBlur',
    motion = v.type === 'motionBlur',
    lens = v.type === 'lensBlur',
    surface = v.type === 'surfaceBlur'
  const radius = surface || lens ? v.radius * s : 0
  if (surface && !v.edges) return blur(p, radius)
  if (motion ? !v.distance : radial ? !v.amount : !radius) return out
  const n = v.quality,
    angle = motion ? radians(v.angle) : 0,
    dx = motion ? Math.cos(angle) * v.distance * s : 0,
    dy = motion ? Math.sin(angle) * v.distance * s : 0
  const cx = radial ? ((p.fullWidth - 1) * v.centerX) / 100 - p.x : 0,
    cy = radial ? ((p.fullHeight - 1) * v.centerY) / 100 - p.y : 0
  const taps = lens ? aperture(n, v.shape, v.angle, v.blades) : []
  const q = surface ? Math.min(Math.ceil(radius), n) : 0
  const vectors = Array.from({ length: n }, (_, j) => {
    const t =
      (j / (n - 1) - (motion && v.centered ? 0.5 : 0)) *
      (radial ? (v.amount / 100) * (v.reverse ? -1 : 1) : 1)
    return { t, cos: Math.cos(t * Math.PI), sin: Math.sin(t * Math.PI) }
  })
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    total = 0
  function take(j: number, k: number) {
    const w = k * d[j + 3]!
    r += d[j]! * w
    g += d[j + 1]! * w
    b += d[j + 2]! * w
    a += w
    total += k
  }
  function linear(x: number, y: number) {
    const u = Math.floor(x),
      v = Math.floor(y),
      fx = x - u,
      fy = y - v
    take(index(p, u, v), (1 - fx) * (1 - fy))
    take(index(p, u + 1, v), fx * (1 - fy))
    take(index(p, u, v + 1), (1 - fx) * fy)
    take(index(p, u + 1, v + 1), fx * fy)
  }
  const spread = (radial || motion) && v.spread
  for (let y = 0, i = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++, i += 4) {
      if (!spread && !d[i + 3]) continue
      r = g = b = a = total = 0
      if (surface) {
        for (let u = -q; u <= q; u++)
          for (let z = -q; z <= q; z++) {
            const j = index(p, x + Math.round((u * radius) / q), y + Math.round((z * radius) / q))
            const dist =
              ((d[i]! - d[j]!) ** 2 + (d[i + 1]! - d[j + 1]!) ** 2 + (d[i + 2]! - d[j + 2]!) ** 2) /
              3
            take(
              j,
              Math.exp(
                (-2 * (u * u + z * z)) / (q * q) - dist / (2 * Math.max(1, v.threshold) ** 2),
              ),
            )
          }
      } else if (lens) {
        const z = v.depth === 'alpha' ? d[i + 3]! : (depth?.[i / 4] ?? 255)
        const distance = v.depth === 'uniform' ? 1 : Math.abs(z - v.focus) / 255
        if (distance < 0.001) continue
        for (const [u, t] of taps) {
          const j = index(
            p,
            Math.round(x + u * radius * distance),
            Math.round(y + t * radius * distance),
          )
          const sample = v.depth === 'alpha' ? d[j + 3]! : (depth?.[j / 4] ?? 255)
          // Attenuate crossing a depth discontinuity, particularly foreground leakage.
          const weight =
            v.depth === 'uniform' ? 1 : 1 / (1 + ((z - sample) / (sample < z ? 15 : 36)) ** 2)
          take(j, weight * (light(d, j) > v.threshold ? 1 + v.brightness / 20 : 1))
        }
      } else {
        for (const { t, cos, sin } of vectors) {
          if (motion) linear(x + t * dx, y + t * dy)
          else if (v.mode === 'spin')
            linear(cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos)
          else linear(x + (cx - x) * t, y + (cy - y) * t)
        }
      }
      if (spread) out[i + 3] = a / total
      if (!a) continue
      const grain = lens ? (random(p, i, v.seed) - 0.5) * v.grain * 2 : 0
      out[i] = r / a + grain
      out[i + 1] = g / a + grain
      out[i + 2] = b / a + grain
    }
  return out
}
