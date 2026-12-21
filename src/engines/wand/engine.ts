import { at, combine, invert, type Mask } from '../selection/mask'
import { feather } from '../selection/filters'
import { detect, finalize, type Pixels } from '../magnetic/edges'
import { initial } from '../magnetic/settings'
import { sampleColor, pick, type Read } from '../color/sample'
import { describe, fromHex, type RGBA, type Sample } from '../color/space'
import { Sources, Budget } from '../color/cache'
import { pause, type Execute } from '../color/tasks'
import type { Size, Point, Bounds } from '../../core/types/geometry'
import { matcher } from './match'
import { cleanup, maskOf, scanline } from './fill'
import type { Kind, Settings } from './settings'
export type Query = {
  doc: Size
  old?: Mask
  kind: Kind
  seed: Point
  source: string
  o: Settings
  last?: RGBA
  bounds?: Bounds
}
type Result = {
  mask: Mask
  samples: Sample[]
  stats: { ms: number; fill: number; maskMs: number; hits: number; bytes: number }
}
export function connected(q: Query) {
  return (
    q.kind === 'cwGrow' ||
    (q.kind === 'cwBackground' ? q.o.border : q.kind === 'wand' && q.o.contiguous)
  )
}
async function representatives(q: Query, read: Read, signal: AbortSignal) {
  const { old, doc, kind, seed, o, last } = q
  const get = (p: Point) => pick(read, doc, p, o.size, o.average)
  if (kind === 'wand') return [await get(seed)]
  const bg = kind === 'cwBackground'
  const { width: w, height: h } = doc
  if (bg) {
    switch (o.background) {
      case 'cwClick':
        return [await get(seed)]
      case 'cwWhite':
        return [describe([255, 255, 255, 255])]
      case 'cwBlack':
        return [describe([0, 0, 0, 255])]
      case 'cwClear':
        return [describe([0, 0, 0, 0])]
      case 'cwCustom':
        return [describe(fromHex(o.custom))]
      case 'cwCorners': {
        const samples: Sample[] = []
        for (const p of [
          { x: 0, y: 0 },
          { x: w - 1, y: 0 },
          { x: 0, y: h - 1 },
          { x: w - 1, y: h - 1 },
        ])
          samples.push(await get(p))
        return samples
      }
    }
  } else {
    if (!old?.count) throw Error('selEmpty')
    if (o.basis === 'cwLast' && last) return [describe(last)]
  }
  const bins = new Map<number, number[]>(),
    avg = [0, 0, 0, 0, 0]
  const plus = (p: number[], r: number, g: number, b: number, a: number, n: number) => {
    p[0]! += r * n
    p[1]! += g * n
    p[2]! += b * n
    p[3]! += a * n
    p[4]! += n
  }
  const mean = (p: number[]) => describe(p.slice(0, 4).map((x) => Math.round(x / p[4]!)) as RGBA)
  const add = (pixels: Pixels, i: number, n: number) => {
    const d = pixels.data,
      a = d[i + 3]!,
      r = a ? d[i]! : 0,
      g = a ? d[i + 1]! : 0,
      b = a ? d[i + 2]! : 0
    const k = ((r >> 4) << 10) + ((g >> 4) << 6) + ((b >> 4) << 2) + (a >> 6)
    let bin = bins.get(k)
    if (!bin) {
      bin = [0, 0, 0, 0, 0]
      bins.set(k, bin)
    }
    plus(bin, r, g, b, a, n)
    plus(avg, r, g, b, a, n)
  }
  if (bg) {
    for (const b of [
      { x: 0, y: 0, width: w, height: 1 },
      { x: 0, y: h - 1, width: w, height: 1 },
      { x: 0, y: 0, width: 1, height: h },
      { x: w - 1, y: 0, width: 1, height: h },
    ]) {
      const p = await read(b)
      for (let i = 0; i < p.data.length; i += 4) add(p, i, 1)
    }
  } else if (old) {
    const b = old.box,
      step = Math.max(1, Math.floor(old.count / 65536))
    let seen = 0
    for (let y = b.y; y < b.y + b.height; y += 64) {
      signal.throwIfAborted()
      const p = await read({ ...b, y, height: Math.min(64, b.y + b.height - y) })
      for (let j = 0; j < p.height; j++)
        for (let x = 0; x < p.width; x++) {
          const n = at(old, b.x + x, j + y)
          if (n && seen++ % step === 0) add(p, 4 * (j * p.width + x), n)
        }
    }
  }
  if (!avg[4]) throw Error('selEmpty')
  if (!bg && o.basis === 'cwAverage') return [mean(avg)]
  const sorted = [...bins.values()].sort((a, b) => b[4]! - a[4]!)
  return sorted
    .filter((p) => !bg || p[4]! >= sorted[0]![4]! * 0.3)
    .slice(0, bg ? Math.min(3, o.limit) : o.basis === 'cwMulti' ? o.limit : 1)
    .map(mean)
}
export function createEngine(): Execute<Query, Result> {
  const sources = new Sources(),
    scores = new Budget<Float64Array>(24 * 1024 * 1024)
  let reverse = false
  let previous: { key: string; mask: Mask } | undefined
  return async (q, source, progress, signal) => {
    const start = performance.now(),
      { o, kind, old, seed, doc } = q,
      { width: w, height: h } = doc
    const read = sources.reader(source, q.source)
    const samples = await representatives(q, read, signal)
    const local = connected(q),
      protect = local && o.protect
    const opt =
      kind === 'cwBackground' && o.background === 'cwClear'
        ? { ...o, alpha: 'cwClear' as const }
        : o
    const { test, matches } = matcher(samples, opt)
    if (
      seed.x < 0 ||
      seed.y < 0 ||
      seed.x >= w ||
      seed.y >= h ||
      !Number.isInteger(seed.x) ||
      !Number.isInteger(seed.y)
    )
      throw Error('cwOutside')
    const bounds = q.bounds ?? { x: 0, y: 0, width: w, height: h }
    const id = JSON.stringify([
      q.source,
      doc,
      bounds,
      samples.map((s) => s.rgba),
      opt.metric,
      opt.alpha,
      opt.minimum,
      opt.maximum,
      opt.alphaTolerance,
      opt.alphaWeight,
      opt.noise,
      protect,
      protect && [o.method, o.sigma, o.threshold, o.weight, o.soft],
    ])
    const key = JSON.stringify([
      id,
      kind,
      local,
      seed,
      o.diagonal,
      o.aa,
      o.tolerance,
      o.de00,
      o.de76,
      o.clean,
      o.gaps,
      kind === 'cwGrow' ? old?.id : null,
    ])
    let fill = 0,
      maskMs = 0
    const hits = sources.hits + scores.hits
    if (previous?.key !== key) {
      const data = new Uint8Array(w * h)
      const pad = protect ? Math.ceil(o.sigma * 3) + 4 : o.noise !== 'lpOff' ? 1 : 0
      const step = Math.max(16, Math.min(256, Math.floor(196608 / w)))
      let yieldAt = performance.now() + 18
      // Start where the previous scan ended, keeping the newest stripes warm even at 8K.
      const count = Math.ceil(bounds.height / step)
      reverse = !reverse
      for (let band = 0; band < count; band++) {
        const y = bounds.y + step * (reverse ? count - 1 - band : band)
        signal.throwIfAborted()
        const rows = Math.min(step, bounds.y + bounds.height - y)
        const k = id + '/' + y
        let distances = scores.get(k)
        if (!distances) {
          const top = Math.max(0, y - pad),
            bottom = Math.min(h, y + rows + pad)
          const p = await read({ x: 0, y: top, width: w, height: bottom - top })
          signal.throwIfAborted()
          const settings = { ...initial, sigma: o.sigma, method: o.method }
          const edge = protect ? finalize(detect(p, settings), settings) : undefined
          distances = new Float64Array(rows * w)
          const pixels = p.data
          let last = -1,
            value = 0
          for (let j = 0; j < rows; j++)
            for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
              const py = j + y - top,
                index = py * w + x,
                i = 4 * index
              const packed =
                pixels[i]! * 16777216 +
                pixels[i + 1]! * 65536 +
                pixels[i + 2]! * 256 +
                pixels[i + 3]!
              if (o.noise !== 'lpOff') {
                const a = Math.max(0, x - 1),
                  b = Math.max(0, py - 1)
                value = test(
                  ...sampleColor(p, o.noise, {
                    x: a,
                    y: b,
                    width: Math.min(x + 2, w) - a,
                    height: Math.min(py + 2, p.height) - b,
                  }),
                )
              } else if (packed !== last) {
                last = packed
                value = test(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, pixels[i + 3]!)
              }
              const strength =
                o.method === 'mgCanny' && !edge?.canny[index] ? 0 : (edge?.ridge[index] ?? 0)
              distances[j * w + x] =
                strength > 0 && strength >= o.threshold
                  ? o.soft
                    ? value + strength * o.weight
                    : -1
                  : value
            }
          scores.set(k, distances, distances.byteLength)
        }
        for (let j = 0; j < rows; j++)
          for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
            const d = distances[j * w + x]!
            data[(j + y) * w + x] = d < 0 ? 3 : matches(d) ? (local ? 1 : 255) : 0
          }
        progress((0.8 * (band + 1)) / count)
        if (performance.now() > yieldAt) {
          await pause()
          yieldAt = performance.now() + 18
        }
      }
      signal.throwIfAborted()
      const before = performance.now()
      if (local) {
        if (kind === 'wand' && data[seed.y * w + seed.x] === 3) {
          const p = await read({ x: seed.x, y: seed.y, width: 1, height: 1 })
          if (matches(test(...sampleColor(p, 'cwMean')))) data[seed.y * w + seed.x] = 1
        }
        scanline(
          data,
          w,
          o.diagonal,
          kind === 'cwGrow' ? old! : kind === 'cwBackground' ? 'border' : seed.y * w + seed.x,
        )
      }
      fill = performance.now() - before
      progress(0.9)
      await pause()
      signal.throwIfAborted()
      const t = performance.now()
      previous = { key, mask: maskOf(doc, cleanup(data, w, o.gaps, o.clean), o.aa) }
      maskMs = performance.now() - t
    }
    const raw = feather(previous.mask, o.radius)
    const mask = combine(
      old,
      kind === 'cwBackground' && o.invert ? invert(raw) : raw,
      kind === 'cwGrow' || kind === 'cwSimilar' ? 'add' : o.mode,
    )
    progress(1)
    return {
      mask,
      samples,
      stats: {
        ms: performance.now() - start,
        fill,
        maskMs,
        hits: sources.hits + scores.hits - hits,
        bytes: sources.bytes + scores.bytes + previous.mask.bytes,
      },
    }
  }
}
