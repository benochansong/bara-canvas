import type { Point, Size } from '../../core/types/geometry'
import { centered, fit, zoomAt, type View, MIN_ZOOM } from './coordinates'

export const INTERACTIVE_MAX = 32
const steps = [
  0.01,
  0.02,
  0.05,
  0.1,
  0.125,
  1 / 6,
  0.25,
  1 / 3,
  0.5,
  2 / 3,
  0.75,
  1,
  1.25,
  1.5,
  2,
  3,
  4,
  6,
  8,
  12,
  16,
  24,
  32,
]
export function stepZoom(zoom: number, direction: 1 | -1) {
  const choices = direction > 0 ? steps : [...steps].reverse()
  return (
    choices.find((z) => (z - zoom) * direction > 0.00005) ??
    (direction > 0 ? INTERACTIVE_MAX : MIN_ZOOM)
  )
}
export function parseZoom(text: string) {
  const raw = text.trim().replace(/%$/, '').trim()
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw)) return
  const value = Number(raw) / 100
  if (Number.isFinite(value) && value > 0)
    return Math.min(INTERACTIVE_MAX, Math.max(MIN_ZOOM, value))
}
export type ZoomAction = number | 'fit' | 'actual' | 'reset' | 'centerView' | 'in' | 'out'
export function constrain(view: View, doc: Size, area: Size): View {
  if (!area.width || !area.height) return view
  function axis(v: number, dimension: number, window: number) {
    const scaled = dimension * view.zoom
    const limit = (window + scaled) / 2 - Math.min(24, scaled / 2, window / 2)
    return Number.isFinite(v) ? Math.min(limit, Math.max(-limit, v)) : 0
  }
  return {
    ...view,
    pan: {
      x: axis(view.pan.x, doc.width, area.width),
      y: axis(view.pan.y, doc.height, area.height),
    },
  }
}
export function changeView(
  doc: Size,
  area: Size,
  view: View,
  action: ZoomAction,
  point?: Point,
): View {
  if (action === 'fit' || action === 'reset')
    return centered(Math.min(INTERACTIVE_MAX, fit(doc, area).zoom), true)
  if (action === 'actual') return centered()
  if (action === 'centerView') return centered(view.zoom)
  const z = typeof action === 'number' ? action : stepZoom(view.zoom, action === 'in' ? 1 : -1)
  if (!Number.isFinite(z)) return view
  return constrain(zoomAt(view, area, Math.min(INTERACTIVE_MAX, z), point), doc, area)
}
