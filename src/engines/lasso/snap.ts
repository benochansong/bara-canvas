import { snapPoint } from '../selection/input'
import { settings } from '../../stores/precision'
import { available } from '../precision/model'
import { dist, hit, constrain, type Node } from './path'
import type { Point } from '../../core/types/geometry'
import type { Tab } from '../../stores/workspace'
import type { Options } from './settings'

export function snap(t: Tab, p: Point, last: Node[], o: Options, angle: boolean, skip = false) {
  if (angle && last.length) return constrain(last.at(-1)!, p, o.angle)
  if (skip || !o.snap) return p
  const r = o.tolerance / t.view.zoom
  if (o.points) {
    const a = hit(last, p, r, false)
    if (a.point >= 0) return last[a.point]!
    if (a.edge >= 0) return a.q
    for (const path of t.doc.marquee?.paths ?? []) {
      const b = hit(path.points, p, r)
      if (b.point >= 0) return path.points[b.point]!
      if (b.edge >= 0) return b.q
    }
    for (const mark of available(t.doc).marks)
      for (const v of mark.points) if (dist(p, v) <= r) return v
  }
  if (o.snapPixel) return { x: Math.round(p.x), y: Math.round(p.y) }
  const f = {
    ...settings().prefs,
    snap: true,
    snapPixel: false,
    snapGuide: o.snapGuide,
    snapGrid: o.snapGrid,
    tolerance: o.tolerance,
  }
  return snapPoint(t, p, f, o.objects)
}
