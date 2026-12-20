import type { Size, Point } from '../../core/types/geometry'

// Pan is the offset of the document center from the viewport center, in CSS pixels.
export interface View {
  zoom: number
  pan: Point
  autoFit: boolean
}
export const MIN_ZOOM = 0.01
export const MAX_ZOOM = 64
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
export const centered = (zoom = 1, autoFit = false): View => ({
  zoom: clampZoom(zoom),
  pan: { x: 0, y: 0 },
  autoFit,
})
export const center = ({ width, height }: Size): Point => ({ x: width / 2, y: height / 2 })
export const fit = (doc: Size, area: Size, padding = 40) =>
  centered(
    Math.min((area.width - 2 * padding) / doc.width, (area.height - 2 * padding) / doc.height),
    true,
  )
export function origin(doc: Size, area: Size, view: View): Point {
  return {
    x: (area.width - doc.width * view.zoom) / 2 + view.pan.x,
    y: (area.height - doc.height * view.zoom) / 2 + view.pan.y,
  }
}
export function documentPoint(p: Point, doc: Size, area: Size, view: View): Point {
  const o = origin(doc, area, view)
  return { x: (p.x - o.x) / view.zoom, y: (p.y - o.y) / view.zoom }
}
export function screenPoint(p: Point, doc: Size, area: Size, view: View): Point {
  const o = origin(doc, area, view)
  return { x: o.x + p.x * view.zoom, y: o.y + p.y * view.zoom }
}
export function zoomAt(view: View, area: Size, requested: number, anchor = center(area)): View {
  const zoom = clampZoom(requested)
  const factor = zoom / view.zoom
  const c = center(area)
  return {
    zoom,
    autoFit: false,
    pan: {
      x: view.pan.x * factor + (anchor.x - c.x) * (1 - factor),
      y: view.pan.y * factor + (anchor.y - c.y) * (1 - factor),
    },
  }
}
export function percent(z: number) {
  return Number((z * 100).toFixed(1)) + '%'
}
