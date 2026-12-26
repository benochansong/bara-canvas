import { color, coords, encode, hue, luminance, clamp, map, type Color, type V } from '../math'
import { lut } from '../transfer'
import { fromHex } from '../text'
import { cluster, entry, type Entry } from './cluster'
import { sampler } from './sampling'
import { options, version, type Settings, type Source, type Sample } from './settings'
export const bins = (n: number) => new Float64Array(n)
function increment(hist: Float64Array, x: number, w: number) {
  const i = clamp(Math.floor(x * hist.length), hist.length - 1)
  hist[i] = hist[i]! + w
}
export const normalize = (a: ArrayLike<number>, sum: number) =>
  Array.from(a, (n) => (sum ? n / sum : 0))
export const warm = (h: number) => h < 110 || h >= 335
export function circular(x: number, y: number) {
  return Math.hypot(x, y) < 1e-8 ? null : hue((Math.atan2(y, x) * 180) / Math.PI)
}
export function percentile(hist: Float64Array, total: number, q: number) {
  if (!total) return 0
  let sum = 0
  for (let j = 0; j < hist.length; j++) {
    sum += hist[j]!
    if (sum >= total * q) return j / (hist.length - 1)
  }
  return 1
}
class Stats {
  sum = 0
  squares = 0
  min = Infinity
  max = -Infinity
  hist = bins(256)
  add(v: number, w: number) {
    this.sum += v * w
    this.squares += v * v * w
    this.min = Math.min(this.min, v)
    this.max = Math.max(this.max, v)
    increment(this.hist, Math.round(v * 255) / 256, w)
  }
  result(total: number) {
    const mean = total ? this.sum / total : 0
    return {
      mean,
      min: total ? this.min : 0,
      max: total ? this.max : 0,
      median: percentile(this.hist, total, 0.5),
      p05: percentile(this.hist, total, 0.05),
      p95: percentile(this.hist, total, 0.95),
      sd: total ? Math.sqrt(Math.max(0, this.squares / total - mean * mean)) : 0,
      histogram: normalize(this.hist, total),
    }
  }
}
const quant = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
function merge(target: Entry, p: Entry) {
  const sum = target.w + p.w
  if (sum) for (const j of [0, 1, 2] as const) target.v[j] += ((p.v[j] - target.v[j]) * p.w) / sum
  target.w = sum
  target.count += p.count
  target.alpha += p.alpha
}
export function analyzer(source: Source, settings: Settings) {
  const o = options.parse(settings),
    sample = sampler(source, o),
    time = performance.now()
  const colors = new Map<number, Entry>(),
    freq = new Map<number, number>(),
    dist = Array.from({ length: 3 }, () => bins(256))
  const bkg = fromHex(o.alpha === 'Black' ? '#000' : o.alpha === 'White' ? '#fff' : o.background).v
  const composite = ['White', 'Black', 'Custom'].includes(o.alpha)
  const l = new Stats(),
    y = new Stats(),
    sat = new Stats(),
    chroma = new Stats(),
    alpha = new Stats(),
    tones = bins(3),
    levels = bins(3),
    family = bins(9),
    hues = bins(o.bins)
  const grid = Array.from({ length: o.grid ** 2 }, () => ({ r: 0, g: 0, b: 0, w: 0, y: 0, y2: 0 }))
  let samples = 0,
    valid = 0,
    weight = 0,
    all = 0,
    neutrals = 0,
    heat = 0,
    xh = 0,
    yh = 0,
    compact = false,
    overflow = false
  let rsum = 0,
    gsum = 0,
    bsum = 0,
    most = 0,
    mode = 0,
    maxSat = -1,
    bright = -1,
    dark = 2
  let background: Color | undefined
  let saturated: Color | undefined, brightest: Color | undefined, darkest: Color | undefined
  function consume(block: Sample) {
    const v = block.data
    sample.feed(block, (i, x, row, area) => {
      samples++
      const coverage = (block.coverage?.[i / 4] ?? 255) / 255
      if (!coverage) return
      const a = v[i + 3]! / 255,
        mass = area * coverage
      alpha.add(a, mass)
      all += mass
      if (!a && !composite) return
      const w = mass * (o.alpha === 'Weighted' ? a : 1)
      let r = v[i]!,
        g = v[i + 1]!,
        b = v[i + 2]!
      if (composite) {
        r = Math.round(r * a + bkg[0] * 255 * (1 - a))
        g = Math.round(g * a + bkg[1] * 255 * (1 - a))
        b = Math.round(b * a + bkg[2] * 255 * (1 - a))
      }
      valid++
      weight += w
      const code = (r << 16) | (g << 8) | b
      if (!overflow) {
        const f = (freq.get(code) ?? 0) + mass
        freq.set(code, f)
        if (f > most) {
          most = f
          mode = code
        }
        if (freq.size > 262144) {
          freq.clear()
          overflow = true
        }
      }
      const key = compact ? quant(r, g, b) : code
      let item = colors.get(key)
      const c = color([r / 255, g / 255, b / 255], composite ? 1 : a)
      background ??= c
      if (!item) {
        item = entry(c, w, mass, x, row)
        colors.set(key, item)
      } else if (compact) merge(item, entry(c, w, mass, x, row))
      else {
        item.w += w
        item.count += mass
        item.alpha += w * c.a
      }
      const [L, A, B] = compact ? coords(c, 'oklab') : item.v,
        C = Math.hypot(A, B)
      if (!compact && colors.size > 32768) {
        const list = [...colors.entries()]
        colors.clear()
        compact = true
        for (const [n, p] of list) {
          const k = quant(n >> 16, (n >> 8) & 255, n & 255),
            old = colors.get(k)
          if (old) merge(old, p)
          else colors.set(k, { ...p, v: [...p.v] })
        }
      }
      const hi = Math.max(r, g, b),
        lo = Math.min(r, g, b),
        s = hi ? (hi - lo) / hi : 0,
        Y = luminance(c)
      const rr = lut[r]!,
        gg = lut[g]!,
        bb = lut[b]!
      rsum += rr * w
      gsum += gg * w
      bsum += bb * w
      dist[0]![r] = dist[0]![r]! + w
      dist[1]![g] = dist[1]![g]! + w
      dist[2]![b] = dist[2]![b]! + w
      const cell =
        grid[
          Math.floor((row * o.grid) / source.height) * o.grid +
            Math.floor((x * o.grid) / source.width)
        ]!
      cell.r += rr * w
      cell.g += gg * w
      cell.b += bb * w
      cell.w += w
      cell.y += Y * w
      cell.y2 += Y * Y * w
      y.add(Y, w)
      l.add(L, w)
      sat.add(s, w)
      chroma.add(C, w)
      increment(tones, L < o.shadows ? 0 : L >= o.highlights ? 1 : 0.5, w)
      const metric = o.measure === 'HSV' ? s : C / 0.32
      increment(levels, metric < 0.25 ? 0 : metric >= 0.65 ? 1 : 0.5, w)
      if (C < 0.023) {
        neutrals += w
        increment(family, 1, w)
      } else {
        const h = hue((Math.atan2(B, A) * 180) / Math.PI)
        increment(hues, h / 360, w)
        const sector =
          h >= 350
            ? 0
            : h < 35
              ? 0
              : h < 73
                ? 1
                : h < 116
                  ? 2
                  : h < 171
                    ? 3
                    : h < 222
                      ? 4
                      : h < 275
                        ? 5
                        : h < 318
                          ? 6
                          : 7
        family[sector] = family[sector]! + w
        if (warm(h)) heat += w
        xh += (A / C) * w
        yh += (B / C) * w
      }
      if (s > maxSat) {
        saturated = c
        maxSat = s
      }
      if (Y > bright) {
        brightest = c
        bright = Y
      }
      if (Y < dark) {
        darkest = c
        dark = Y
      }
    })
  }
  function finish() {
    if (!sample.complete()) throw Error('incomplete')
    const f = (x: number) => (weight ? x / weight : 0),
      neutral = f(neutrals),
      warm = f(heat),
      cool = clamp(f(weight - neutrals - heat))
    const info = cluster([...colors.values()], o, neutral, all ? 1 - weight / all : 0)
    const list = info.colors.map((g, i) => {
        const [L, C] = coords(g.color, 'oklch'),
          tone = L < o.shadows ? 'Shadow' : L >= o.highlights ? 'Highlight' : 'Midtone'
        const role =
          o.preset === 'Game'
            ? (['Main', 'Secondary', 'Accent', 'Background', 'UI'][i] ?? tone)
            : o.preset === 'Jewelry'
              ? i === 0
                ? 'Base'
                : L > 0.9
                  ? 'Specular Highlight'
                  : C > 0.17
                    ? 'Accent'
                    : tone
              : o.preset === 'Architecture'
                ? (['Dominant', 'Secondary', 'Accent'][i] ?? tone)
                : o.preset === 'Cinematic'
                  ? i === 0
                    ? 'Background'
                    : C > 0.17
                      ? 'Accent'
                      : C < 0.045
                        ? 'Atmosphere'
                        : tone
                  : g.role
        return { ...g, role, alpha: g.color.a }
      }),
      light = l.result(weight),
      lum = y.result(weight),
      saturation = sat.result(weight),
      C = chroma.result(weight)
    const average = weight ? color(map([f(rsum), f(gsum), f(bsum)], encode)) : undefined
    const median = weight
      ? color(dist.map((hist) => percentile(hist, weight, 0.5)) as V)
      : undefined
    const frequent =
      most && !overflow
        ? color([mode >> 16, (mode >> 8) & 255, mode & 255].map((n) => n / 255) as V)
        : undefined
    const spatial = grid.map((g) => ({
      mass: f(g.w),
      color: g.w ? color(map([g.r / g.w, g.g / g.w, g.b / g.w], encode)) : null,
    }))
    const local = grid.reduce(
      (n, g) => (g.w ? n + f(g.w) * Math.sqrt(Math.max(0, g.y2 / g.w - (g.y / g.w) ** 2)) : n),
      0,
    )
    const distribution = normalize(hues, weight)
    const dominant =
      weight > neutrals
        ? ((distribution.indexOf(Math.max(...distribution)) + 0.5) * 360) / o.bins
        : null
    const diversity = weight > neutrals ? clamp(1 - Math.hypot(xh, yh) / (weight - neutrals)) : 0
    const occupied = distribution.flatMap((v, i) => (v ? [i] : []))
    const largestGap = occupied.reduce(
      (n, i, j) => Math.max(n, (occupied[j + 1] ?? occupied[0]! + o.bins) - i),
      0,
    )
    const contrast = {
      range: lum.max - lum.min,
      rms: lum.sd,
      percentile: lum.p95 - lum.p05,
      local,
      saturation: saturation.max - saturation.min,
    }
    const fingerprint = {
      version: 1,
      normalization: 'weighted sRGB8 / OKLab D65',
      hue: distribution,
      light: light.histogram,
      chroma: C.histogram,
      diversity,
      warm,
      cool,
      neutral,
      mean: light.mean,
      saturation: saturation.mean,
      contrast,
      spatial,
      palette: list.map((g) => ({ color: g.color, mass: g.percentage / 100 })),
    }
    const accent = list
      .slice(1)
      .sort((a, b) => coords(b.color, 'oklch')[1] - coords(a.color, 'oklch')[1])[0]?.color
    return {
      background,
      id: crypto.randomUUID(),
      schemaVersion: version,
      sourceId: source.id,
      sourceRevision: source.revision,
      sourceType: source.type,
      source,
      width: source.width,
      height: source.height,
      colorSpace: 'srgb',
      methodReason: info.reason,
      analysisMethod: info.method,
      analysisQuality: o.quality,
      settings: o,
      createdAt: Date.now(),
      elapsedTime: performance.now() - time,
      sampleCount: samples,
      validPixelCount: valid,
      effectiveWeight: weight,
      full: sample.full,
      quantized: compact,
      unique: overflow ? null : freq.size,
      iterations: info.iterations,
      converged: info.converged,
      extractedColors: list,
      dominantColor: list[0]?.color,
      frequent,
      average,
      median,
      saturated,
      brightest,
      darkest,
      accent,
      lightnessStatistics: light,
      luminance: lum,
      saturationStatistics: saturation,
      chroma: C,
      alpha: alpha.result(all),
      contrastStatistics: contrast,
      colorDistribution: {
        rgb: dist.map((h) => normalize(h, weight)),
        tones: normalize(tones, weight),
        levels: normalize(levels, weight),
        families: normalize(family, weight),
        dominant,
        mean: circular(xh, yh),
        range: occupied.length ? (360 * (o.bins - largestGap)) / o.bins : 0,
        temperature: warm - cool,
      },
      fingerprint,
    }
  }
  return { consume, finish }
}
export type Analysis = ReturnType<ReturnType<typeof analyzer>['finish']>
