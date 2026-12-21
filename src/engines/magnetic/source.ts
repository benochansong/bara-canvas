import { surface } from '../blend/renderer'
import { composite } from '../render/compositor'
import type { RasterDocument } from '../../core/document/model'
import type { Bounds } from '../../core/types/geometry'
import type { Tracking } from './settings'
import type { Pixels } from './edges'
import type { Tab } from '../../stores/workspace'

export function stamp(t: Tab) {
  const id = t.doc.activeLayerId,
    l = t.doc.layers.find((v) => v.id === id)
  return [t.session, t.doc.id, t.stateId, id, l?.resourceId, t.doc.marquee?.revision].join(':')
}
export function sample(doc: RasterDocument, o: Tracking, box: Bounds, scale: number): Pixels {
  const current = doc.layers.find((l) => l.id === doc.activeLayerId)
  if (!current) throw Error('mgSourceError')
  const group = current.type === 'group' ? current.id : current.parentId
  const id = o.source === 'mgGroup' ? group : o.source === 'mgAll' ? undefined : current.id
  const appearance = o.effects || o.source === 'mgRendered'
  const layers = appearance
    ? doc.layers
    : doc.layers.map((l) => ({
        ...l,
        effects: undefined,
        style: undefined,
        ...(l.id === id && o.source === 'mgLayer' ? { opacity: 1, fillOpacity: 1 } : {}),
      }))
  const single = id ? layers.find((l) => l.id === id) : undefined
  const g = surface(box.width, box.height)
  try {
    g.imageSmoothingEnabled = scale > 1
    g.setTransform(1 / scale, 0, 0, 1 / scale, -box.x, -box.y)
    composite(g, { ...doc, layers }, single, {
      x: box.x * scale,
      y: box.y * scale,
      width: box.width * scale,
      height: box.height * scale,
    })
    if (g.isContextLost?.()) throw Error('mgSourceError')
    const { data } = g.getImageData(0, 0, box.width, box.height)
    return { data, width: box.width, height: box.height }
  } finally {
    g.canvas.width = 0
  }
}
