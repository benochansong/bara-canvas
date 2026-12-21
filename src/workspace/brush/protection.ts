import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { protection } from '../../engines/brush/background'
import { ink } from '../../stores/brush'
import type { Tab } from '../../stores/workspace'
import type { Drawing } from '../../engines/brush/drawing'
import type { Point } from '../../core/types/geometry'
import { documentToViewport } from '../../engines/render/coordinates'
import { useWorkspace } from '../../stores/workspace'
export function showProtection(el: HTMLElement, t: Tab, s: Drawing, p: Point) {
  const r = Math.min(128, Math.ceil(s.size / 2)),
    x = Math.max(0, Math.floor(p.x) - r),
    y = Math.max(0, Math.floor(p.y) - r)
  const width = Math.min(t.doc.width - x, Math.floor(p.x) + r + 1 - x),
    height = Math.min(t.doc.height - y, Math.floor(p.y) + r + 1 - y)
  if (width <= 0 || height <= 0) return
  const view = sample(
    t.doc,
    { ...initial, source: 'mgLayer', effects: false },
    { x, y, width, height },
    1,
  )
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')!,
    im = ctx.createImageData(width, height),
    protectedBy = protection(s, ink())
  for (let i = 0; i < im.data.length; i += 4) {
    const d = view.data
    im.data[i + 1] = 245
    im.data[i + 2] = 210
    im.data[i + 3] = 170 * protectedBy(d[i]!, d[i + 1]!, d[i + 2]!, d[i + 3]!)
  }
  ctx.putImageData(im, 0, 0)
  const v = documentToViewport({ x, y }, t.doc, useWorkspace.getState().area, t.view)
  Object.assign(el.style, {
    left: v.x + 'px',
    top: v.y + 'px',
    width: width * t.view.zoom + 'px',
    height: height * t.view.zoom + 'px',
    backgroundImage: 'url(' + c.toDataURL() + ')',
  })
  el.hidden = false
}
