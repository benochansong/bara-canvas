import { getTab } from '../../services/selection'
import { compute, discard, interrupt, preview, push, travel } from '../../services/lasso'
import { lp, update } from '../../stores/lasso'
import { configureMagnet, mg, reset, show, type Action } from '../../stores/magnetic'
import { useWorkspace } from '../../stores/workspace'
import { getVisibleDocumentBounds } from '../render/coordinates'
import type { Point } from '../../core/types/geometry'
import { dist, valid, type Node } from '../lasso/path'
import {
  add,
  automatic,
  correct,
  insert,
  patch,
  straight,
  unpack,
  pack,
  type Change,
  hitSegment,
} from './anchors'
import { wire, empty, type Span, type Wire } from './model'
import { radius, type Tracking } from './settings'
import { Client } from './client'
import type { Renderer } from './draw'
import type { Query } from './engine'
import { sample, stamp } from './source'

export const current = () => {
  const path = lp().path
  return wire(path) ? path : empty(mg().options)
}
type Work = () => Promise<void>
export class Session {
  private client = new Client()
  private pending: Work[] = []
  private latest?: Work
  private backdrop?: Work
  private epoch = 0
  private running = false
  private previous?: Span
  private last?: Point
  private motion = 0
  private timer = 0
  private changing = false
  constructor(readonly view: Renderer) {}
  private async drain() {
    if (this.running) return
    const work = this.pending.shift() ?? this.latest ?? this.backdrop
    if (!work) {
      show({ working: false })
      return
    }
    if (work === this.latest) this.latest = undefined
    if (work === this.backdrop) this.backdrop = undefined
    const key = this.epoch
    this.running = true
    show({ working: true })
    try {
      await work()
    } catch (e) {
      if (this.epoch === key && !(e instanceof DOMException && e.name === 'AbortError')) {
        update({
          error:
            e instanceof Error && e.message === 'mgLocked'
              ? 'mgLocked'
              : e instanceof Error && e.message === 'lpInvalid'
                ? 'lpInvalid'
                : 'mgSourceError',
        })
        show({ status: lp().mode ? 'tracking' : 'idle' })
      }
    } finally {
      if (key === this.epoch) {
        this.running = false
        void this.drain()
      }
    }
  }
  private enqueue(f: Work) {
    this.latest = undefined
    if (this.pending.length >= 64) {
      update({ error: 'lpLimit' })
      return
    }
    this.pending.push(f)
    void this.drain()
  }
  clearTrail() {
    this.previous = undefined
    this.motion = 0
    this.last = undefined
    Object.assign(this.view.ink, {
      target: undefined,
      span: undefined,
      run: undefined,
      near: false,
      region: undefined,
    })
    this.view.draw()
  }
  stop() {
    this.epoch++
    this.running = false
    this.latest = this.backdrop = undefined
    this.pending = []
    this.client.clear()
    clearTimeout(this.timer)
    this.clearTrail()
    show({ working: false })
  }
  reset() {
    this.stop()
    discard()
    show({ ...reset, stats: undefined })
    this.redraw()
  }
  private async query(end: Point, start?: Node, exact = false, back?: Query['preview']) {
    const t = getTab()
    if (!t || t.pending) throw new DOMException('No active tab', 'AbortError')
    const key = stamp(t),
      epoch = this.epoch,
      rev = lp().revision,
      o = mg().options,
      z = t.view.zoom
    const res = await this.client.run(
      key,
      {
        doc: { width: t.doc.width, height: t.doc.height },
        o,
        start,
        end,
        radius: radius(o, z),
        exact,
        preview: back,
      },
      async (b, s) => sample(t.doc, o, b, s),
    )
    const now = getTab()
    if (
      !now ||
      now.pending ||
      stamp(now) !== key ||
      this.epoch !== epoch ||
      rev !== lp().revision ||
      mg().options !== o ||
      (!back && o.screen && z !== now.view.zoom)
    )
      throw new DOMException('Stale', 'AbortError')
    show({ stats: res.stats })
    return res
  }
  redraw() {
    this.view.draw(true)
    clearTimeout(this.timer)
    const state = mg()
    if (!state.show || state.style.view === 'selOriginal') {
      this.backdrop = undefined
      this.view.image()
      return
    }
    this.timer = window.setTimeout(() => {
      this.backdrop = async () => {
        const t = getTab(),
          m = mg()
        if (!t || !m.show) return
        const box = getVisibleDocumentBounds(t.doc, useWorkspace.getState().area, t.view)
        if (!box.width || !box.height) return
        const r = await this.query({ x: 0, y: 0 }, undefined, false, {
          box,
          view: m.style.view,
          color: m.style.color,
        })
        if (mg().style === m.style && mg().show) this.view.image(r.frame)
      }
      void this.drain()
    }, 75)
  }
  private publish(w: Wire, pick = -1, segment = false) {
    this.clearTrail()
    push(w.points, w.closed, { ...w.magnetic, settings: mg().options, smooth: lp().options.smooth })
    show({
      selected: pick,
      segment,
      replace: false,
      weak: false,
      status: w.closed ? 'editing' : 'tracking',
    })
  }
  changeOptions(old: Tracking) {
    if (this.changing) return
    const w = current()
    this.stop()
    if (w.points.length && old.mode !== mg().options.mode) this.publish(w)
    this.redraw()
  }
  hover(p: Point, manual = false) {
    const { ink } = this.view
    ink.cursor = p
    const w = current(),
      start = w.points.at(-1)
    this.view.draw()
    if (!start || w.closed || lp().busy || mg().replace || !lp().mode) return
    const near =
      w.magnetic.anchors.length >= 2 &&
      dist(p, w.points[0]!) * getTab()!.view.zoom <= lp().options.close
    ink.near = near
    if (manual || mg().options.mode !== 'mgTrack') {
      this.latest = undefined
      ink.span = straight(start, p)
      ink.target = p
      this.previous = undefined
      return
    }
    this.latest = async () => {
      const path = current(),
        last = path.points.at(-1)
      if (!last || path.closed || !lp().mode) return
      const result = await this.query(near ? path.points[0]! : p, last, near)
      if (
        this.latest ||
        this.pending.length ||
        mg().status === 'panning' ||
        mg().status === 'drawing' ||
        mg().status === 'moving'
      )
        return
      const moving = this.last && dist(this.last, p) > 0.05
      if (this.last) this.motion += Math.min(dist(this.last, p), 50)
      else this.motion = dist(last, p)
      this.last = p
      const pin = moving && !near && automatic(this.previous, result, mg().options, this.motion)
      if (pin) {
        this.publish(add(path, pin, 'auto', mg().options))
        ink.span = { ...result, points: result.points.slice(pin.points.length - 1) }
      } else {
        ink.span = result
        this.previous = result
      }
      ink.target = result.target
      ink.region = result.region
      show({ weak: result.limited, score: result.confidence, status: 'tracking' })
      this.view.draw()
    }
    void this.drain()
  }
  place(p: Point, mode: Tracking['mode'], force = false, via: Node[] = []) {
    this.enqueue(async () => {
      const w = current()
      if (w.closed || lp().busy) return
      const start = w.points.at(-1),
        o = { ...mg().options, mode }
      if (start && dist(start, p) < 1e-5) return
      show({ status: 'placing' })
      const span =
        mode === 'mgTrack'
          ? await this.query(p, start, force)
          : straight(start, p, mode === 'lpFree' ? via : [])
      const next = add(w, span, 'manual', o)
      if (next !== w) this.publish(next)
      show({ status: 'tracking', score: span.confidence, weak: span.limited })
    })
  }
  close(edit = false) {
    if (lp().busy) return
    this.enqueue(async () => {
      const w = current()
      if (w.closed) {
        if (!lp().busy) await compute('apply')
        return
      }
      if (w.magnetic.anchors.length < 2) {
        update({ error: 'lpInvalid' })
        return
      }
      show({ status: 'closing' })
      const a = w.points.at(-1)!,
        b = w.points[0]!,
        o = mg().options
      const span = o.mode === 'mgTrack' ? await this.query(b, a, true) : straight(a, b)
      const next = add(w, span, 'manual', o, true)
      if (!valid(next.points)) {
        update({ error: 'lpInvalid' })
        show({ status: 'tracking' })
        return
      }
      if (!lp().original) update({ original: next })
      this.publish(next)
      if (!edit && !lp().options.edit && lp().path.closed) await compute('apply')
    })
  }
  modify(kind: Change, id: number, p?: Point, via?: Node[]) {
    this.enqueue(async () => {
      const w = current()
      show({ status: 'correcting' })
      const next = await correct(w, id, kind, (a, b) => this.query(b, a, true), p, via)
      this.publish(
        next,
        kind === 'delete' ? -1 : id,
        kind === 'redo' || kind === 'line' || kind === 'free',
      )
    })
  }
  split(p: Point) {
    const w = current(),
      h = hitSegment(w, p, 7 / getTab()!.view.zoom)
    const next = insert(w, h)
    if (next !== w) this.publish(next, h.end || w.magnetic.anchors.length)
  }
  action = (action: Action) => {
    const m = mg(),
      w = current(),
      i = m.selected,
      a = w.magnetic.anchors[i]
    if (action === 'cancel') {
      this.reset()
      return
    }
    if (action === 'toggle') {
      preview()
      return
    }
    if (action === 'back' && !w.closed && w.magnetic.anchors.length > 1) {
      this.stop()
      this.modify('delete', w.magnetic.anchors.length - 1)
      return
    }
    if (action === 'undo' || action === 'forward' || action === 'back') {
      this.stop()
      interrupt()
      travel(action === 'forward')
      const n = current()
      this.changing = true
      if (wire(lp().path) && n.magnetic.settings.mode !== m.options.mode)
        configureMagnet({ mode: n.magnetic.settings.mode })
      this.changing = false
      show({ ...reset, status: n.closed ? 'editing' : n.points.length ? 'tracking' : 'idle' })
      this.redraw()
      return
    }
    if (action === 'close' || action === 'edit' || action === 'apply')
      return this.close(action === 'edit')
    if (action === 'open') {
      const end = w.magnetic.anchors.at(-1)
      if (end) this.publish({ ...w, closed: false, points: w.points.slice(0, end.index + 1) })
      return
    }
    if (!a) return
    if (action === 'remove') this.modify('delete', i)
    else if (action === 'redo' || action === 'line') this.modify(action, i)
    else if (action === 'free') show({ replace: !m.replace })
    else if (action === 'restore') {
      const orig = lp().original
      if (orig && wire(orig) && !a.fixed) {
        const parts = unpack(w),
          old = unpack(orig)[i]
        if (old) {
          parts[i] = {
            ...parts[i]!,
            via: old.via,
            anchor: { ...a, mode: old.anchor.mode, confidence: old.anchor.confidence },
          }
          this.publish(pack(w, parts), i, true)
        }
      }
    } else {
      const change =
        action === 'lock'
          ? { locked: !a.locked }
          : action === 'fix'
            ? { fixed: !a.fixed }
            : action === 'auto'
              ? { kind: 'auto' as const }
              : { kind: 'manual' as const }
      this.publish(patch(w, i, change), i, m.segment)
    }
  }
  cleanup() {
    this.stop()
    this.view.image()
    show({ ...reset, stats: undefined, show: false, action: undefined, panel: undefined })
  }
}
