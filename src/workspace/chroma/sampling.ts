import type { Tab } from '../../stores/workspace'
import { screenToDocument } from '../../engines/render/coordinates'
import type { Point } from '../../core/types/geometry'
import { measure } from '../../core/chroma/sample'
import type { Config } from '../../core/chroma/config'
export function pointAt(tab: Tab, e: PointerEvent) {
  const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas')
  if (!canvas) return
  const r = canvas.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom)
    return
  const p = screenToDocument(
    { x: e.clientX, y: e.clientY },
    r,
    tab.doc,
    { width: r.width, height: r.height },
    tab.view,
  )
  if (p.x >= 0 && p.y >= 0 && p.x < tab.doc.width && p.y < tab.doc.height)
    return { x: Math.floor(p.x), y: Math.floor(p.y) }
}
export function safeMeasure(d: Tab['doc'], p: Point, o: Config) {
  try {
    return measure(d, p, o)
  } catch {
    return undefined
  }
}
