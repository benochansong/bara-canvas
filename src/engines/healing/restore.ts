import {
  clamp,
  luminance,
  encode,
  at,
  valid,
  offset,
  type Candidate,
  type Region,
  type Repair,
  type Stage,
  type Settings,
} from './model'
import { sample, feature, stats, type Context, type Statistics } from './context'
import { poisson } from './poisson'
// Per-axis interpolation between the two closest known samples. A pair with a
// coherent colour is preferred to a pair crossing a strong object edge.
export function interpolate(r: Region, known: Float32Array, ok: Uint8Array) {
  const {
    mask,
    box: { width: w, height: h },
    settings: o,
  } = r
  const result = known.slice(),
    weights = new Float32Array(mask.length)
  for (const vertical of [false, true]) {
    const step = vertical ? w : 1,
      length = vertical ? h : w,
      lines = vertical ? w : h
    for (let line = 0; line < lines; line++) {
      const first = vertical ? line : line * w
      let start = 0
      while (start < length) {
        if (!mask[first + start * step]) {
          start++
          continue
        }
        let end = start + 1
        while (end < length && mask[first + end * step]) end++
        const a = first + (start - 1) * step,
          b = first + end * step
        const left = start > 0 && ok[a],
          right = end < length && ok[b]
        if (left || right) {
          const u = 3 * (left ? a : b),
            v = 3 * (right ? b : a)
          let diff = 0
          for (let k = 0; k < 3; k++) diff += (known[u + k]! - known[v + k]!) ** 2
          const protect = (o.edge / 100) * (o.strong ? 1 : 0.25)
          const structure = 1 / (1 + diff * (2 + o.sensitivity * 4) * protect)
          const weight =
            (structure * (left && right ? 1 : 0.25)) /
            (end - start) ** (o.task === 'hlScratch' ? 2 : 0.55)
          for (let x = start; x < end; x++) {
            const i = first + x * step,
              f = (x - start + 1) / (end - start + 1),
              old = weights[i]!
            for (let k = 0; k < 3; k++) {
              const p = 3 * i + k
              const estimate = known[u + k]! * (1 - f) + known[v + k]! * f
              result[p] = (result[p]! * old + weight * estimate) / (weight + old)
            }
            weights[i] = old + weight
          }
        }
        start = end
      }
    }
  }
  return { result, weights }
}
// Signed high frequencies are retained until the very last conversion to sRGB.
export function blur(src: Float32Array, w: number, ok: Uint8Array, passes: number) {
  let a = src.slice(),
    b = new Float32Array(src.length)
  for (let pass = 0; pass < passes; pass++)
    for (const step of [1, w]) {
      for (let i = 0; i < ok.length; i++) {
        const left = i - step >= 0 && (step !== 1 || i % w !== 0) && ok[i - step] ? i - step : i
        const right =
          i + step < ok.length && (step !== 1 || i % w !== w - 1) && ok[i + step] ? i + step : i
        for (let k = 0; k < 3; k++)
          b[3 * i + k] = (a[3 * left + k]! + 2 * a[3 * i + k]! + a[3 * right + k]!) * 0.25
      }
      ;[a, b] = [b, a]
    }
  return a
}
export function adapt(
  v: number,
  high: number,
  delta: number,
  lightDelta: number,
  contrast: number,
  o: Settings,
) {
  const strength = o.preserve ? o.texture / 100 : 0
  const illumination = (lightDelta * o.light) / 100
  const chroma = ((delta - lightDelta) * o.color) / 100
  const raw = v + illumination + chroma
  const shoulder =
    o.highlights && raw > 0.97
      ? 1 / (1 + Math.max(0, raw - 0.97) * 6)
      : o.shadows && raw < 0.03
        ? 1 / (1 + Math.max(0, 0.03 - raw) * 6)
        : 1
  return raw + high * strength * contrast * shoulder
}
export function gain(a: Statistics, b: Statistics, o: Settings) {
  if (b.sd < 0.002) return 1
  const ratio = Math.max(0.55, Math.min(1.8, a.sd / b.sd))
  return 1 + ((ratio - 1) * o.contrast) / 100
}
export function choose(r: Region, c: Context, b: Candidate, count: number) {
  const o = r.settings
  if (o.method !== 'hlAuto') return o.method
  if (o.task === 'hlSkin' || o.task === 'hlDust') return 'hlFrequency'
  if (
    o.quality === 'hlHigh' ||
    (o.quality === 'hlBalanced' && c.stats.energy > 0.09 && c.inside.length < 15000)
  )
    return 'hlGradient'
  if (o.task === 'hlObject' || (c.stats.detail > 0.012 && count > 1 && b.confidence > 0.6))
    return 'hlTexture'
  if (c.inside.length < 150 && c.stats.sd < 0.025 && b.confidence > 0.78) return 'hlProximity'
  return r.manual ? 'hlSampled' : 'hlFrequency'
}
export function* restore(
  r: Region,
  c: Context,
  b: Candidate,
  count: number,
): Generator<Stage, Repair> {
  const { box, mask, settings: o, field } = r,
    n = mask.length,
    w = box.width
  const method = choose(r, c, b, count)
  const src = r.manual ?? field,
    known = new Float32Array(n * 3),
    source = new Float32Array(n * 3),
    ok = new Uint8Array(n),
    available = new Uint8Array(n)
  const map = (i: number) => offset(r, i, src, b.dx, b.dy)
  const permit = r.manual ? undefined : c.permitted
  for (let i = 0; i < n; i++) {
    const j = offset(r, i, field),
      s = map(i)
    if (valid(field, j)) {
      ok[i] = 1
      for (let k = 0; k < 3; k++) known[i * 3 + k] = at(field, j, k)
    }
    if (valid(src, s) && (!permit || permit(s))) {
      available[i] = 1
      for (let k = 0; k < 3; k++) source[i * 3 + k] = at(src, s, k)
    }
    if (i % 65536 === 0) yield 'hlAdapt'
  }
  const f = c.points.map((i) => feature(src, map(i), 1, permit)).filter((x) => x !== undefined)
  if (f.length < 4)
    for (const i of sample(c.inside, 256)) {
      const v = feature(src, map(i), 1, permit)
      if (v) f.push(v)
    }
  const origin = stats(f),
    target = c.stats,
    scale = gain(target, origin, o)
  if (r.manual) {
    const texture = clamp(
      1 -
        1.5 * Math.abs(target.sd - origin.sd) -
        3 * Math.abs(target.detail - origin.detail) -
        Math.abs(target.energy - origin.energy),
    )
    b = {
      ...b,
      texture,
      confidence:
        clamp(texture * 0.7 + 0.3 * (1 - Math.abs(origin.y - target.y))) *
        Math.min(1, f.length / c.points.length),
    }
  }
  const { result: base, weights } = interpolate(r, known, ok)
  const low = blur(
    source,
    w,
    available,
    o.quality === 'hlFast' ? 1 : Math.min(6, Math.ceil(o.patch / 4)),
  )
  const coverage = mask.slice(),
    confidence = new Uint8Array(n),
    guide = new Float32Array(n * 3)
  const freq = method === 'hlFrequency'
  let amount = freq
    ? 1
    : method === 'hlProximity'
      ? 0.8
      : method === 'hlTexture'
        ? 0.25
        : method === 'hlGradient'
          ? 0.65
          : 0.5
  if (o.task === 'hlScratch') amount = 1
  if (o.strong && target.energy > 0.008) amount += ((1 - amount) * o.edge) / 100
  const edgeGuide = (o.edge / 100) * (o.strong ? 1 : 0.2)
  // When a patch continues the outer pattern, use its spatial gradients on BOTH
  // sides of the boundary. Adding its high pass to an already sharp edge doubles it.
  let mismatch = 0,
    pairs = 0
  for (const i of c.points)
    if (available[i]) {
      for (let k = 0; k < 3; k++) {
        const delta = known[3 * i + k]! - source[3 * i + k]! - (target.mean[k]! - origin.mean[k]!)
        mismatch += delta * delta
        pairs++
      }
    }
  const coherent = pairs >= c.points.length * 2 && Math.sqrt(mismatch / pairs) < 0.012
  const continuous = coherent && o.task !== 'hlDust' && !freq
  let usable = 0
  for (let i = 0; i < n; i++) {
    const p = 3 * i
    if (!mask[i]) {
      for (let k = 0; k < 3; k++) {
        const l = low[p + k]!
        guide[p + k] =
          continuous && available[i]
            ? adapt(
                l,
                source[p + k]! - l,
                target.mean[k]! - origin.mean[k]!,
                target.y - origin.y,
                scale,
                o,
              )
            : known[p + k]!
      }
      continue
    }
    if (!available[i] || (!ok[i] && o.transparent)) {
      coverage[i] = 0
      guide.set(known.subarray(p, p + 3), p)
      continue
    }
    const lowY = luminance(low[p]!, low[p + 1]!, low[p + 2]!)
    const baseY = weights[i] ? luminance(base[p]!, base[p + 1]!, base[p + 2]!) : target.y
    const originalY = luminance(known[p]!, known[p + 1]!, known[p + 2]!)
    const diff = Math.abs(originalY - baseY)
    if (o.task === 'hlDust') {
      const cut = 0.004 + (100 - o.detection) * 0.0007 + (o.fine ? target.detail * 1.65 : 0)
      if (diff < cut) {
        coverage[i] = 0
        guide.set(known.subarray(p, p + 3), p)
        continue
      }
    }
    const local = continuous
      ? 0
      : clamp(amount + edgeGuide * Math.max(0, Math.abs(baseY - target.y) - 0.035) * 5)
    const light = (baseY - lowY) * local + (target.y - origin.y) * (1 - local)
    for (let k = 0; k < 3; k++) {
      const l = low[p + k]!
      const localTarget = weights[i] ? base[p + k]! : target.mean[k]!
      const delta = (localTarget - l) * local + (target.mean[k]! - origin.mean[k]!) * (1 - local)
      const high = o.task === 'hlDust' && !o.grain ? 0 : source[p + k]! - l
      guide[p + k] = adapt(l, high, delta, light, scale, o)
    }
    const disagreement = Math.abs(baseY - luminance(guide[p]!, guide[p + 1]!, guide[p + 2]!))
    confidence[i] = Math.round(
      255 * clamp(b.confidence * (weights[i] ? 1 : 0.75) * (1 - Math.min(0.45, disagreement))),
    )
    usable++
    if (i % 32768 === 0) yield 'hlAdapt'
  }
  if (o.task === 'hlDust') {
    // Only compact outliers qualify as dust. Reject runs continuing across the patch.
    const raw = coverage.slice()
    for (const i of c.inside) {
      if (!raw[i]) continue
      for (const step of [1, w]) {
        let run = 1
        for (const dir of [-1, 1]) {
          for (let t = 1; t <= o.dust; t++) {
            const j = i + t * step * dir
            if (!raw[j] || (step === 1 && Math.floor(i / w) !== Math.floor(j / w))) break
            run++
          }
        }
        if (run > o.dust) {
          coverage[i] = 0
          usable--
          break
        }
      }
    }
  }
  if (!usable) throw Error('hlNone')
  let output: Float32Array = guide,
    iterations = 0,
    residual = 0,
    fallback = false
  let poissonMs = 0
  yield 'hlBlend'
  if (method === 'hlGradient' || o.quality === 'hlHigh') {
    if (usable > 180000) fallback = true
    else {
      const time = performance.now()
      const solved = yield* poisson(
        w,
        coverage,
        known,
        guide,
        ok,
        o.quality === 'hlHigh' ? 240 : 96,
      )
      poissonMs = performance.now() - time
      ;({ pixels: output, iterations, residual, fallback } = solved)
    }
  }
  const rgb = new Uint8ClampedArray(n * 3),
    thumbnail = new Uint8ClampedArray(32 * 32 * 4)
  for (const i of c.inside) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = encode(output[i * 3 + k]!)
  for (let i = 0; i < 1024; i++) {
    const q =
        Math.floor((((i % 32) + 0.5) * w) / 32) +
        Math.floor(((Math.floor(i / 32) + 0.5) * box.height) / 32) * w,
      j = map(q)
    if (valid(src, j)) thumbnail.set(src.data.subarray(j * 4, j * 4 + 4), i * 4)
  }
  return {
    candidate: b,
    poissonMs,
    coverage,
    confidence,
    rgb,
    thumbnail,
    iterations,
    residual,
    fallback,
    method,
  }
}
