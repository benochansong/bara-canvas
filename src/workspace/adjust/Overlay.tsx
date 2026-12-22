import { useRef, type PointerEvent } from 'react'
import type { Tab } from '../../stores/workspace'
import type { Size } from '../../core/types/geometry'
import { screenPoint, screenToDocument, type View } from '../../engines/render/coordinates'
import { sample, pickLevel } from '../../engines/adjust/input'
import { polar, wrap } from '../../engines/color/polar'
import { luma } from '../../engines/adjust/color'
import { clamp, interpolate, setPoint } from '../../engines/adjust/curves'
import { type Adjustment } from '../../engines/adjust/model'
import { useAdjust, patch, attempt, cancel, draft, finish } from './session'
import { useText } from '../../i18n'
import { notice } from '../../services/lifecycle'
import { editAdjustment } from '../../services/adjustments'
export function Overlay({ tab, view, area }: { tab: Tab; view: View; area: Size }) {
  const s = useAdjust(),
    t = useText(),
    doc = tab.doc
  const drag = useRef<((dy: number) => Adjustment) | null>(null)
  const l = doc.layers.find((l) => l.id === s.id)
  if (!l || l.type !== 'adjustment' || l.id !== doc.activeLayerId || s.session !== tab.session)
    return null
  const a = l.adjustment,
    c = s.channel,
    vertical = s.mode === 'ajVertical',
    split = vertical || s.mode === 'ajHorizontal'
  const line = screenPoint({ x: s.cut * doc.width, y: s.cut * doc.height }, doc, area, view)
  const coords = (e: PointerEvent<HTMLDivElement>) =>
    screenToDocument(
      { x: e.clientX, y: e.clientY },
      e.currentTarget.getBoundingClientRect(),
      doc,
      area,
      view,
    )
  function move(e: PointerEvent<HTMLDivElement>) {
    const { x, y } = coords(e)
    patch({ cut: clamp(vertical ? x / doc.width : y / doc.height, 0, 1) })
  }
  return (
    <div
      className="aj-overlay"
      style={{ pointerEvents: s.pick ? 'auto' : 'none', cursor: s.pick ? 'crosshair' : undefined }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        if (!s.pick) {
          e.currentTarget.setPointerCapture(e.pointerId)
          move(e)
          return
        }
        const p = coords(e),
          pick = s.pick,
          y = e.clientY
        attempt(() => {
          const sampleRGB = sample(doc, l.id, p.x, p.y, s.sampleSize)
          if (!sampleRGB) return notice(t.ajEmpty)
          const { h, sl } = polar(...sampleRGB)
          if (a.kind === 'levels' && (pick === 'black' || pick === 'white' || pick === 'gray')) {
            editAdjustment(tab, l, pickLevel(a, sampleRGB, pick))
            cancel()
            return
          }
          if (a.kind === 'hueSaturation' && c > 0) {
            if (h === null || sl < 3) return notice(t.ajEmpty)
            const next = structuredClone(a),
              band = next.bands[c]!,
              d = wrap(h - band.center + 180) - 180
            const side = d < 0 ? 'left' : 'right'
            if (pick === 'ajSample') band.center = Math.round(h)
            else if (pick === 'ajMore') band[side] = Math.max(band[side], Math.ceil(Math.abs(d)))
            else {
              band[side] = Math.max(0, Math.min(band[side], Math.floor(Math.abs(d)) - 1))
              band[d < 0 ? 'softLeft' : 'softRight'] = Math.max(
                0,
                Math.floor(Math.abs(d)) - band[side],
              )
            }
            editAdjustment(tab, l, next)
            return
          }
          if (pick !== 'ajTarget') return
          if (a.kind === 'curves') {
            const x = Math.round(c ? sampleRGB[c - 1]! : luma(...sampleRGB)),
              points = a.channels[c]!,
              base = interpolate(points)(x)
            drag.current = (client) => ({
              ...a,
              channels: a.channels.map((ps, i) =>
                i !== c ? ps : setPoint(ps, -1, x, Math.round(base + y - client)),
              ),
            })
          } else if (a.kind === 'blackWhite') {
            if (h === null || sl < 3) return notice(t.ajEmpty)
            const k = Math.round(h / 60) % 6
            drag.current = (client) => ({
              ...a,
              weights: a.weights.map((v, i) =>
                i === k ? clamp(Math.round(v + y - client), -200, 300) : v,
              ),
            })
          } else return
          e.currentTarget.setPointerCapture(e.pointerId)
          draft(l, drag.current(y))
        })
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        if (s.pick && drag.current) draft(l, drag.current(e.clientY))
        else if (!drag.current && split) move(e)
      }}
      onPointerCancel={() => {
        drag.current = null
        cancel()
      }}
      onPointerUp={() => {
        if (drag.current) {
          drag.current = null
          finish(tab, l)
        }
      }}
    >
      {split && !s.hold && (
        <div
          className={vertical ? 'aj-v' : 'aj-h'}
          style={{
            pointerEvents: s.pick ? 'none' : 'auto',
            ...(vertical ? { left: line.x } : { top: line.y }),
          }}
        />
      )}
    </div>
  )
}
