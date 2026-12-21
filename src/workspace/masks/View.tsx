import { useLayoutEffect, useRef } from 'react'
import { snapDelta } from './snap'
import { geometry } from '../../engines/masks/geometry'
import { coverage, inDocument } from '../../engines/clipboard/mask'
import { origin } from '../../engines/render/coordinates'
import { shiftMask } from '../../engines/masks/raster'
import { usePaintPreview } from '../../services/brush'
import { moveMask } from '../../services/masks'
import { useMasks } from '../../services/maskSession'
import { rgb } from '../../engines/brush/settings'
import { getTab } from '../../services/selection'
import { useSelection } from '../../stores/selection'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { safely } from './commands'

export function MaskView({ tab, warning }: { tab: Tab; warning: boolean }) {
  const t = useText(),
    ref = useRef<HTMLCanvasElement>(null)
  const { view, color, opacity, selected } = useMasks(),
    area = useWorkspace((s) => s.area)
  const quick = useSelection((s) => s.quick)
  const live = usePaintPreview((v) => (v.frame?.source === tab.doc ? v.frame.doc : undefined))
  const doc = live ?? tab.doc
  const l = doc.layers.find((p) => p.id === doc.activeLayerId)!
  useLayoutEffect(() => {
    const c = ref.current,
      m = l.pasteMask
    if (!c || !m || !area.width || !area.height) return
    const read = coverage(inDocument(l, m)),
      o = origin(doc, area, tab.view),
      z = tab.view.zoom
    // Snap clipped edges to document pixels. Retain a second sample at low zoom to stabilize
    // brush centers on fractional device pixel ratios.
    const startX = Math.max(0, Math.floor(-o.x / z)),
      startY = Math.max(0, Math.floor(-o.y / z))
    const wPixels = Math.max(0, Math.min(doc.width, Math.ceil((area.width - o.x) / z)) - startX)
    const hPixels = Math.max(0, Math.min(doc.height, Math.ceil((area.height - o.y) / z)) - startY)
    const x = o.x + startX * z,
      y = o.y + startY * z,
      w = wPixels * z,
      h = hPixels * z
    c.width = Math.min(wPixels, Math.ceil(w * devicePixelRatio * (z < 0.5 ? 2 : 1)))
    c.height = Math.min(hPixels, Math.ceil(h * devicePixelRatio * (z < 0.5 ? 2 : 1)))
    Object.assign(c.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' })
    if (!c.width || !c.height) return
    const ctx = c.getContext('2d')!,
      image = ctx.createImageData(c.width, c.height),
      a = image.data
    const [r, g, b] = rgb(color)
    for (let v = 0, i = 0; v < c.height; v++) {
      const my = (y + ((v + 0.5) * h) / c.height - o.y) / z
      for (let u = 0; u < c.width; u++, i += 4) {
        const value = read((x + ((u + 0.5) * w) / c.width - o.x) / z, my)
        if (view === 'only') {
          a[i] = a[i + 1] = a[i + 2] = Math.round(value * 255)
          a[i + 3] = 255
        } else {
          a[i] = r
          a[i + 1] = g
          a[i + 2] = b
          a[i + 3] = Math.round(((selected ? value : 1 - value) * 255 * opacity) / 100)
        }
      }
    }
    ctx.putImageData(image, 0, 0)
  }, [l, doc, area, tab.view, color, view, opacity, selected, quick])
  return (
    <>
      {view !== 'normal' && !quick && (
        <canvas
          aria-label={view === 'only' ? t.lmOnly : t.lmOverlay}
          className="lm-screen"
          ref={ref}
        />
      )}
      {warning && <span className="lm-blocked">{t.lmSwitch}</span>}
    </>
  )
}

export function MaskDrag({ tab }: { tab: Tab }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!,
      l = tab.doc.layers.find((v) => v.id === tab.doc.activeLayerId)!
    let gesture: { x: number; y: number; id: number } | undefined
    function cancel() {
      const drag = gesture
      gesture = undefined
      if (drag && node.hasPointerCapture(drag.id)) node.releasePointerCapture(drag.id)
      if (usePaintPreview.getState().frame?.cancel === cancel)
        usePaintPreview.setState({ frame: undefined })
    }
    function start(e: PointerEvent) {
      if (e.button || gesture) return
      node.setPointerCapture(e.pointerId)
      gesture = { x: e.clientX, y: e.clientY, id: e.pointerId }
    }
    function drag(e: PointerEvent) {
      if (!gesture || gesture.id !== e.pointerId) return
      if (getTab()?.doc !== tab.doc) return cancel()
      const d = {
        x: Math.round((e.clientX - gesture.x) / tab.view.zoom),
        y: Math.round((e.clientY - gesture.y) / tab.view.zoom),
      }
      const { x, y } = e.ctrlKey || e.metaKey ? d : snapDelta(tab, geometry(l, l.pasteMask!).q, d)
      if (e.type === 'pointerup') {
        cancel()
        safely(() => moveMask(tab, x, y))
        return
      }
      const mask = shiftMask(l.pasteMask!, x, y)
      const doc = {
        ...tab.doc,
        layers: tab.doc.layers.map((p) => (p === l ? { ...p, pasteMask: mask } : p)),
      }
      usePaintPreview.setState({ frame: { doc, session: tab.session, source: tab.doc, cancel } })
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') cancel()
    }
    node.addEventListener('pointerdown', start)
    node.addEventListener('pointermove', drag)
    node.addEventListener('pointerup', drag)
    node.addEventListener('lostpointercapture', cancel)
    node.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
    return () => {
      cancel()
      node.removeEventListener('pointerdown', start)
      node.removeEventListener('pointermove', drag)
      node.removeEventListener('pointerup', drag)
      node.removeEventListener('lostpointercapture', cancel)
      node.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
    }
  }, [tab])
  return <div ref={ref} className="lm-drag" />
}
