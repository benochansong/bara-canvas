import type { Size } from '../../core/types/geometry'
import { pause, type Execute } from '../color/tasks'
import { Sources } from '../color/cache'
import type { RGBA } from '../color/space'
import { at, build, combine, tile, type Mask } from '../selection/mask'
import { feather } from '../selection/filters'
import { type Options, type Swatch, keying } from './settings'
import { classifier, color, distance, spatial, radius, type Color } from './membership'
import {
  distribution,
  observe,
  palette,
  spill,
  type Distribution,
  type Chip,
  type Histogram,
} from './analysis'
export type Query = {
  doc: Size
  source: string
  o: Options
  samples: Swatch[]
  old?: Mask
  scale: number
  preview?: boolean
  stripe?: number
}
export type Preview = {
  rgba: Uint8ClampedArray
  mask: Uint8Array
  match: Uint8Array
  influence: Uint8Array
  spill?: Uint8Array
}
export type Result = {
  mask: Mask
  scale: number
  preview?: Preview
  bins: Histogram
  palette: Chip[]
  visible: number
  sumAlpha: number
  stats: {
    ms: number
    palette: number
    histogram: number
    conversion: number
    distanceHits: number
    entries: number
    cache: number
    buffers: number
  }
}
type Entry = { c: Color; distances: Map<string, number> }
const now = () => performance.now()
export function createRange(): Execute<Query, Result> {
  const images = new Sources()
  const colors = new Map<number, Entry>()
  let metric = '',
    previous: { key: string; data: Distribution } | undefined
  return async (q, source, progress, signal) => {
    const start = now(),
      { doc, scale, o } = q
    const width = Math.ceil(doc.width / scale),
      height = Math.ceil(doc.height / scale),
      n = width * height
    const key = q.source + '@' + scale
    const read = images.reader(source, key)
    const data = new Uint8Array(n)
    const preview: Preview | undefined = q.preview
      ? {
          rgba: new Uint8ClampedArray(4 * n),
          mask: new Uint8Array(n),
          match: new Uint8Array(n),
          influence: new Uint8Array(n),
        }
      : undefined
    const fresh = key !== previous?.key,
      dist = fresh ? distribution() : previous!.data
    const classify = classifier(o, q.samples, doc)
    const refs = classify.list.map((s) => ({ k: s.rgba.slice(0, 3).join(), p: color(s.rgba) }))
    const id = [o.space, ...o.weights].join()
    if (metric !== id) {
      colors.clear()
      metric = id
    }
    type Point = ReturnType<typeof classify.prepare> & { c: Color }
    const ready = new Map<number, Point>()
    let hits = 0,
      conversion = 0,
      histogram = 0
    // Once the exact colour dictionary is full, evaluate further misses
    // directly. High-entropy photographs must not churn millions of Maps.
    const scratch = new Float64Array(refs.length)
    const scratchWeights = new Float64Array(refs.length)
    const prepare = (rgba: RGBA) => {
      const [r, g, b, a] = rgba,
        k = ((r * 256 + g) * 256 + b) * 256 + a
      let p = ready.get(k)
      if (p) return p
      if (ready.size >= 8192) {
        const c = color(rgba)
        for (let j = 0; j < refs.length; j++) scratch[j] = distance(c, refs[j]!.p, o)
        return { c, ...classify.prepare(c, a, scratch, scratchWeights) }
      }
      let v = colors.get(k)
      if (!v) {
        const t = now()
        v = { c: color(rgba), distances: new Map() }
        conversion += now() - t
        if (colors.size >= 8192) colors.clear()
        colors.set(k, v)
      }
      const values = scratch
      for (let j = 0; j < refs.length; j++) {
        const ref = refs[j]!
        let d = v.distances.get(ref.k)
        if (d === undefined) {
          d = distance(v.c, ref.p, o)
          if (v.distances.size >= 64) v.distances.clear()
          v.distances.set(ref.k, d)
        } else hits++
        values[j] = d
      }
      p = { c: v.c, ...classify.prepare(v.c, a, values) }
      ready.set(k, p)
      return p
    }
    const budget = typeof document === 'undefined' ? 524288 : 32768
    const step = q.stripe ?? Math.max(1, Math.min(256, Math.floor(budget / width)))
    const reach = radius(o, doc)
    for (let y = 0; y < height; y += step) {
      signal.throwIfAborted()
      const h = Math.min(step, height - y),
        p = await read({ x: 0, y, width, height: h })
      signal.throwIfAborted()
      const packed = new Uint32Array(p.data.buffer, p.data.byteOffset, width * h)
      if (preview) preview.rgba.set(p.data, 4 * y * width)
      for (let i = 0; i < packed.length;) {
        const row = Math.floor(i / width),
          offset = i + width * y,
          j = i * 4
        const entry = prepare([p.data[j]!, p.data[j + 1]!, p.data[j + 2]!, p.data[j + 3]!])
        const end = (row + 1) * width
        let next = i + 1
        while (next < end && packed[next] === packed[i]) next++
        const sy = Math.min(doc.height - 1, (row + y) * scale + (scale >> 1)),
          sx = Math.min(doc.width - 1, (i % width) * scale + (scale >> 1))
        if (fresh) {
          const t = now()
          observe(dist, entry.c, sx, sy, next - i)
          histogram += now() - t
        }
        if (preview) preview.match.fill(Math.round(entry.match * 255), offset, offset + next - i)
        if (!o.localized || !classify.list.length) {
          const value = Math.round(entry.match * 255)
          data.fill(o.invert ? 255 - value : value, offset, offset + next - i)
        } else {
          for (let k = i; k < next; k++) {
            const x = Math.min(doc.width - 1, (k % width) * scale + (scale >> 1))
            const value = Math.round(255 * classify.score(entry, x, sy))
            data[k + y * width] = o.invert ? 255 - value : value
            if (preview) {
              let influence = 0
              for (const s of classify.list)
                if (!s.exclude) influence = Math.max(influence, spatial(o, reach, s, x, sy))
              preview.influence[k + y * width] = Math.round(255 * influence)
            }
          }
        }
        i = next
      }
      progress((0.9 * (y + h)) / height)
      if (y + h < height && typeof document !== 'undefined') await pause()
    }
    signal.throwIfAborted()
    previous = { key, data: dist }
    const before = now(),
      chips = palette(dist, o.count),
      paletteTime = now() - before
    const raw = build({ width, height }, 0, (_, x, y, w, h) =>
      tile(x, y, w, h, (u, v) => data[v * width + u]!),
    )
    const softened = o.feather ? feather(raw, o.feather / scale) : raw
    const old =
      q.old && scale > 1
        ? build(raw, 0, (_, x, y, w, h) =>
            tile(x, y, w, h, (u, v) =>
              at(
                q.old!,
                Math.min(doc.width - 1, u * scale + (scale >> 1)),
                Math.min(doc.height - 1, v * scale + (scale >> 1)),
              ),
            ),
          )
        : q.old
    const mask = combine(old, softened, o.operation)
    if (preview) {
      if (!o.localized) preview.influence.fill(255)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) preview.mask[y * width + x] = at(mask, x, y)
      if (keying(o.mode))
        preview.spill = spill(preview.rgba, preview.mask, width, {
          channel: o.mode === 'crBlue' ? 'blue' : 'green',
          threshold: o.spill,
          strength: 1,
        })
    }
    return {
      scale,
      mask,
      preview,
      bins: dist.bins,
      palette: chips,
      visible: dist.visible,
      sumAlpha: dist.sumAlpha,
      stats: {
        ms: now() - start,
        palette: paletteTime,
        histogram,
        conversion,
        distanceHits: hits,
        entries: colors.size,
        cache: images.bytes,
        buffers:
          images.bytes +
          data.byteLength +
          raw.bytes +
          (mask === raw ? 0 : mask.bytes) +
          (preview ? 7 * n : 0),
      },
    }
  }
}
