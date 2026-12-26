import { render } from '../../core/chroma/grade/pipeline'
import { halo } from '../../core/chroma/grade/spatial'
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
  doc: Size = l,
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
  const grade =
    l.adjustment.kind === 'grade'
      ? render(data, l.adjustment, {
          a: m.a,
          b: m.b,
          c: m.c,
          d: m.d,
          e: m.e,
          f: m.f,
          width,
          height: data.length / width / 4,
          docWidth: doc.width,
          docHeight: doc.height,
        })
      : undefined
  if (
    grade &&
    !compare &&
    !mask &&
    !l.blending &&
    !l.blendView &&
    strength === 1 &&
    l.blendMode === 'normal'
  ) {
    data.set(grade)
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
    const c: RGB =
      grade && effect === current
        ? [grade[i]!, grade[i + 1]!, grade[i + 2]!]
        : effect.fn(r, g, b, Math.floor(x), Math.floor(y))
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
  const pad =
    l.adjustment.kind === 'grade' ? halo(l.adjustment, Math.hypot(transform.a, transform.b)) : 0
  // Retain at most one band of finished tiles until the next band has read its source halo.
  let pending: (() => void)[] = []
  for (let top = 0; top < out.canvas.height; top += 512) {
    const row: (() => void)[] = []
    for (let left = 0; left < out.canvas.width; left += 512) {
      const x = Math.max(0, left - pad),
        y = Math.max(0, top - pad)
      const w = Math.min(left + 512 + pad, out.canvas.width) - x,
        h = Math.min(top + 512 + pad, out.canvas.height) - y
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
      adjustPixels(tile.data, w, l, m.inverse(), coverage, doc)
      if (pad) row.push(() => out.putImageData(tile, x, y, left - x, top - y, 512, 512))
      else out.putImageData(tile, x, y)
    }
    for (const draw of pending) draw()
    pending = row
  }
  for (const draw of pending) draw()
}
