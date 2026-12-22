import type { Point, Size } from '../../core/types/geometry'
import { adapter, coverage, type AlphaMask } from '../clipboard/mask'
import { identity } from '../transform/matrix'
import { clamp } from '../adjust/curves'
import { build, tile, at, type Mask } from '../selection/mask'
import { createVector, shape, path, duplicateVector, mapPath, type Vector } from '../vector/model'
import type { Layer } from '../../core/layer/model'
export const localMask = (m: Mask): AlphaMask => ({
  ...adapter(m)!,
  enabled: true,
  linked: true,
  id: crypto.randomUUID(),
  transform: identity,
})
export function brush(
  size: Size,
  m: AlphaMask | undefined,
  a: Point,
  b: Point,
  r: number,
  value: number,
  gradient = false,
) {
  const mask = m ?? localMask(build(size, 255)),
    old = mask.pixels
  const local =
    old &&
    mask.transform.every((n, i) => n === identity[i]) &&
    old.width === size.width &&
    old.height === size.height
  const read = coverage({ ...mask, feather: 0, density: 1, inverted: false }),
    base = local ? old.base : 255
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = Math.max(0.0001, dx * dx + dy * dy),
    ink = mask.inverted ? 255 - value : value
  const pixels = build(size, base, (i, x, y, w, h) => {
    if (
      local &&
      !gradient &&
      (x > Math.max(a.x, b.x) + r ||
        y > Math.max(a.y, b.y) + r ||
        x + w < Math.min(a.x, b.x) - r ||
        y + h < Math.min(a.y, b.y) - r)
    )
      return old.tiles[i]
    return tile(x, y, w, h, (u, v) => {
      const t = clamp(((u + 0.5 - a.x) * dx + (v + 0.5 - a.y) * dy) / length, 0, 1)
      if (gradient) return Math.round((1 - t) * (255 - ink) + t * ink)
      const distance = Math.hypot(u + 0.5 - a.x - t * dx, v + 0.5 - a.y - t * dy)
      const strength = clamp(r + 0.5 - distance, 0, 1)
      const color = local ? at(old, u, v) : 255 * read(u + 0.5, v + 0.5)
      return Math.round(color + strength * (ink - color))
    })
  })
  return { ...mask, pixels, width: size.width, height: size.height, transform: identity }
}
export function vector(l: Layer, ellipse: boolean) {
  const v = createVector(
    l,
    path('Filter', [
      shape(
        { x: l.width * 0.18, y: l.height * 0.18, width: l.width * 0.64, height: l.height * 0.64 },
        ellipse,
      ),
    ]),
  )
  return { ...v, transform: identity, initial: identity }
}
export function localVector(v: Vector) {
  const next = duplicateVector(v)
  return {
    ...next,
    linked: true,
    transform: identity,
    initial: identity,
    path: mapPath(next.path, next.transform),
  }
}
