import type { Tab } from '../../stores/workspace'
import type { Point } from '../../core/types/geometry'
import { bounds, add, pt, type Quad } from '../../engines/transform/matrix'
import { settings } from '../../stores/precision'
import { snapBox } from '../../engines/precision/snap'
import { available } from '../../engines/precision/model'
import { layerBounds } from '../../engines/render/regions'
export function snapDelta(t: Tab, q: Quad, d: Point) {
  const f = settings().prefs
  if (!f.snap) return d
  const b = bounds(q.map((p) => add(p, d))),
    doc = t.doc,
    z = t.view.zoom
  const hit = snapBox(b, doc, available(doc), z, f)
  if (hit) return add(d, hit.delta)
  const boxes = doc.layers
    .filter((l) => l.id !== doc.activeLayerId && l.visible && l.type !== 'group')
    .map(layerBounds)
  if (f.snapDocument) boxes.push({ x: 0, y: 0, width: doc.width, height: doc.height })
  function axis(k: 'x' | 'y', dim: 'width' | 'height') {
    let delta = 0,
      limit = f.tolerance / z
    for (const a of boxes)
      for (const src of [0, 0.5, 1])
        for (const dst of [0, 0.5, 1]) {
          const diff = a[k] + a[dim] * dst - b[k] - b[dim] * src
          if (Math.abs(diff) <= limit) {
            limit = Math.abs(diff)
            delta = diff
          }
        }
    return d[k] + delta
  }
  return pt(axis('x', 'width'), axis('y', 'height'))
}
