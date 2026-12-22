import { clamp } from '../adjust/curves'
import { blur, index, light, sampleBlur, type Frame } from './blur'
import type { Parameters } from './model'
type Detail = Extract<
  Parameters,
  { type: 'sharpen' | 'sharpenMore' | 'highPass' | 'unsharpMask' | 'smartSharpen' }
>
export function detail(p: Frame, v: Detail) {
  const d = p.data,
    out = d.slice(),
    more = v.type === 'sharpenMore',
    smart = v.type === 'smartSharpen'
  const r = 'radius' in v ? v.radius * p.scale : 0
  if (('radius' in v && !r) || ('amount' in v && !v.amount)) return out
  const low =
    smart && v.remove === 'motionBlur'
      ? sampleBlur(p, {
          type: 'motionBlur',
          distance: v.radius * 2,
          angle: v.angle,
          centered: true,
          spread: false,
          quality: 15,
        })
      : smart && v.remove === 'lensBlur'
        ? sampleBlur(p, {
            type: 'lensBlur',
            radius: v.radius,
            quality: 20,
            brightness: 0,
            threshold: 255,
            depth: 'uniform',
            grain: 0,
            seed: 0,
            focus: 0,
            angle: 0,
            blades: 6,
            shape: 'circle',
          })
        : r
          ? blur(p, r)
          : undefined
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const y = light(d, i),
      residual = low ? y - light(low, i) : 0
    if (v.type === 'unsharpMask' && Math.abs(residual) <= v.threshold && v.threshold > 0) continue
    let gain = ('amount' in v ? v.amount : 'strength' in v ? v.strength : 100) / 100
    if ('highlights' in v)
      gain *= 1 - (v.highlights / 100) * (y / 255) ** 3 - (v.shadows / 100) * (1 - y / 255) ** 3
    if (smart) gain *= Math.abs(residual) / (Math.abs(residual) + v.reduce * 0.14 + 0.001)
    const x = (i / 4) % p.width,
      row = Math.floor(i / 4 / p.width)
    for (let k = 0; k < 3; k++) {
      const src = d[i + k]!
      if (low) {
        const delta = v.type === 'unsharpMask' && v.luminosity ? residual : src - low[i + k]!
        out[i + k] =
          v.type === 'highPass' ? 128 + delta : src + gain * (smart ? clamp(delta, -38, 38) : delta)
      } else {
        let edge = 0,
          min = src,
          max = src
        for (let u = -1; u <= 1; u++)
          for (let z = -1; z <= 1; z++) {
            if (!(u || z) || (!more && u && z)) continue
            const j = index(p, x + u, row + z)
            if (!d[j + 3]) continue
            const value = d[j + k]!
            min = Math.min(min, value)
            max = Math.max(max, value)
            edge += ((src - value) * d[j + 3]!) / 255
          }
        if (more && Math.abs(edge) <= v.threshold) continue
        const headroom = more ? 62 : 36
        out[i + k] = clamp(src + gain * edge, min - headroom, max + headroom)
      }
    }
  }
  return out
}
export function denoise(p: Frame, v: Extract<Parameters, { type: 'noiseReduction' }>) {
  const d = p.data,
    out = d.slice(),
    w = p.width
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const x = (i / 4) % w,
      y = Math.floor(i / 4 / w),
      l = light(d, i)
    let sum = 0,
      r = 0,
      g = 0,
      b = 0,
      L = 0
    for (let u = -2; u <= 2; u++)
      for (let t = -2; t <= 2; t++) {
        const j = index(p, x + u, y + t),
          m = light(d, j),
          distance = (l - m) / (60 - v.preserve * 0.55)
        const a = d[j + 3]! / (1 + distance * distance) / (1 + u * u + t * t)
        sum += a
        r += a * d[j]!
        g += a * d[j + 1]!
        b += a * d[j + 2]!
        L += m * a
      }
    const mean = L / sum,
      delta = mean - l
    const amount = (v.strength - v.sharpen * Math.min(1, Math.abs(delta) / 12)) / 100
    const bx = (p.x + x) % 8,
      by = (p.y + y) % 8
    const neighbor = v.jpeg
      ? bx === 0 || bx === 7
        ? index(p, x + (bx ? 1 : -1), y)
        : by === 0 || by === 7
          ? index(p, x, y + (by ? 1 : -1))
          : i
      : i
    for (let k = 0; k < 3; k++) {
      const c = d[i + k]!,
        chroma = (k === 0 ? r : k === 1 ? g : b) / sum - mean - (c - l)
      const gap = d[neighbor + k]! - c
      out[i + k] =
        c +
        amount * delta +
        (v.colorNoise / 100) * chroma +
        (d[neighbor + 3] && Math.abs(gap) < 32 ? gap * 0.25 : 0)
    }
  }
  return out
}
// Maintain an 8-bit histogram per component while the window slides horizontally.
export function median(p: Frame, v: Extract<Parameters, { type: 'median' | 'dustScratches' }>) {
  const d = p.data,
    out = d.slice(),
    radius = Math.round(v.radius * p.scale),
    luma = v.type === 'median' && v.mode === 'luminance'
  if (!radius) return out
  const bins = new Int32Array(256)
  for (let k = 0; k < (luma ? 1 : 3); k++)
    for (let y = 0; y < p.height; y++) {
      bins.fill(0)
      let n = 0
      const column = (x: number, sign: number) => {
        if (x < 0 || x >= p.width) return
        for (let t = Math.max(0, y - radius); t <= Math.min(y + radius, p.height - 1); t++) {
          const j = (t * p.width + x) * 4
          if (!d[j + 3]) continue
          bins[luma ? Math.round(light(d, j)) : d[j + k]!]! += sign
          n += sign
        }
      }
      for (let x = 0; x < radius; x++) column(x, 1)
      for (let x = 0; x < p.width; x++) {
        column(x + radius, 1)
        column(x - radius - 1, -1)
        const i = (y * p.width + x) * 4
        if (!d[i + 3]) continue
        let count = 0,
          m = 0
        while (m < 255 && (count += bins[m]!) <= n / 2) m++
        if (luma) {
          const delta = m - Math.round(light(d, i))
          for (let c = 0; c < 3; c++) out[i + c] = d[i + c]! + delta
        } else if (v.type === 'median' || Math.abs(d[i + k]! - m) > v.threshold) out[i + k] = m
      }
    }
  return out
}
