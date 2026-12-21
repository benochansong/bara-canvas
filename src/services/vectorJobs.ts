import type { Tab } from '../stores/workspace'
import { layer } from './layerMask'
import { record } from './selection'
import { type Mode, combine } from '../engines/selection/mask'
import { attached } from '../engines/clipboard/mask'
import { type Trace } from '../engines/vector/contours'
import { compute, type Job } from '../engines/vector/jobs'
import { createVector, world } from '../engines/vector/model'
import {
  cancel,
  documentPath,
  vectorTarget,
  save,
  edit,
  live,
  problem,
  setVector,
  vx,
  work,
  setLayer,
  editable,
} from './vectorEditor'
import { supports } from './vectorEditor'
import { maskBytes } from '../engines/masks/raster'
import { identity } from '../engines/transform/matrix'

function execute(t: Tab, job: Job, done: (value: ReturnType<typeof compute>) => void) {
  if (!live(t) || vx().busy || vx().draft) return problem('vxBusy')
  const token = [
    t.doc.id,
    t.doc.revision,
    t.stateId,
    layer(t).vectorMask?.revision,
    crypto.randomUUID(),
  ].join('/')
  const fail = (k?: string) =>
    problem(k === 'vxUnsupported' || k === 'vxNeed' || k === 'tooLarge' ? k : 'vxFailed')
  try {
    if (typeof Worker === 'undefined') {
      done(compute(job))
      return
    }
    const w = new Worker(new URL('../workers/vector.worker.ts', import.meta.url), {
      type: 'module',
    })
    const stop = () => {
      w.terminate()
      if (vx().busy === stop) setVector({ busy: undefined })
    }
    setVector({ busy: stop })
    w.onerror = w.onmessageerror = () => {
      if (vx().busy === stop) {
        stop()
        fail()
      }
    }
    w.onmessage = ({ data }) => {
      if (vx().busy !== stop) return
      stop()
      if (!live(t) || data.token !== token) return
      if (data.failure) return fail(data.failure)
      try {
        done(data.result)
      } catch {
        fail()
      }
    }
    w.postMessage({ job, token })
  } catch {
    cancel()
    fail()
  }
}
export function mergeParts(t: Tab) {
  const path = documentPath(t)
  if (!path || !editable(t)) return
  execute(t, { kind: 'merge', path }, (r) =>
    edit(t, r.path!, 'vxMerge', { parts: [], points: [], drawing: undefined }),
  )
}
export function makeWork(t: Tab, options: Trace, name: string) {
  const mask = t.doc.marquee?.active
  if (!mask?.count) return
  execute(t, { kind: 'trace', mask, options, name }, (r) => {
    work(t, r.path!, 'vxTrace')
    setVector({ traceError: r.error })
  })
}
export function makeSelection(
  t: Tab,
  effective = false,
  mode: Mode = 'replace',
  aa = true,
  extra = 0,
) {
  const p = documentPath(t)
  if (!p) return
  const l = layer(t),
    v = vectorTarget(t) ? l.vectorMask! : createVector(l, p)
  if (!v.path.parts.some((s) => s.closed) && v.path.parts.length) return problem('vxNeed')
  const { width, height } = t.doc
  execute(
    t,
    {
      kind: 'coverage',
      size: { width, height },
      v,
      m: vectorTarget(t) ? world(l, v) : identity,
      effective,
      aa,
      extra,
    },
    (r) => {
      const active = combine(t.doc.marquee?.active, r.pixels!, mode)
      record(t, 'vxSelect', { active })
    },
  )
}
export function rasterize(
  t: Tab,
  keep = true,
  effective = true,
  mode?: 'multiply' | 'replace' | 'select',
) {
  const l = layer(t),
    v = l.vectorMask
  if (!v || !supports(t) || !vectorTarget(t)) return problem('vxProtected')
  if (l.pasteMask && !mode) return problem('vxBusy')
  if (mode === 'select') return makeSelection(t, effective)
  const { width, height } = t.doc
  execute(
    t,
    {
      kind: 'coverage',
      size: { width, height },
      v,
      m: world(l, v),
      effective,
      aa: true,
      extra: 0,
      multiply: mode === 'multiply' ? l : undefined,
    },
    (r) => {
      const pasteMask = attached(l, r.pixels!)
      const layers = t.doc.layers.map((a) =>
        a === l
          ? {
              ...setLayer(l, keep ? { ...v, enabled: false, revision: v.revision + 1 } : undefined),
              pasteMask,
            }
          : a,
      )
      if (maskBytes(layers, t.doc.marquee) > 192 * 1024 ** 2) throw Error('tooLarge')
      save(t, 'vxRaster', layers, t.doc.vectors, keep ? 'mask' : 'work')
    },
  )
}
