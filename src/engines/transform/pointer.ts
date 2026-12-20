import { settings as precisionSettings } from '../../stores/precision'
import { available } from '../precision/model'
import { snapBox } from '../precision/snap'
import { displayDoc } from '../../stores/workspace'
import type { PointerEvent as ReactEvent } from 'react'
import { current } from '../../stores/workspace'
import { plan } from '../../core/layer/operations'
import { screenToDocument } from '../render/coordinates'
import {
  add,
  angle,
  around,
  bounds,
  identity,
  manipulate,
  pt,
  reference,
  rotate,
  sub,
  translate,
} from './matrix'
import { hits, snap, snapTargets, targets } from './selection'
import {
  apply,
  begin,
  cancel,
  change,
  move,
  preview,
  safe,
  workspace,
  type Session,
} from './session'
import type { EditState } from '../../core/commands/layers'
import type { Point } from '../../core/types/geometry'

const fmt = (n: number) => +n.toFixed(2)
export const metrics = { hit: 0, preview: 0, snap: 0, commit: 0 }
export function pointer(e: ReactEvent, handle = -1) {
  const state = workspace(),
    original = current(state),
    initial = move().active,
    prefs = move().settings
  if (!original || original.pending || move().dragging || state.temporaryHand || e.button !== 0)
    return
  const el = e.currentTarget,
    id = e.pointerId
  const canvas = el.closest('.stage')!.querySelector('canvas')!
  const rect = canvas.getBoundingClientRect()
  const point = (ev: PointerEvent) =>
    screenToDocument(pt(ev.clientX, ev.clientY), rect, original.doc, state.area, original.view)
  const down = e.nativeEvent,
    p = point(down)
  const pick = e.ctrlKey || e.metaKey ? 'layer' : prefs.pick
  const alt = e.altKey && !initial && handle === -1
  let toggle: string | undefined
  if (!initial && handle === -1 && pick !== 'pickOff') {
    const time = performance.now()
    const l = hits(displayDoc(original, true).layers, p, prefs.minAlpha, pick === 'pickGroup')[0]
    metrics.hit = performance.now() - time
    if (!l) {
      if (!e.shiftKey) state.selectLayers([])
      return
    }
    const selected = original.selected
    if (selected.includes(l.id)) {
      if (e.shiftKey || selected.length > 1) toggle = l.id
    } else state.selectLayers(e.shiftKey ? [...selected, l.id] : [l.id], l.id)
  }
  const tab = current(workspace())!
  if (!tab.selected.length) return
  let base: Session | undefined,
    frame = 0,
    dragged = false
  const controller = new AbortController(),
    opts = { signal: controller.signal }
  let candidates: ReturnType<typeof snapTargets>,
    lastAngle = 0,
    turn = 0,
    active: Session | undefined
  const duplicate = (): EditState => {
    const c = plan(tab.doc, tab.selected, { kind: 'duplicateLayer' })!
    return {
      doc: {
        ...tab.doc,
        links: c.after.links,
        layers: c.after.layers,
        activeLayerId: c.after.activeLayerId,
      },
      selected: c.after.selected,
    }
  }
  const restore = () => {
    cancelAnimationFrame(frame)
    controller.abort()
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
  }
  function abort() {
    restore()
    if (initial) change({ active: initial, readout: undefined, guides: undefined, dragging: false })
    else {
      cancel()
      if (current(workspace())?.session === original!.session)
        state.selectLayers(original!.selected, original!.doc.activeLayerId)
    }
  }
  function update(ev: PointerEvent) {
    if (controller.signal.aborted) return
    if (
      current(workspace())?.session !== tab.session ||
      workspace().area !== state.area ||
      current(workspace())?.view !== tab.view
    ) {
      abort()
      return
    }
    if (!dragged && Math.hypot(ev.clientX - down.clientX, ev.clientY - down.clientY) < 3) return
    dragged = true
    safe(() => {
      if (!base) {
        base = initial ?? begin(tab, false, 'transformScale', alt ? duplicate() : tab, handle >= 0)
        candidates = snapTargets(base.draft)
        if (!precisionSettings().prefs.snapDocument) {
          candidates.x.splice(0, 3)
          candidates.y.splice(0, 3)
        }
        lastAngle = angle(sub(p, base.pivot))
      }
      const s = base,
        now = performance.now(),
        cur = point(ev)
      let delta = sub(cur, p),
        next: Session,
        readout: string,
        guides: Partial<Point> = {}
      const { x, y } = delta,
        q = s.quad,
        box = bounds(q)
      const adjust = (b: typeof box) => {
        if ((!prefs.snapEnabled && !prefs.smartGuides) || ev.ctrlKey || ev.metaKey) return pt(0, 0)
        const t = performance.now()
        const f = precisionSettings().prefs
        if (!f.snap) return pt(0, 0)
        const fit =
          (tab.doc.precision?.guides.length || f.grid || f.snapPixel
            ? snapBox(b, tab.doc, available(tab.doc), tab.view.zoom, f)
            : undefined) ?? snap(b, candidates, tab.view.zoom, prefs.snapDistance, prefs.snapPixels)
        metrics.snap = performance.now() - t
        if (prefs.smartGuides) guides = fit.guides
        return prefs.snapEnabled ? fit.delta : pt(0, 0)
      }
      if (handle === 4) {
        next = preview(s, identity, 'freeTransform', cur, true)
        readout = 'X ' + fmt(cur.x) + '  Y ' + fmt(cur.y)
      } else if (handle === 9 || (handle >= 0 && s.mode === 'transformRotate')) {
        const a = angle(sub(cur, s.pivot))
        turn += ((a - lastAngle + 540) % 360) - 180
        lastAngle = a
        const degrees = ev.shiftKey ? Math.round(turn / prefs.angleStep) * prefs.angleStep : turn
        next = preview(s, around(s.pivot, rotate(degrees)), 'transformRotate')
        readout = fmt(degrees) + '°'
      } else if (handle >= 0) {
        const start = reference(q, handle),
          end = add(start, delta)
        const mode =
          s.mode === 'transformSkew'
            ? 'skew'
            : s.mode === 'transformScale' || s.mode === 'transformRotate'
              ? 'scale'
              : s.mode
        const target = add(end, adjust({ ...end, width: 0, height: 0 }))
        const m = manipulate(
          q,
          handle,
          target,
          mode,
          prefs.lockRatio !== ev.shiftKey,
          ev.altKey ? s.pivot : undefined,
        )
        next = preview(s, m, s.mode)
        const b = bounds(next.quad)
        readout =
          'W ' +
          fmt(b.width) +
          ' × H ' +
          fmt(b.height) +
          ' px · ' +
          fmt((100 * b.width) / box.width) +
          '% / ' +
          fmt((100 * b.height) / box.height) +
          '%'
      } else {
        const horizontal = Math.abs(x) >= Math.abs(y)
        if (ev.shiftKey) delta = horizontal ? pt(x, 0) : pt(0, y)
        delta = add(delta, adjust({ ...box, x: box.x + delta.x, y: box.y + delta.y }))
        if (ev.shiftKey) {
          if (horizontal) {
            delta.y = 0
            delete guides.y
          } else {
            delta.x = 0
            delete guides.x
          }
        }
        next = preview(s, translate(delta.x, delta.y), alt ? 'duplicateMove' : 'moveLayer')
        const start = add(box, delta),
          dx = [start.x, tab.doc.width - start.x - box.width],
          dy = [start.y, tab.doc.height - start.y - box.height]
        for (const b of candidates.boxes) {
          dx.push(b.x - start.x - box.width, start.x - b.x - b.width)
          dy.push(b.y - start.y - box.height, start.y - b.y - b.height)
        }
        const distance = (d: number[]) => {
          const v = d.filter((n) => n >= 0).sort((a, b) => a - b)
          return v.length ? (Math.abs(v[0]! - v[1]!) < 0.01 ? '= ' : '') + fmt(v[0]!) : '–'
        }
        readout =
          'ΔX ' +
          fmt(delta.x) +
          '  ΔY ' +
          fmt(delta.y) +
          ' px · ↔ ' +
          distance(dx) +
          ' ↕ ' +
          distance(dy)
      }
      active = next
      change({
        active: next,
        problem: undefined,
        readout: prefs.showMeasure ? readout : undefined,
        guides,
      })
      metrics.preview = performance.now() - now
    })
  }
  el.setPointerCapture(id)
  change({ dragging: true, problem: undefined })
  window.addEventListener(
    'pointermove',
    (v) => {
      if (v.pointerId !== id) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => update(v))
    },
    opts,
  )
  window.addEventListener(
    'pointerup',
    (ev) => {
      if (ev.pointerId !== id) return
      update(ev)
      if (controller.signal.aborted) return
      restore()
      change({ dragging: false, readout: undefined, guides: undefined })
      if (!dragged && toggle)
        state.selectLayers(down.shiftKey ? tab.selected.filter((k) => k !== toggle) : [toggle])
      if (!initial && active) {
        const t = performance.now()
        safe(() => apply(active))
        metrics.commit = performance.now() - t
      }
    },
    opts,
  )
  window.addEventListener('blur', abort, opts)
  window.addEventListener('resize', abort, opts)
  window.addEventListener('pointercancel', abort, opts)
  el.addEventListener('lostpointercapture', abort, opts)
  window.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        ev.stopImmediatePropagation()
        abort()
      }
    },
    { ...opts, capture: true },
  )
}
export function selectedShape(state: EditState) {
  const { quad, leaves, allowed, canTransform } = targets(state, true)
  return leaves.length
    ? {
        quad,
        pivot: (leaves.length === 1 && leaves[0]!.pivot) || reference(quad),
        allowed,
        canTransform,
      }
    : undefined
}
