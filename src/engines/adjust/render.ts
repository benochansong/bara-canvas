import type { Layer } from '../../core/layer/model'
import type { Size } from '../../core/types/geometry'
import { requireLayer } from '../../core/layer/tree'
import { blend, noise, origin, type Mapping, type RGB } from '../blend/math'
import { evaluator, seedFor } from '../blend/settings'
import { surface } from '../blend/renderer'
import { applyMask, inDocument } from '../clipboard/mask'
import { applyVector } from '../vector/raster'
import { compile, lookup } from './color'
import type { Adjustment } from './model'
import { clamp } from './curves'

export type AdjustmentLayer = Extract<Layer, { type: 'adjustment' }>
export type Comparison = { axis: 'x' | 'y'; cut: number; before?: Adjustment }
const compiled = new WeakMap<
  Adjustment,
  { fn: ReturnType<typeof compile>; lut: ReturnType<typeof lookup> }
>()
function plan(value: Adjustment) {
  let hit = compiled.get(value)
  if (!hit) {
    hit = { fn: compile(value), lut: lookup(value) }
    compiled.set(value, hit)
  }
  return hit
}
// Straight RGB from ImageData. Never treat the adjusted colour as new coverage.
export function adjustPixels(
  data: Uint8ClampedArray,
  width: number,
  l: AdjustmentLayer,
  m: Mapping = origin,
  mask?: Uint8ClampedArray,
) {
  const strength = l.opacity * l.fillOpacity
  if (!l.visible || !strength) return
  const current = plan(l.adjustment),
    compare = l.compare,
    prior = compare?.before && plan(compare.before)
  const top = evaluator(l.blending, 'thisLayer'),
    bottom = evaluator(l.blending, 'underlying'),
    enabled = l.blending?.rgb
  if (
    current.lut &&
    !compare &&
    !mask &&
    !l.blending &&
    !l.blendView &&
    strength === 1 &&
    l.blendMode === 'normal'
  ) {
    const [r, g, b] = current.lut
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3]) {
        data[i] = r![data[i]!]!
        data[i + 1] = g![data[i + 1]!]!
        data[i + 2] = b![data[i + 2]!]!
      }
    return
  }
  const seed = l.blending?.seed ?? seedFor(l.id)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!
    if (!alpha) continue
    const u = ((i / 4) % width) + 0.5,
      v = Math.floor(i / 4 / width) + 0.5
    const x = m.a * u + m.c * v + m.e,
      y = m.b * u + m.d * v + m.f
    const effect = compare && (compare.axis === 'x' ? x : y) < compare.cut ? prior : current
    if (!effect) continue
    const r = data[i]!,
      g = data[i + 1]!,
      b = data[i + 2]!
    const c = effect.fn(r, g, b, Math.floor(x), Math.floor(y))
    const a = top ? top(...c) : 1,
      d = bottom ? 1 - alpha / 255 + (alpha / 255) * bottom(r, g, b) : 1
    if (l.blendView) {
      data[i] =
        data[i + 1] =
        data[i + 2] =
          255 * (l.blendView === 'sourceCoverage' ? a : l.blendView === 'backCoverage' ? d : a * d)
      continue
    }
    let weight = strength * (mask ? mask[i + 3]! / 255 : 1) * a * d
    if (l.blendMode === 'dissolve')
      weight = noise(Math.floor(x), Math.floor(y), seed) < weight ? 1 : 0
    if (!weight) continue
    const mixed =
      l.blendMode === 'normal' || l.blendMode === 'dissolve'
        ? c
        : blend(l.blendMode, [r / 255, g / 255, b / 255], c.map((n) => n / 255) as RGB).map((n) =>
            clamp(n * 255),
          )
    for (let k = 0; k < 3; k++)
      if (!enabled || enabled[k]) {
        const src = data[i + k]!
        data[i + k] = src + weight * (mixed[k]! - src)
      }
  }
}
export function drawAdjustment(out: CanvasRenderingContext2D, l: AdjustmentLayer, doc: Size) {
  if (!l.visible || !l.opacity || !l.fillOpacity) return
  const transform = out.getTransform(),
    vector = l.vectorMask?.enabled,
    raster = l.pasteMask?.enabled === false ? undefined : l.pasteMask
  for (let y = 0; y < out.canvas.height; y += 512)
    for (let x = 0; x < out.canvas.width; x += 512) {
      const w = Math.min(512, out.canvas.width - x),
        h = Math.min(512, out.canvas.height - y)
      const tile = out.getImageData(x, y, w, h)
      const m = transform.translate(0, 0)
      m.e -= x
      m.f -= y
      let coverage: Uint8ClampedArray | undefined
      if (vector || raster) {
        const plane = surface(w, h)
        try {
          plane.fillStyle = '#fff'
          plane.fillRect(0, 0, w, h)
          plane.setTransform(m)
          if (vector) applyVector(plane, l, doc)
          else if (raster) applyMask(plane, inDocument(l, raster))
          requireLayer(!plane.isContextLost?.(), 'canvasError')
          coverage = plane.getImageData(0, 0, w, h).data
        } finally {
          plane.canvas.width = 0
        }
      }
      adjustPixels(tile.data, w, l, m.inverse(), coverage)
      out.putImageData(tile, x, y)
    }
}
