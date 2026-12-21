import type { Bounds, Point } from '../../core/types/geometry'
import { pt, add, sub, angle, rect } from '../transform/matrix'
import { indexed, type Precision } from './model'
import { nearest, dist, intersection } from './math'
import { basis, baseline, polarPoint, polarStep, spacing, type Sheet } from './grid'
export const initial = {
  rulers: false,
  guides: true,
  lock: false,
  grid: false,
  pixels: false,
  auto: true,
  pixelZoom: 800,
  extras: true,
  marks: true,
  snap: true,
  snapGuide: true,
  snapGrid: true,
  snapDocument: true,
  snapPixel: false,
  tolerance: 6,
  guideAlpha: 1,
  pixelColor: '#aebdd4',
  pixelOpacity: 0.25,
  navGrid: false,
  navGuides: false,
}
export type Prefs = typeof initial
type Hit = {
  point: Point
  kind: 'guide' | 'grid' | 'pixel' | 'document'
  guide?: string
  cross?: boolean
  distance: number
}
export function gridPoints(p: Point, d: Sheet, g: Precision['grid']) {
  if (g.type === 'perspective') return []
  if (g.type === 'polar') {
    const step = polarStep(g),
      r = Math.min(g.rings, Math.round(dist(p, g.origin) / spacing(g, d).x))
    const a = (angle(sub(p, g.origin)) - g.start) * Math.sign(step)
    const i = Math.min(g.rays, Math.round((((a % 360) + 360) % 360) / Math.abs(step)))
    return step ? [polarPoint(g, d, i, r), polarPoint(g, d, 0, r)] : []
  }
  const m = basis(g, d),
    q = m.local(p),
    x = Math.round(q.x),
    y = Math.round(q.y)
  const row = nearest(p, { point: m.at(0, y), angle: angle(m.u) })
  if (baseline(g)) return [row]
  if (g.type === 'dot') return [m.at(x, y)]
  const out = [m.at(x, y), row, nearest(p, { point: m.at(x, 0), angle: angle(m.v) })]
  if (g.type === 'isometric' && g.vertical)
    out.push(nearest(p, { point: m.at(Math.round(q.x - q.y), 0), angle: g.rotate + 90 }))
  return out
}
export function resolve(
  p: Point,
  d: Sheet,
  s: Precision,
  z: number,
  f: Prefs,
  skip: string[] = [],
): Hit | undefined {
  if (!f.snap) return
  // Include exact CSS-pixel boundaries after projection and subtraction.
  const radius = f.tolerance / z + 8 * Number.EPSILON * Math.max(1, Math.abs(p.x), Math.abs(p.y))
  const hits: Hit[] = []
  const tryHit = (q: Point, kind: Hit['kind'], guide?: string) => {
    const distance = dist(p, q)
    if (distance <= radius) hits.push({ point: q, kind, distance, guide })
  }
  if (f.snapGuide && f.guides && f.extras) {
    const nearby = []
    for (const g of indexed(s)) {
      if (!g.visible || skip.includes(g.id)) continue
      const n = nearest(p, g)
      if (dist(p, n) <= radius) nearby.push({ g, n })
    }
    nearby.sort((a, b) => dist(a.n, p) - dist(b.n, p))
    const first = nearby[0]
    if (first) {
      for (const other of nearby.slice(1, 16)) {
        const q = intersection(first.g, other.g)
        if (q && dist(q, p) <= radius)
          return { point: q, kind: 'guide', cross: true, guide: first.g.id, distance: dist(q, p) }
      }
      tryHit(first.n, 'guide', first.g.id)
    }
  }
  if (f.snapGrid && f.grid && f.extras) {
    const [cross, ...others] = gridPoints(p, d, s.grid)
    if (cross && dist(cross, p) <= radius) tryHit(cross, 'grid')
    else for (const q of others) tryHit(q, 'grid')
  }
  if (f.snapDocument) {
    const axis = (v: number, n: number) =>
      [0, n / 2, n].reduce((a, b) => (Math.abs(a - v) < Math.abs(b - v) ? a : b))
    const x = axis(p.x, d.width),
      y = axis(p.y, d.height)
    if (dist(p, pt(x, y)) <= radius) tryHit(pt(x, y), 'document')
    else {
      tryHit(pt(x, p.y), 'document')
      tryHit(pt(p.x, y), 'document')
    }
  }
  if (!hits.length && f.snapPixel) tryHit(pt(Math.round(p.x), Math.round(p.y)), 'pixel')
  return hits.sort((a, b) => a.distance - b.distance)[0]
}
export function snapBox(b: Bounds, d: Sheet, s: Precision, z: number, f: Prefs) {
  const points = [...rect(b, b), add(b, pt(b.width / 2, b.height / 2))]
  const candidates = points
    .map((p) => ({ p, hit: resolve(p, d, s, z, { ...f, snapDocument: false }) }))
    .filter((v) => v.hit)
    .sort(
      (a, b) =>
        Number(!!b.hit!.cross) - Number(!!a.hit!.cross) || a.hit!.distance - b.hit!.distance,
    )
  const best = candidates[0]
  if (best?.hit) return { delta: sub(best.hit.point, best.p), guides: best.hit.point }
}
