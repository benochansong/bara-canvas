import { maskUI, useMasks } from './maskSession'
import { valid, getTab } from './selection'
import type { Tab } from '../stores/workspace'
import type { MaskJob } from '../workers/mask.worker'
import { layer } from './layerMask'

export function currentMaskTask(t: Tab) {
  const now = getTab()
  return valid(t) && now?.doc === t.doc && now.selected.length === 1 && !now.pending
}
export async function maskTask<T>(t: Tab, work: (signal: AbortSignal) => Promise<T>) {
  useMasks.getState().cancel?.()
  const job = new AbortController(),
    cancel = () => job.abort()
  maskUI({ cancel })
  try {
    const value = await work(job.signal)
    if (!job.signal.aborted && currentMaskTask(t)) return value
  } catch (e) {
    if (!job.signal.aborted) throw e
  } finally {
    if (useMasks.getState().cancel === cancel) maskUI({ cancel: undefined })
  }
}
export function compute<T>(t: Tab, local: () => T, fill?: MaskJob['fill'], effective = false) {
  const l = layer(t),
    m = l.pasteMask!
  if (
    Math.max(t.doc.width * t.doc.height, m.width * m.height) < 2 ** 20 ||
    (fill !== undefined && !t.doc.marquee?.active) ||
    typeof Worker === 'undefined'
  )
    return Promise.resolve(local())
  return maskTask(
    t,
    (signal) =>
      new Promise<T>((resolve, reject) => {
        const w = new Worker(new URL('../workers/mask.worker.ts', import.meta.url), {
          type: 'module',
        })
        const stop = () => {
          w.terminate()
          reject(Error('lmFail'))
        }
        signal.addEventListener('abort', stop, { once: true })
        w.onerror = stop
        w.onmessageerror = stop
        w.onmessage = ({ data }) => {
          w.terminate()
          resolve(data)
        }
        try {
          const { width, height } = t.doc
          w.postMessage({
            layer: l,
            width,
            height,
            selection: fill === undefined ? undefined : t.doc.marquee?.active,
            fill,
            effective,
          } satisfies MaskJob)
        } catch {
          stop()
        }
      }),
  )
}
