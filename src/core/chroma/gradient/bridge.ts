import { type Color, coords, color } from '../math'
import { distance } from '../mix'
import { sampler } from './curve'
import { create, type Definition } from './model'
import type { Point } from '../../types/geometry'
export const orders = ['Original', 'Reverse', 'Lightness', 'Hue', 'Weight'] as const
type Row = { color: Color; weight: number; role: string }
export function fromRows(name: string, rows: Row[], method: (typeof orders)[number] = 'Original') {
  const a = structuredClone(rows.slice(0, 256))
  if (!a.length) throw Error('empty')
  if (a.length === 1) a.push(a[0]!)
  if (method === 'Reverse') a.reverse()
  if (method === 'Hue' || method === 'Lightness') {
    const k = method === 'Hue' ? 2 : 0
    a.sort((x, y) => coords(x.color, 'oklch')[k] - coords(y.color, 'oklch')[k])
  }
  const g = create(
    name,
    a.map((p) => p.color),
  )
  const total = a.reduce((v, p) => v + p.weight, 0)
  let sum = 0
  g.colorStops.forEach((s, i) => {
    const p = a[i]!
    if (method === 'Weight' && total && i > 0 && i < a.length - 1)
      s.position = (sum + p.weight / 2) / total
    s.role = p.role
    sum += p.weight
  })
  g.origin = 'Colors · ' + method
  return g
}
export const paths = ['Horizontal', 'Vertical', 'Diagonal', 'Custom', 'Circle'] as const
export function line(
  data: ImageData,
  route: (typeof paths)[number],
  g: Definition,
  tolerance: number,
) {
  const colors = Array.from({ length: 256 }, (_, i) => {
    const t = i / 255,
      a = g.start,
      b = g.end
    const p: Point =
      route === 'Circle'
        ? { x: 0.5 + 0.45 * Math.cos(t * 2 * Math.PI), y: 0.5 + 0.45 * Math.sin(t * 2 * Math.PI) }
        : route === 'Custom'
          ? { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
          : { x: route === 'Vertical' ? 0.5 : t, y: route === 'Horizontal' ? 0.5 : t }
    const coord = (x: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(x * n)))
    const j = 4 * (coord(p.x, data.width) + coord(p.y, data.height) * data.width),
      d = data.data
    return color([d[j]! / 255, d[j + 1]! / 255, d[j + 2]! / 255], d[j + 3]! / 255)
  })
  const full = create(route, colors),
    keep = new Set([0, 255])
  let worst = Infinity,
    out = full
  while (keep.size <= 256) {
    out = {
      ...full,
      origin: 'Image · ' + route,
      colorStops: full.colorStops.filter((_, i) => keep.has(i)),
    }
    const get = sampler(out)
    let index = -1
    worst = 0
    colors.forEach((c, i) => {
      const v = get(i / 255),
        err = Math.hypot(distance(c, v, 'ok'), c.a - v.a)
      if (!keep.has(i) && err > worst) {
        worst = err
        index = i
      }
    })
    if (worst <= tolerance || index < 0) break
    keep.add(index)
  }
  return { g: out, worst }
}
