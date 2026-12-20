import type { Size, Point, Bounds } from '../../core/types/geometry'

import { bounds, intersection } from './regions'
// Pan is the offset of the document center from the viewport center, in CSS pixels.
export interface View {
  zoom: number
  pan: Point
  autoFit: boolean
}
export const MIN_ZOOM = 0.01
// Keep the 1.0.0 reader compatible with 6400% views saved by Phase 002.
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
  return Number((z * 100).toFixed(2)) + '%'
}
export const getDocumentCenter = center
export const getViewportCenter = center
export const documentToViewport = screenPoint
export const viewportToDocument = documentPoint
// Screen input uses client coordinates, relative to the browser's visible viewport.
export function screenToViewport(p: Point, rect: Bounds, area: Size): Point {
  if (rect.width <= 0 || rect.height <= 0) throw new RangeError('Invalid canvas rectangle')
  return {
    x: ((p.x - rect.x) * area.width) / rect.width,
    y: ((p.y - rect.y) * area.height) / rect.height,
  }
}
export function screenToDocument(p: Point, rect: Bounds, doc: Size, area: Size, view: View) {
  return viewportToDocument(screenToViewport(p, rect, area), doc, area, view)
}
export function documentToScreen(p: Point, rect: Bounds, doc: Size, area: Size, view: View) {
  const q = documentToViewport(p, doc, area, view)
  return {
    x: rect.x + (q.x * rect.width) / area.width,
    y: rect.y + (q.y * rect.height) / area.height,
  }
}
export const viewportToDevice = (p: Point, dpr: number): Point => ({ x: p.x * dpr, y: p.y * dpr })
export const deviceToViewport = (p: Point, dpr: number): Point => ({ x: p.x / dpr, y: p.y / dpr })
export function getVisibleDocumentBounds(doc: Size, area: Size, view: View): Bounds {
  const start = viewportToDocument({ x: 0, y: 0 }, doc, area, view)
  return intersection(
    { ...start, width: area.width / view.zoom, height: area.height / view.zoom },
    bounds(doc),
  )
}
export function previewView(doc: Size, area: Size): View {
  return {
    pan: { x: 0, y: 0 },
    autoFit: true,
    zoom: Math.min(area.width / doc.width, area.height / doc.height),
  }
}
