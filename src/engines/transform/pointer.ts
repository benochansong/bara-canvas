import { angleSnap } from '../alignment/path'
import { direction } from '../precision/math'
import { settings as precisionSettings } from '../../stores/precision'
import { configFor, updateAlign } from '../../stores/alignment'
import { registry, resolve, matchingAngle, type Hold } from '../alignment/snap'
import { getVisibleDocumentBounds } from '../render/coordinates'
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
import { hits, targets } from './selection'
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
  const flags = precisionSettings(),
    config = configFor(prefs, flags.prefs),
    hold: Hold = {}
  let override = false
  let candidates: ReturnType<typeof registry>,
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
    updateAlign({ feedback: undefined })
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
        candidates = registry(
          { ...base.draft, selectionMask: tab.selectionMask },
          config,
          flags.prefs,
          tab.keyObject,
          flags.selected,
          getVisibleDocumentBounds(tab.doc, state.area, tab.view),
          tab.snapPath,
        )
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
        box = handle < 0 && candidates.moving?.width ? candidates.moving : bounds(q)
      const adjust = (b: typeof box) => {
        if (
          (!config.snap && !config.smart) ||
          override ||
          (config.override === 'Control' && (ev.ctrlKey || ev.metaKey)) ||
          (config.override === 'Shift' && ev.shiftKey)
        ) {
          hold.x = hold.y = hold.both = undefined
          updateAlign({ feedback: undefined })
          return pt(0, 0)
        }
        const t = performance.now()
        const fit = resolve(
          b,
          candidates,
          tab.view.zoom,
          config,
          hold,
          candidates.origin && handle < 0 ? add(candidates.origin, delta) : undefined,
        )
        metrics.snap = performance.now() - t
        guides = fit.guides
        if (config.smart) updateAlign({ feedback: fit.feedback })
        return fit.delta
      }
      if (handle === 4) {
        next = preview(s, identity, 'freeTransform', cur, true)
        readout = 'X ' + fmt(cur.x) + '  Y ' + fmt(cur.y)
      } else if (handle === 9 || (handle >= 0 && s.mode === 'transformRotate')) {
        const a = angle(sub(cur, s.pivot))
        turn += ((a - lastAngle + 540) % 360) - 180
        lastAngle = a
        const degrees =
          ev.shiftKey && config.angles
            ? angleSnap(turn, prefs.angleStep)
            : config.snap && config.angles && !ev.ctrlKey
              ? matchingAngle(turn + angle(sub(q[1], q[0])), candidates.rotations) -
                angle(sub(q[1], q[0]))
              : turn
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
        if (ev.shiftKey) {
          const axis = direction(angleSnap(angle(delta), config.angles ? config.angleStep : 90))
          const len = x * axis.x + y * axis.y
          delta = pt(axis.x * len, axis.y * len)
          hold.x = hold.y = hold.both = undefined
          updateAlign({ feedback: undefined })
        } else delta = add(delta, adjust({ ...box, x: box.x + delta.x, y: box.y + delta.y }))
        next = preview(s, translate(delta.x, delta.y), alt ? 'duplicateMove' : 'moveLayer')
        readout = 'ΔX ' + fmt(delta.x) + '  ΔY ' + fmt(delta.y) + ' px'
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
  if (config.override === 'Backquote') {
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Backquote') override = true
      },
      opts,
    )
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'Backquote') override = false
      },
      opts,
    )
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
        if (down.shiftKey) state.selectLayers(tab.selected.filter((k) => k !== toggle))
        else
          state.patch(tab.session, (t) => ({
            ...t,
            keyObject: t.keyObject === toggle ? undefined : toggle,
          }))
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
