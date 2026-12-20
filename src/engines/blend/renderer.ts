import type { Bounds } from '../../core/types/geometry'
import { blendRegistry, nativeMode, type BlendMode } from '../../core/layer/blend'
import type { Layer } from '../../core/layer/model'
import { active, seedFor } from './settings'
import { compositePixels, type PixelPlan, type Mapping } from './math'
type Context = CanvasRenderingContext2D
export type Route = 'Native' | 'Software' | 'Accelerated'
// Any optional backend must write a complete straight sRGB tile or decline it.
export type TileBackend = {
  name: string
  supports: (plan: PixelPlan) => boolean
  compute: (
    back: Uint8ClampedArray,
    source: Uint8ClampedArray,
    w: number,
    plan: PixelPlan,
    inverse: Mapping,
  ) => Uint8ClampedArray | undefined
  dispose: () => void
}
let backend: TileBackend | undefined
export function installBackend(next?: TileBackend) {
  backend?.dispose()
  backend = next
  releaseBlends()
}
export const blendStats = {
  forced: false,
  cache: true,
  route: 'Native' as Route,
  hits: 0,
  misses: 0,
  bytes: 0,
  peak: 0,
  scratch: 0,
  lastMs: 0,
  rangeMs: 0,
  previewMs: 0,
  tiles: 0,
  skipped: 0,
  invalid: 0,
  fallbacks: 0,
}
const probes = new Map<BlendMode, number>()
export function surface(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) throw Error('canvasError')
  return g
}
// Use the actual canvas operation with opaque, transparent and translucent swatches.
export function nativeError(mode: BlendMode) {
  const op = nativeMode(mode)
  if (!op) return Infinity
  if (probes.has(mode)) return probes.get(mode)!
  const g = surface(1, 1),
    s = surface(1, 1)
  let err = 0
  try {
    for (const pair of [
      [64, 128, 192, 255, 128, 64, 32, 255],
      [255, 0, 0, 255, 0, 255, 0, 255],
      [0, 0, 0, 0, 200, 100, 50, 128],
      [50, 130, 218, 128, 210, 32, 88, 128],
      [255, 0, 127, 255, 0, 255, 128, 255],
      [122, 120, 123, 255, 50, 50, 50, 255],
      [25, 90, 50, 255, 61, 210, 248, 255],
    ]) {
      g.putImageData(new ImageData(new Uint8ClampedArray(pair.slice(0, 4)), 1), 0, 0)
      s.putImageData(new ImageData(new Uint8ClampedArray(pair.slice(4)), 1), 0, 0)
      const expected = g.getImageData(0, 0, 1, 1)
      compositePixels(expected.data, s.getImageData(0, 0, 1, 1).data, 1, {
        mode,
        opacity: 1,
        seed: 0,
      })
      g.globalCompositeOperation = op
      if (g.globalCompositeOperation !== op) {
        err = Infinity
        break
      }
      g.drawImage(s.canvas, 0, 0)
      const actual = g.getImageData(0, 0, 1, 1).data
      expected.data.forEach((v, k) => {
        err = Math.max(err, Math.abs(actual[k]! - v))
      })
    }
  } catch {
    err = Infinity
  } finally {
    g.canvas.width = s.canvas.width = 0
  }
  probes.set(mode, err)
  return err
}
export const nativeCount = () => blendRegistry.filter((v) => nativeError(v.id) <= 2).length
export function operation(l: Layer) {
  if (l.blendView || active(l.blending) || blendStats.forced || nativeError(l.blendMode) > 2) return
  return nativeMode(l.blendMode)
}
type Tile = { back: Uint8ClampedArray; source: Uint8ClampedArray; result: ImageData; bytes: number }
const recent = new Map<string, Tile>(),
  budget = 24 * 1024 ** 2
export function releaseBlends() {
  recent.clear()
  blendStats.bytes = 0
}
function equal(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  if (a.length !== b.length) return false
  const x = new Uint32Array(a.buffer, a.byteOffset, a.length / 4),
    y = new Uint32Array(b.buffer, b.byteOffset, b.length / 4)
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false
  return true
}
function remember(key: string, t: Tile) {
  while (recent.size && (blendStats.bytes + t.bytes > budget || recent.size >= 128)) {
    const k = recent.keys().next().value!
    blendStats.bytes -= recent.get(k)!.bytes
    recent.delete(k)
  }
  recent.set(key, t)
  blendStats.bytes += t.bytes
  blendStats.peak = Math.max(blendStats.peak, blendStats.bytes)
}
function compute(
  back: ImageData,
  source: ImageData,
  key: string,
  plan: PixelPlan,
  m: Mapping,
  condition?: ImageData,
) {
  const cache = blendStats.cache && !blendStats.forced && !plan.view && !condition
  const prev = cache ? recent.get(key) : undefined
  if (prev) {
    recent.delete(key)
    blendStats.bytes -= prev.bytes
    if (equal(back.data, prev.back) && equal(source.data, prev.source)) {
      remember(key, prev)
      blendStats.hits++
      return prev.result
    }
  }
  blendStats.misses++
  const original = cache ? back.data.slice() : undefined
  const start = performance.now()
  let done = false
  if (!blendStats.forced && backend && !condition) {
    try {
      if (backend.supports(plan)) {
        const output = backend.compute(back.data.slice(), source.data.slice(), back.width, plan, m)
        if (output && output.length === back.data.length) {
          back.data.set(output)
          done = true
          blendStats.route = 'Accelerated'
        }
      }
    } catch {
      blendStats.fallbacks++
      installBackend()
    }
  }
  if (!done) compositePixels(back.data, source.data, back.width, plan, m, condition?.data)
  if (plan.settings?.enabled || plan.view) blendStats.rangeMs = performance.now() - start
  if (original)
    remember(key, {
      result: back,
      back: original,
      source: source.data,
      bytes: original.byteLength * 3,
    })
  return back
}
export function software(
  out: Context,
  l: Layer,
  id: string,
  paint: (ctx: Context) => void,
  show: (g: Context) => void,
  probe?: (ctx: Context) => void,
  visual?: Bounds,
) {
  const start = performance.now(),
    m = out.getTransform()
  const plan: PixelPlan = {
    mode: l.blendMode,
    opacity: l.opacity * l.fillOpacity,
    seed: l.blending?.seed ?? seedFor(l.id),
    settings: l.blending,
    view: l.blendView,
  }
  const key = JSON.stringify([id, l.id, plan, m.a, m.b, m.c, m.d, m.e, m.f])
  blendStats.route = 'Software'
  out.save()
  try {
    out.resetTransform()
    out.globalAlpha = 1
    out.globalCompositeOperation = 'copy'
    // Work only on intersecting blocks, keeping the global tile grid for cache keys and noise.
    const cull = visual && !plan.view && !m.b && !m.c && m.a > 0 && m.d > 0 ? visual : undefined
    const first = (v: number) => Math.max(0, Math.floor((v - 3) / 512) * 512)
    const top = cull ? first(m.d * cull.y + m.f) : 0
    const left = cull ? first(m.a * cull.x + m.e) : 0
    const right = cull
      ? Math.min(out.canvas.width, m.a * (cull.x + cull.width) + m.e + 3)
      : out.canvas.width
    const bottom = cull
      ? Math.min(out.canvas.height, m.d * (cull.y + cull.height) + m.f + 3)
      : out.canvas.height
    for (let y = top; y < bottom; y += 512)
      for (let x = left; x < right; x += 512) {
        const w = Math.min(512, out.canvas.width - x),
          h = Math.min(512, out.canvas.height - y)
        const work = surface(w, h)
        try {
          work.imageSmoothingEnabled = out.imageSmoothingEnabled
          work.imageSmoothingQuality = out.imageSmoothingQuality
          work.setTransform(m.a, m.b, m.c, m.d, m.e - x, m.f - y)
          paint(work)
          const source = work.getImageData(0, 0, w, h)
          if (work.isContextLost?.() || out.isContextLost?.()) throw Error('canvasError')
          if (!plan.view) {
            let i = 3
            while (i < source.data.length && !source.data[i]) i += 4
            if (i >= source.data.length) {
              blendStats.skipped++
              continue
            }
          }
          let condition: ImageData | undefined
          if (probe) {
            work.save()
            work.resetTransform()
            work.clearRect(0, 0, w, h)
            work.restore()
            probe(work)
            condition = work.getImageData(0, 0, w, h)
          }
          const back = out.getImageData(x, y, w, h)
          const result = compute(
            back,
            source,
            key + '/' + [x, y, w, h].join('/'),
            plan,
            work.getTransform().inverse(),
            condition,
          )
          work.putImageData(result, 0, 0)
          blendStats.scratch = Math.max(blendStats.scratch, w * h * 16)
          blendStats.tiles++
          if (plan.view) show(work)
          // putImageData ignores the document's clip. Copy through a clipped device rect instead.
          out.save()
          out.beginPath()
          out.rect(x, y, w, h)
          out.clip()
          out.drawImage(work.canvas, x, y)
          out.restore()
        } finally {
          work.canvas.width = 0
        }
      }
  } finally {
    out.restore()
    blendStats.lastMs = performance.now() - start
    if (plan.view) blendStats.previewMs = blendStats.lastMs
  }
}
