import type { Size, Bounds } from '../../core/types/geometry'
import { combine, type Mask } from '../selection/mask'
import { initial } from '../magnetic/settings'
import { detect, luminance, type Pixels } from '../magnetic/edges'
import { lab } from '../color/space'
import { Sources } from '../color/cache'
import type { Read } from '../color/sample'
import { pause, type Execute } from '../color/tasks'
import { extract, models, costs, distance, type Features } from './features'
import { slic, regions, segment } from './graph'
import { area, seeds } from './brush'
import { grow, tidy, enhance, raster } from './refine'
import type { Options, Stroke } from './settings'
export type Query = {
  doc: Size
  source: string
  old?: Mask
  o: Options
  strokes: Stroke[]
  preview?: boolean
  refine?: boolean
}
export type Diagnostic = { box: Bounds; width: number; height: number; pixels: Uint8ClampedArray }
export type Result = {
  mask: Mask
  box: Bounds
  map?: Diagnostic
  stats: {
    scale: number
    ms: number
    features: number
    regions: number
    slic: number
    cut: number
    refine: number
    grow: number
    enhance: number
    bytes: number
    hits: number
    warm: boolean
  }
}
async function downsample(read: Read, b: Bounds, scale: number, signal: AbortSignal) {
  if (scale === 1) return read(b)
  const width = Math.ceil(b.width / scale),
    height = Math.ceil(b.height / scale),
    data = new Uint8ClampedArray(4 * width * height)
  const step = Math.max(1, Math.floor(196608 / b.width / scale))
  for (let v = 0; v < height; v += step) {
    signal.throwIfAborted()
    const p = await read({
      ...b,
      y: b.y + v * scale,
      height: Math.min(step * scale, b.height - v * scale),
    })
    for (let y = 0; y < p.height; y += scale)
      for (let x = 0; x < p.width; x += scale) {
        const i = 4 * ((v + y / scale) * width + x / scale),
          j =
            4 *
            (Math.min(y + (scale >> 1), p.height - 1) * p.width +
              Math.min(x + (scale >> 1), p.width - 1))
        data[i] = p.data[j]!
        data[i + 1] = p.data[j + 1]!
        data[i + 2] = p.data[j + 2]!
        data[i + 3] = p.data[j + 3]!
      }
    await pause()
  }
  return { data, width, height }
}
export function createQuick(): Execute<Query, Result> {
  const cache = new Sources()
  let last:
    | {
        key: string
        features: Features
        graph?: { id: string; s: ReturnType<typeof slic>; nodes: ReturnType<typeof regions> }
      }
    | undefined
  return async (q, source, progress, signal) => {
    const now = () => performance.now(),
      start = now(),
      { doc, o, strokes } = q
    const final = strokes.at(-1)
    if (!final) throw Error('selEmpty')
    const sign = final.mode === 'subtract' ? -1 : 1
    const box = area(doc, q.refine ? strokes : [final], o.range)
    const read = cache.reader(source, q.source)
    const graph = !q.preview && (o.quality === 'mgQuality' || o.strategy === 'qsGraph')
    const limit = q.preview ? 256 : graph ? 640 : o.quality === 'mgFast' ? 320 : 640
    let scale = 1
    while (Math.max(box.width, box.height) > limit * scale) scale *= 2
    const key = JSON.stringify([q.source, box, scale, o.window, o.quality])
    const warm = last?.key === key
    if (!last || !warm)
      last = { key, features: extract(await downsample(read, box, scale, signal), o) }
    const f = last.features
    const features = now() - start
    progress(0.2)
    const small = seeds(box, scale, strokes)
    // Evaluate actual seed colors even when a thin feature falls between reduced samples.
    let modelImage = f
    if (scale > 1) {
      const colors = f.colors.slice(),
        light = f.light.slice()
      modelImage = { ...f, colors, light }
      const positions = new Map<number, { x: number; y: number }>()
      for (const s of strokes)
        for (const p of s.points) {
          const x = Math.floor(p.x),
            y = Math.floor(p.y)
          if (x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height)
            positions.set(
              Math.floor((y - box.y) / scale) * f.width + Math.floor((x - box.x) / scale),
              { x, y },
            )
        }
      const list = [...positions.entries()]
      for (let j = 0; j < list.length; j += Math.max(1, Math.ceil(list.length / 24))) {
        const [i, p] = list[j]!
        const { data } = await read({ ...p, width: 1, height: 1 })
        const r = data[0]!,
          g = data[1]!,
          b = data[2]!,
          a = data[3]!
        colors.set([...lab(r, g, b), a / 255], 4 * i)
        light[i] = luminance(r, g, b) / 255
      }
    }
    // Historical colours would bridge disconnected holes during Add.
    const positives = strokes.length === 1 ? small : seeds(box, scale, [final])
    const good = models(modelImage, positives, sign),
      bad = models(modelImage, small, -sign)
    if (!good.length) throw Error('selEmpty')
    if (!bad.length) bad.push(...models(modelImage, small, -sign, true))
    const costsAt = costs(f, small, good, bad, o, sign, scale)
    const threshold = Math.max(0.005, o.threshold / 100)
    let group: Int32Array | undefined,
      clusters = 0,
      clusterTime = 0,
      cut = 0
    signal.throwIfAborted()
    if (graph) {
      const t = now(),
        id = [o.step, o.compact, o.iterations].join(':')
      if (last.graph?.id !== id) {
        const s = slic(f, o.step, o.compact, o.iterations)
        last.graph = { id, s, nodes: regions(f, s) }
      }
      clusterTime = now() - t
      const { s, nodes } = last.graph
      clusters = s.count
      const before = now()
      group = segment(s, nodes, costsAt, small, threshold, sign)
      cut = now() - before
    }
    let map: Diagnostic | undefined
    if (o.map !== 'lpOff') {
      const pixels = new Uint8ClampedArray(costsAt.length * 4)
      for (let i = 0; i < costsAt.length; i++) {
        const edge = o.map === 'mgPreview'
        pixels.set(
          edge
            ? [47, 209, 255, Math.round(230 * f.edge[i]!)]
            : [255, 140, 55, Math.max(0, 180 - 900 * Math.abs(costsAt[i]! - threshold))],
          4 * i,
        )
      }
      map = { box, pixels, width: f.width, height: f.height }
    }
    const accepted = (i: number) =>
      costsAt[i]! <= threshold * (group && group[i] !== -1 ? (group[i] ? 1.2 : 0.75) : 1)
    const lookup = (x: number, y: number) => Math.floor(y / scale) * f.width + Math.floor(x / scale)
    const field = scale === 1 ? small : seeds(box, 1, strokes)
    const data = new Uint8Array(field.length),
      w = box.width
    const t = now()
    if (scale === 1) {
      for (let i = 0; i < data.length; i++) data[i] = accepted(i) ? 1 : 0
    } else {
      const step = Math.max(12, Math.floor(131072 / w))
      for (let y = 0; y < box.height; y += step) {
        signal.throwIfAborted()
        const rows = Math.min(step, box.height - y),
          offset = y ? 1 : 0
        const pixels: Pixels = q.preview
          ? f
          : await read({
              ...box,
              y: box.y + y - offset,
              height: offset + Math.min(rows + 1, box.height - y),
            })
        const edge = o.edge && !q.preview ? detect(pixels, { ...initial, sigma: 0 }) : undefined
        let lastColor = -1,
          light = 0,
          l = 0,
          a = 0,
          b = 0
        for (let j = 0; j < rows; j++)
          for (let x = 0; x < w; x++) {
            const i = (j + y) * w + x,
              k = lookup(x, j + y),
              u = (j + offset) * w + x,
              h = 4 * u
            if (q.preview === true) {
              data[i] = Number(accepted(k))
              continue
            }
            const r = pixels.data[h]!,
              g = pixels.data[h + 1]!,
              v = pixels.data[h + 2]!,
              alpha = pixels.data[h + 3]! / 255
            const color = r * 65536 + g * 256 + v
            if (color !== lastColor) {
              lastColor = color
              ;[l, a, b] = lab(r, g, v)
              light = luminance(r, g, v) / 255
            }
            const p = distance(good, l, a, b, alpha, light, f.tex[k]!, o),
              d = distance(bad, l, a, b, alpha, light, f.tex[k]!, o)
            const barrier = (((edge?.magnitude[u] ?? 0) * o.edge) / 100) * Math.min(1, 3 * p)
            const detail = p + barrier + (Math.min(1, Math.max(0, p - d) * 4) * o.reject) / 100
            data[i] = Number(
              costsAt[k]! <= 1 &&
                detail <= threshold * (accepted(k) ? 1.2 : 0.6 + o.variation / 125),
            )
          }
        progress(0.25 + (0.55 * (y + rows)) / box.height)
        await pause()
      }
    }
    const refine = now() - t,
      t0 = now()
    grow(data, w, field, sign)
    const growth = now() - t0,
      beforeEnhance = now()
    signal.throwIfAborted()
    progress(0.85)
    if (!q.preview) {
      enhance(
        data,
        w,
        field,
        (i) => costsAt[lookup(i % w, Math.floor(i / w))]! / threshold,
        o.enhance,
      )
      tidy(data, w, field, sign, o)
    }
    const result = raster(doc, box, data, field, sign, o)
    const mask = combine(q.old, result, final.mode)
    const bytes =
      cache.bytes + field.byteLength + data.byteLength + costsAt.length * 46 + mask.bytes
    return {
      mask,
      box,
      map,
      stats: {
        scale,
        ms: now() - start,
        features,
        regions: clusters,
        slic: clusterTime,
        cut,
        refine,
        grow: growth,
        enhance: now() - beforeEnhance,
        bytes,
        hits: cache.hits,
        warm,
      },
    }
  }
}
