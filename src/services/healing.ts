import { heal, updateHeal, healingTool } from '../stores/healing'
import { useWorkspace, type Tab } from '../stores/workspace'
import { current, clone, editSlot, sourceOf, useClone } from '../stores/clone'
import { getTab, valid } from './selection'
import { destination, cloneStyle } from './clone'
import { reason } from './brush'
import { publish } from './smart'
import { resources } from './resources'
import { layer } from './layerMask'
import { profile } from '../stores/drawing'
import { snapshot, capabilities } from '../stores/dynamics'
import { strokeOptions } from '../stores/library'
import { Stroke } from '../engines/brush/engine'
import { identity } from '../engines/transform/matrix'
import { capture } from '../engines/clone/source'
import { mapping } from '../engines/clone/mapping'
import { run } from '../engines/healing/jobs'
import { messages, type TextKey } from '../i18n'
import { footprint, region, write } from './healingTiles'
import type { Point } from '../core/types/geometry'
import type { Action } from '../core/commands/layers'
import type { Settings } from '../engines/healing/model'
let serial = 0
function output(t: Tab, o: Settings) {
  const prior = heal().newLayer
  const reuse =
    o.output === 'hlNew' && prior?.session === t.session && prior.id === t.doc.activeLayerId
  const dest = reuse
    ? t
    : destination(
        t,
        {
          destination:
            o.output === 'hlActive' ? 'clActive' : o.output === 'hlNew' ? 'clNew' : 'clRetouch',
          transfer: 'clImage',
          retouch: heal().retouch,
        },
        true,
      )
  const issue = reason(dest, false)
  if (issue) throw Error(issue)
  return dest
}
export function beginHealing(t: Tab, start: Point, straight = false, done?: () => void) {
  const tool = useWorkspace.getState().tool
  if (!valid(t) || !healingTool(tool)) throw Error('smartStale')
  if (heal().preview) throw Error('hlDecide')
  heal().cancel?.()
  const manual = tool === 'healing',
    slot = current(),
    src = manual ? sourceOf(slot) : undefined
  if (manual && !src) throw Error(slot.source ? 'clUnavailable' : 'hlHint')
  const anchor = { ...start, session: t.session }
  const transform = src ? mapping(slot, anchor) : undefined
  let config = heal().settings
  let dest = output(t, config)
  const settings = profile('brush')
  const style = cloneStyle()
  if (style) {
    const m = style.brush.material
    m.scatter = { ...m.scatter, on: false, count: 1 }
  }
  const dyn = strokeOptions(snapshot(t.view.zoom, straight, 'brush'))
  if (config.pressure) {
    const controls = dyn.d.controls
    dyn.d = {
      ...dyn.d,
      controls: {
        ...controls,
        opacity: {
          ...controls.opacity,
          enabled: true,
          source: 'pressure',
          min: 0,
          max: 100,
          strength: 100,
          invert: false,
        },
      },
    }
  }
  const engine = new Stroke(
    {
      width: t.doc.width,
      height: t.doc.height,
      doc: t.doc,
      coverageOnly: true,
      mask: true,
      locked: false,
      selection: t.doc.marquee?.active,
      read: (_id, _x, _y, w, h) => new Uint8ClampedArray(w * h),
      matrix: identity,
      style,
      dynamics: dyn,
      caps: capabilities,
    },
    straight ? { ...settings, stabilize: false } : settings,
    { hex: '#ffffff', alpha: 100 },
  )
  let ended = false,
    controller = new AbortController()
  const strokeId = crypto.randomUUID()
  function compatible() {
    return (
      !ended &&
      valid(t) &&
      getTab()?.doc === t.doc &&
      useWorkspace.getState().tool === tool &&
      (!src || (current() === slot && sourceOf(slot)?.tab.doc === src.tab.doc))
    )
  }
  const stop = useWorkspace.subscribe(() => {
    if (!compatible()) cancel()
  })
  const unwatch = useClone.subscribe(() => {
    if (!compatible()) cancel()
  })
  function cancel() {
    if (ended) return
    ended = true
    stop()
    unwatch()
    controller.abort()
    if (heal().cancel === cancel)
      updateHeal({
        stage: undefined,
        preview: undefined,
        brush: undefined,
        cancel: undefined,
        apply: undefined,
        retry: undefined,
        index: 0,
        message: undefined,
      })
  }
  function fail(e: unknown) {
    const key = e instanceof Error ? (e.message as TextKey) : 'hlFailed'
    cancel()
    updateHeal({ message: messages()[key] ? key : 'hlFailed' })
  }
  function flush(ms = Infinity, live = false) {
    if (!compatible()) {
      cancel()
      return true
    }
    const finished = engine.flush(ms)
    if (live && engine.updated.size && engine.dirty) {
      engine.updated.clear()
      updateHeal({ brush: footprint(engine, 0) })
    }
    return finished
  }
  function apply() {
    const { preview, index } = heal()
    const repair = preview?.result.repairs[index]
    if (!preview || !repair || !compatible()) return false
    const time = performance.now()
    try {
      updateHeal({ stage: 'hlApply' })
      const next = write(dest, preview.box, repair, engine, config)
      if (!next) {
        cancel()
        updateHeal({ message: 'hlEmpty' })
        return false
      }
      const label: Action =
        config.output === 'hlRetouch'
          ? 'hlRetouched'
          : config.output === 'hlNew'
            ? 'hlNew'
            : config.task !== 'hlStandard'
              ? config.task
              : manual
                ? 'hlStroke'
                : engine.path.metrics.dabs <= 1
                  ? 'hlClick'
                  : 'hlSpotStroke'
      cancel()
      try {
        publish(t, label, next, dest.selected)
      } catch (e) {
        resources.release(layer({ ...dest, doc: next }).resourceId!)
        throw e
      }
      if (config.output === 'hlRetouch')
        updateHeal({ retouch: { ...heal().retouch, [t.session]: next.activeLayerId } })
      if (config.output === 'hlNew')
        updateHeal({ newLayer: { session: t.session, id: next.activeLayerId } })
      if (manual && slot.aligned && slot.anchor?.session !== t.session) editSlot({ anchor })
      if (repair.fallback) updateHeal({ message: 'hlFallback' })
      preview.result.ms.hlApply = performance.now() - time
      done?.()
      return true
    } catch (e) {
      fail(e)
      return false
    }
  }
  async function finish(retry = false) {
    if (!compatible()) return
    controller.abort()
    controller = new AbortController()
    const signal = controller.signal
    try {
      if (retry) {
        config = { ...heal().settings, compare: true }
        dest = output(t, config)
      }
      if (!engine.dirty) throw Error('hlEmpty')
      const ticket = {
        taskId: ++serial,
        sessionId: t.session,
        documentId: t.doc.id,
        sourceLayerId: src?.layer.id ?? t.doc.activeLayerId,
        targetLayerId: dest.doc.activeLayerId,
        sourceRevision: src?.tab.stateId ?? t.stateId,
        targetRevision: t.stateId,
        strokeId,
      }
      updateHeal({ stage: 'hlAnalyze', preview: undefined, index: 0, message: undefined })
      const snap = src ? capture(src.tab.doc, src.layer.id, slot.scope, 'clImage') : undefined
      const read = snap && transform?.sampler(snap.sample(clone().quality))
      const input = await region(t, engine, config, signal, read).finally(() => snap?.clear())
      if (!compatible() || signal.aborted) return
      const dispatch = performance.now()
      const result = await run(
        { ticket, region: input },
        (stage) => {
          if (!signal.aborted) updateHeal({ stage })
        },
        signal,
      )
      if (!compatible() || signal.aborted) return
      result.workerMs = performance.now() - dispatch
      const { box } = input,
        center = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const first = result.repairs[0]!
      const low = !manual && first.candidate.confidence < config.threshold / 100
      updateHeal({
        stage: undefined,
        brush: undefined,
        preview: { box, result, source: transform?.point(center.x, center.y) },
        view: 'hlAfter',
        apply,
        retry: () => void finish(true),
        message: first.fallback ? 'hlFallback' : low ? 'hlLowScore' : undefined,
      })
      if (!config.compare && !low) apply()
      return result
    } catch (e) {
      if (!signal.aborted) fail(e)
    }
  }
  updateHeal({ cancel, message: undefined })
  return {
    engine,
    compatible,
    flush,
    cancel,
    clone: transform ? { transform } : undefined,
    finish,
    commit() {
      void finish()
      return false
    },
    get ended() {
      return ended
    },
  }
}
