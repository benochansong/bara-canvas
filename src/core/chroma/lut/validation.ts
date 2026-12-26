import { type V, coords, unit } from '../math'
import { distance } from '../mix'
import { type Fn, type Table, pixels } from './model'
import type { Raster } from './bake'
export function sampleImage(image: Raster, stage: 'Grade' | 'LUT' | 'Input', limit = 4096) {
  const colors: V[] = [],
    a = image.data
  for (let i = 0; i < a.length; i += 4 * Math.max(1, Math.ceil(a.length / (4 * limit))))
    if (a[i + 3]) colors.push([a[i]! / 255, a[i + 1]! / 255, a[i + 2]! / 255])
  return {
    colors,
    stage,
    space: 'srgb',
    transfer: 'sRGB',
    range: 'full',
    precision: 'RGBA8',
    alpha: 'straight',
  } as const
}
export function errors(values: V[], a: Fn, b: Fn) {
  let sum = 0,
    max = 0,
    sq = 0,
    de76 = 0,
    de00 = 0,
    clipped = 0,
    light = 0,
    chroma = 0,
    gray = 0,
    dark = 0,
    bright = 0,
    ng = 0,
    nd = 0,
    nb = 0
  const errors: number[] = []
  for (const v of values) {
    const x = a(v),
      y = b(v)
    if (y.some((n) => n < 0 || n > 1)) clipped++
    for (let j = 0; j < 3; j++) {
      const d = Math.abs(x[j]! - y[j]!)
      sum += d
      max = Math.max(max, d)
      sq += d * d
      errors.push(d)
    }
    const p = { v: x.map(unit) as V, a: 1 },
      q = { v: y.map(unit) as V, a: 1 },
      [l, c] = coords(p, 'oklch'),
      [L, C] = coords(q, 'oklch'),
      change = distance(p, q, '00')
    light += L - l
    chroma += C - c
    de76 += distance(p, q, '76')
    de00 += change
    if (c < 0.02) {
      gray += change
      ng++
    }
    if (l < 0.35) {
      dark += change
      nd++
    }
    if (l > 0.75) {
      bright += change
      nb++
    }
  }
  errors.sort((a, b) => a - b)
  const n = values.length || 1
  return {
    samples: values.length,
    MAE: sum / (3 * n),
    max,
    RMSE: Math.sqrt(sq / (3 * n)),
    P95: errors[Math.max(0, Math.ceil(0.95 * errors.length) - 1)] ?? 0,
    DE76: de76 / n,
    DE2000: de00 / n,
    clip: clipped / n,
    light: light / n,
    chroma: chroma / n,
    gray: gray / (ng || 1),
    dark: dark / (nd || 1),
    bright: bright / (nb || 1),
  }
}
export function inspect(t: Table) {
  const a = pixels(t),
    n = t.size,
    steps = t.type === '1D' ? [1] : [1, n, n * n]
  let peak = 0,
    out = 0,
    flat = 0,
    jumps = 0,
    gray = 0
  for (let i = 0; i < a.length; i += 3) {
    if (a[i]! < 0 || a[i]! > 1 || a[i + 1]! < 0 || a[i + 1]! > 1 || a[i + 2]! < 0 || a[i + 2]! > 1)
      out++
    if (t.type === '1D' || (i / 3) % (1 + n + n * n) === 0)
      gray = Math.max(gray, Math.abs(a[i]! - a[i + 1]!), Math.abs(a[i]! - a[i + 2]!))
    for (const s of steps)
      if (Math.floor(i / (3 * s)) % n > 0) {
        const k = i - 3 * s,
          d = Math.max(
            Math.abs(a[i]! - a[k]!),
            Math.abs(a[i + 1]! - a[k + 1]!),
            Math.abs(a[i + 2]! - a[k + 2]!),
          )
        if (d === 0) flat++
        if (d > 4 / (n - 1)) jumps++
        peak = Math.max(peak, d)
      }
  }
  return { peak, out, flat, jumps, gray }
}
