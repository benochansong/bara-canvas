import { unit, type V } from '../math'
import { channels, type Channel, type Options, type Roi, type ScopeSource } from './model'
import { factor, gamutMatrix, mapVector, signal, type Signal } from './signal'
export const wave = ['Signal', 'R', 'G', 'B', 'Y′', 'Cb', 'Cr', 'Alpha', 'Magnitude'] as const
type Plane = (typeof wave)[number] | 'vector' | 'cie'
export const bin = (v: number, n: number) => Math.round(unit(v) * (n - 1))
const percentiles = [1, 5, 10, 25, 50, 75, 90, 95, 99]
export class Distribution {
  counts: Uint32Array
  weights: Float64Array
  total = 0
  sum = 0
  sq = 0
  min = Infinity
  max = -Infinity
  low = 0
  high = 0
  constructor(public n: number) {
    this.counts = new Uint32Array(n)
    this.weights = new Float64Array(n)
  }
  add(x: number, w: number, clip: number) {
    const i = bin(x, this.n)
    this.counts[i]!++
    this.weights[i]! += w
    this.total += w
    this.sum += x * w
    this.sq += x * x * w
    this.min = Math.min(x, this.min)
    this.max = Math.max(x, this.max)
    if (x <= clip) this.low++
    if (x >= 1 - clip) this.high++
  }
  stats(channel: Channel) {
    const f = factor(channel),
      offset = channel === 'Cb' || channel === 'Cr' ? 0.5 : 0
    const value = (x: number) => (this.total ? (x - offset) * f : 0)
    const mean = this.sum / (this.total || 1),
      variance = Math.max(0, this.sq / (this.total || 1) - mean * mean) * f * f
    const pct: Record<number, number> = {}
    let k = 0,
      acc = 0,
      mode = 0
    for (let i = 0; i < this.n; i++) {
      acc += this.weights[i]!
      if (this.weights[i]! > this.weights[mode]!) mode = i
      while (k < percentiles.length && acc >= (this.total * percentiles[k]!) / 100)
        pct[percentiles[k++]!] = Math.min(
          value(this.max),
          Math.max(value(this.min), value(i / (this.n - 1))),
        )
    }
    return {
      min: value(this.min),
      max: value(this.max),
      mean: value(mean),
      median: pct[50]!,
      mode: value(mode / (this.n - 1)),
      variance,
      sd: Math.sqrt(variance),
      pct,
      low: this.low,
      high: this.high,
    }
  }
}
function record<K extends string, T>(keys: readonly K[], create: () => T) {
  return Object.fromEntries(keys.map((k) => [k, create()])) as Record<K, T>
}
export function roi(r: Roi, x: number, y: number, h: number) {
  switch (r.shape) {
    case 'Full':
      return true
    case 'Profile':
      return Math.floor(y * h) === Math.min(h - 1, Math.floor(r.y * h))
    case 'Rectangle':
      return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
    case 'Ellipse':
      return (((x - r.x) / r.w) * 2 - 1) ** 2 + (((y - r.y) / r.h) * 2 - 1) ** 2 <= 1
    case 'Polygon': {
      let hit = false
      for (let i = 0, j = r.points.length - 1; i < r.points.length; j = i++) {
        const [a, b] = r.points[i]!,
          [c, d] = r.points[j]!
        if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit
      }
      return hit
    }
  }
}
export function weight(alpha: number, coverage: number, o: Options) {
  return coverage * (o.alpha === 'Weighted' ? alpha : o.alpha === 'All' || alpha > 0 ? 1 : 0)
}
export type Tile = { y: number; data: Uint8ClampedArray; coverage?: Uint8Array }
export const rgb = (a: Uint8ClampedArray, i: number): V => [
  a[i]! / 255,
  a[i + 1]! / 255,
  a[i + 2]! / 255,
]
export function accumulator(source: ScopeSource, o: Options, width: number, height: number) {
  const start = performance.now(),
    n = o.resolution,
    matrix = gamutMatrix(o)
  const data = record<Plane, Float32Array>(
    [...wave, 'vector', 'cie'],
    () => new Float32Array(n * n),
  )
  const hist = record(channels, () => new Distribution(o.bins))
  // Bounded per-job cache. Layers, palette art and ramps repeat pixels across rows.
  const cache = new Map<number, Signal>()
  const flags = {} as Record<keyof Signal['flags'], number>,
    weighted = { ...flags }
  const balance = record(['Dark', 'Mid', 'Bright', 'Neutral'] as const, () => ({
    w: 0,
    v: [0, 0, 0] as V,
  }))
  let count = 0,
    total = 0,
    undefinedXY = 0,
    blackFloor = Infinity,
    gpuPixels = 0
  function push({ data: a, y, coverage }: Tile, gpu = false) {
    const w = width
    if (
      a.length % (4 * w) ||
      y < 0 ||
      y + a.length / 4 / w > height ||
      (coverage && coverage.length !== a.length / 4)
    )
      throw Error('tile')
    for (let i = 0, j = 0; i < a.length; i += 4, j++) {
      const x = j % w,
        row = y + Math.floor(j / w)
      if (!roi(source.region, (x + 0.5) / w, (row + 0.5) / height, height)) continue
      const alpha = a[i + 3]! / 255,
        k = weight(alpha, (coverage?.[j] ?? 255) / 255, o)
      if (!k) continue
      const packed = a[i]! | (a[i + 1]! << 8) | (a[i + 2]! << 16) | (a[i + 3]! << 24)
      let s = cache.get(packed)
      if (!s) {
        s = signal(rgb(a, i), alpha, o, matrix)
        if (cache.size < 4096) cache.set(packed, s)
      }
      const c = s.channels
      total += k
      count++
      if (c.Y > 1e-8) blackFloor = Math.min(blackFloor, c.Y)
      for (const channel of channels) hist[channel].add(c[channel], k, o.clip)
      const bx = bin(x / Math.max(w - 1, 1), n)
      for (const t of wave) {
        if (gpu && (t === 'R' || t === 'G' || t === 'B')) continue
        data[t][bin(c[t], n) * n + bx]! += k
      }
      data.vector[bin(mapVector(c.Cr), n) * n + bin(mapVector(c.Cb), n)]! += k
      if (s.xy) data.cie[bin(s.xy[1], n) * n + bin(s.xy[0], n)]! += k
      else undefinedXY++
      for (const f in s.flags) {
        const key = f as keyof Signal['flags']
        const yes = s.flags[key] ? 1 : 0
        flags[key] = (flags[key] ?? 0) + yes
        weighted[key] = (weighted[key] ?? 0) + yes * k
      }
      for (const z of ['Dark', 'Mid', 'Bright', 'Neutral'] as const)
        if (s.flags[z]) {
          const b = balance[z]
          b.w += k
          b.v[0] += k * c.R
          b.v[1] += k * c.G
          b.v[2] += k * c.B
        }
    }
  }
  return {
    push,
    mergeGPU(plane: Uint32Array, pixels: number) {
      for (const [p, c] of (['R', 'G', 'B'] as const).entries())
        for (let i = 0; i < n * n; i++) data[c][i]! += plane[p * n * n + i]!
      gpuPixels += pixels
    },
    finish() {
      const statistics = Object.fromEntries(channels.map((c) => [c, hist[c].stats(c)])) as Record<
        Channel,
        ReturnType<Distribution['stats']>
      >
      for (const b of Object.values(balance)) b.v = b.v.map((v) => v / (b.w || 1)) as V
      const approximate = width !== source.width || height !== source.height
      return {
        source,
        options: o,
        id: crypto.randomUUID(),
        sourceRevision: source.sourceRevision,
        settingsRevision: JSON.stringify(o),
        sampleCount: width * height,
        validSampleCount: count,
        effectiveWeight: total,
        analysisWidth: width,
        analysisHeight: height,
        data,
        hist,
        statistics,
        flags,
        weighted,
        balance,
        undefinedXY,
        gpuPixels,
        stops:
          statistics.Y.max > 0 && isFinite(blackFloor)
            ? Math.log2(statistics.Y.max / blackFloor)
            : null,
        headroom: 1 - statistics.Signal.max,
        footroom: statistics.Signal.min,
        warnings: [
          ...(!count ? ['Empty'] : []),
          ...(approximate ? ['Sampled'] : []),
          ...(flags.Clipping ? ['Clipping'] : []),
          ...(flags.Gamut ? ['Gamut'] : []),
        ],
        elapsedTime: performance.now() - start,
        timestamp: Date.now(),
        precision: 'RGBA8 → float64 · float32 density',
        approximate,
      }
    },
  }
}
export type Result = ReturnType<ReturnType<typeof accumulator>['finish']>
