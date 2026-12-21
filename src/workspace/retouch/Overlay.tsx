import { analyze, validTicket, type Ticket } from '../../engines/local/analysis'
import { lastCoverage } from '../../engines/local/coverage'
import { filtering } from '../../engines/local/model'
import { currentFB, useFilter } from '../../stores/local'
let sequence = 0
import { useEffect, useRef } from 'react'
import { current, useWorkspace } from '../../stores/workspace'
import { rt, useRetouch, updateRT } from '../../stores/retouch'
import { usePaintPreview } from '../../services/brush'
import { origin } from '../../engines/render/coordinates'
import { at } from '../../engines/selection/mask'
import { coverage, inDocument } from '../../engines/clipboard/mask'
import { protection } from '../../engines/retouch/color'
import { clipping, warning } from '../../engines/retouch/analysis'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import type { RasterDocument } from '../../core/document/model'
import type { Size } from '../../core/types/geometry'
import type { View } from '../../engines/render/coordinates'
import { useText } from '../../i18n'

export function usePreview() {
  const tab = useWorkspace(current),
    frame = usePaintPreview((s) => s.frame)
  return frame && frame.source === tab?.doc ? frame.doc : tab?.doc
}
function render(
  canvas: HTMLCanvasElement,
  doc: RasterDocument,
  area: Size,
  view: View,
  s: ReturnType<typeof rt>,
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const active = doc.layers.find((l) => l.id === doc.activeLayerId)
  const after =
    s.hide && (active?.retouch || active?.localFilter)
      ? { ...doc, layers: doc.layers.map((l) => (l === active ? { ...l, visible: false } : l)) }
      : doc
  const ref = (s.reference === 'rtStroke' ? s.stroke : undefined) ?? s.session ?? doc
  const m = active?.pasteMask
  const direct =
    active &&
    filtering(useWorkspace.getState().tool) &&
    currentFB().output !== 'fbMask' &&
    !active.localFilter
      ? lastCoverage(active)
      : undefined
  const mask = direct ?? (m && active ? coverage(inDocument(active, m)) : undefined)
  const sel = s.inside ? doc.marquee?.active : undefined
  const skin = protection(s.profiles[s.last].settings)
  const v = s.view,
    pair = v === 'rtPair',
    z = view.zoom * (pair ? 0.5 : 1)
  const a = { width: area.width / (pair ? 2 : 1), height: area.height }
  const o = origin(doc, a, {
    ...view,
    zoom: z,
    pan: pair ? { x: view.pan.x / 2, y: view.pan.y / 2 } : view.pan,
  })
  // Read only the visible portion of the image. Cap each comparison plane.
  const left = Math.max(0, o.x),
    top = Math.max(0, o.y)
  const w = Math.min(a.width, o.x + doc.width * z) - left,
    h = Math.min(a.height, o.y + doc.height * z) - top
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (pair) {
    ctx.fillStyle = '#16181d'
    ctx.fillRect(0, 0, area.width, area.height)
  }
  if (w <= 0 || h <= 0) return
  const step = Math.max(1, z, Math.sqrt((w * h) / 2500000))
  const box = {
    x: (left - o.x) / step,
    y: (top - o.y) / step,
    width: Math.ceil(w / step),
    height: Math.ceil(h / step),
  }
  const read = (d: RasterDocument) =>
    sample(d, { ...initial, source: 'mgAll', effects: true }, box, step / z).data
  const now = read(after),
    before = ref === after ? now : read(ref)
  const tile = document.createElement('canvas')
  tile.width = box.width
  tile.height = box.height
  const g = tile.getContext('2d')!,
    img = g.createImageData(box.width, box.height),
    data = img.data
  ctx.imageSmoothingEnabled = false
  if (v === 'fbDetailMap' || v === 'fbEdgeMap') {
    const ticket: Ticket = {
      id: ++sequence,
      document: doc.id,
      layer: doc.activeLayerId,
      revision: active?.contentRevision ?? 0,
      view: v,
      width: box.width,
      height: box.height,
      radius: (currentFB().settings.radius * z) / step,
    }
    let worker: Worker | undefined,
      cancelled = false
    const finish = (pixels: Uint8ClampedArray) => {
      if (cancelled) return
      data.set(pixels)
      g.putImageData(img, 0, 0)
      ctx.drawImage(tile, left, top, box.width * step, box.height * step)
      tile.width = 0
      worker?.terminate()
    }
    const fallback = () => finish(analyze(ticket, now))
    try {
      worker = new Worker(new URL('../../engines/local/analysis.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = (e) => {
        if (validTicket(ticket, e.data.ticket)) finish(e.data.pixels)
      }
      worker.onerror = (e) => {
        e.preventDefault()
        fallback()
      }
      worker.postMessage({ ticket, pixels: now })
    } catch {
      fallback()
    }
    return () => {
      cancelled = true
      worker?.terminate()
      tile.width = 0
    }
  }
  for (let side = 0; side < (pair ? 2 : 1); side++) {
    for (let i = 0; i < now.length; i += 4) {
      const j = i >>> 2,
        u = j % box.width,
        b = Math.floor(j / box.width)
      const x = ((u + 0.5 + box.x) * step) / z,
        y = ((b + 0.5 + box.y) * step) / z
      const f = sel ? at(sel, Math.floor(x), Math.floor(y)) / 255 : 1
      const original =
        v === 'rtBefore' ||
        (pair && !side) ||
        (v === 'rtVertical' && left + u * step < (area.width * s.split) / 100) ||
        (v === 'rtHorizontal' && top + b * step < (area.height * s.split) / 100)
      let alpha = 0,
        r = 38,
        green = 192,
        blue = 255
      if (v === 'rtShowMask') alpha = (mask?.(x, y) ?? 0) * 0.85
      if (v === 'rtSkinView' && now[i + 3]) alpha = skin(now[i]!, now[i + 1]!, now[i + 2]!) * 0.9
      if (v === 'rtWarning' && now[i + 3]) {
        const alert = warning(
          s,
          clipping(now[i]!, now[i + 1]!, now[i + 2]!, s.threshold),
          before[i + 3] ? clipping(before[i]!, before[i + 1]!, before[i + 2]!, s.threshold) : 0,
        )
        if (alert) {
          alpha = s.warningOpacity / 100
          if (alert === '#ff4040') {
            r = 255
            green = blue = 64
          } else {
            r = 64
            green = 128
          }
        }
      }
      // Draw both sides over an opaque checker. This avoids double compositing partial alpha.
      const back = (Math.floor((u * step) / 8) + Math.floor((b * step) / 8)) % 2 ? 90 : 113
      const opacity = (original ? before[i + 3]! : now[i + 3]!) / 255
      for (let k = 0; k < 3; k++) {
        const n = now[i + k]!,
          p = before[i + k]!
        const color = v === 'rtDifference' ? Math.abs(p - n) : original ? p : n
        const src = color * opacity + back * (1 - opacity),
          base = (n * now[i + 3]!) / 255 + back * (1 - now[i + 3]! / 255)
        data[i + k] =
          base * (1 - f) + f * (src * (1 - alpha) + alpha * (k === 0 ? r : k === 1 ? green : blue))
      }
      data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
    ctx.drawImage(tile, side * a.width + left, top, box.width * step, box.height * step)
  }
  tile.width = 0
}
export function RetouchOverlay() {
  const t = useText(),
    s = useRetouch(),
    doc = usePreview(),
    view = useWorkspace((w) => current(w)?.view),
    area = useWorkspace((w) => w.area)
  const ref = useRef<HTMLCanvasElement>(null)
  const radius = useFilter((v) => v.profiles[v.last].settings.radius)
  const on = s.view !== 'rtAfter' || s.hide
  useEffect(() => {
    if (!on || !doc || !view) return
    let cancel: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      if (ref.current) cancel = render(ref.current, doc, area, view, s)
    })
    return () => {
      cancelAnimationFrame(frame)
      cancel?.()
    }
  }, [doc, area, s, view, on, radius])
  if (!on) return null
  const horiz = s.view === 'rtHorizontal'
  return (
    <>
      <canvas className="rt-screen" ref={ref} width={area.width} height={area.height} aria-hidden />
      {(horiz || s.view === 'rtVertical') && (
        <button
          aria-label={t.rtSplit}
          className={'rt-divider ' + (horiz ? 'horizontal' : 'vertical')}
          style={horiz ? { top: s.split + '%' } : { left: s.split + '%' }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const r = ref.current!.getBoundingClientRect()
            updateRT({
              split: Math.max(
                0,
                Math.min(
                  100,
                  100 * (horiz ? (e.clientY - r.y) / r.height : (e.clientX - r.x) / r.width),
                ),
              ),
            })
          }}
        />
      )}
      <div className="cl-info">
        {s.view === 'rtPair' ? t.rtPairHint : s.hide ? t.rtHide : t[s.view]}
      </div>
    </>
  )
}
