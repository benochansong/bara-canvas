import { runRegion, type Work, type Reply } from './engine'
import type { Result, Stage } from './model'
let idle: Worker | undefined
let timeout = 0
function open() {
  if (typeof Worker === 'undefined') return
  try {
    const instance =
      idle ??
      new Worker(new URL('../../workers/healing.worker.ts', import.meta.url), { type: 'module' })
    idle = undefined
    clearTimeout(timeout)
    return instance
  } catch {
    return
  }
}
export async function run(work: Work, progress: (s: Stage) => void, signal: AbortSignal) {
  if (signal.aborted) throw Error('hlCancelled')
  const instance = open()
  if (!instance) return runRegion(work.region, progress, signal)
  const worker = instance
  return new Promise<Result>((resolve, reject) => {
    let finished = false
    function close(reuse = false) {
      if (finished) return
      finished = true
      signal.removeEventListener('abort', cancel)
      worker.onmessage = worker.onerror = worker.onmessageerror = null
      if (!reuse) {
        worker.terminate()
        return
      }
      idle?.terminate()
      idle = worker
      clearTimeout(timeout)
      timeout = window.setTimeout(() => {
        idle?.terminate()
        idle = undefined
      }, 20000)
    }
    function cancel() {
      close()
      reject(Error('hlCancelled'))
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.taskId !== work.ticket.taskId || finished) return
      if (data.stage) {
        progress(data.stage)
        return
      }
      close(true)
      if (data.result) resolve(data.result)
      else reject(Error(data.error ?? 'hlFailed'))
    }
    worker.onerror = worker.onmessageerror = (e: Event) => {
      e.preventDefault()
      close()
      reject(Error('hlFailed'))
    }
    const { field, mask, manual } = work.region
    try {
      worker.postMessage(work, [
        field.data.buffer,
        mask.buffer,
        ...(manual ? [manual.data.buffer] : []),
      ])
    } catch {
      close()
      reject(Error('hlFailed'))
    }
  })
}
