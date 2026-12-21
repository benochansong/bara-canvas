import { execute } from './engine'
import type { Task, Progress, FillResult, Reply } from './model'
export function run(work: Task, progress: (p: Progress) => void, signal: AbortSignal) {
  if (signal.aborted) throw Error('hlCancelled')
  let worker: Worker
  try {
    worker = new Worker(new URL('../../workers/patch.worker.ts', import.meta.url), {
      type: 'module',
    })
  } catch {
    return execute(work.input, progress, signal)
  }
  return new Promise<FillResult>((resolve, reject) => {
    function finish(result?: FillResult, error?: string) {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
      if (result) resolve(result)
      else reject(Error(error ?? 'hlFailed'))
    }
    function cancel() {
      finish(undefined, 'hlCancelled')
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.taskId !== work.taskId || data.revision !== work.revision || signal.aborted) return
      if (data.progress) progress(data.progress)
      else finish(data.result, data.error)
    }
    worker.onerror = worker.onmessageerror = (e: Event) => {
      e.preventDefault()
      finish()
    }
    const j = work.input
    try {
      worker.postMessage(work, [
        j.field.data.buffer,
        j.mask.buffer,
        j.allowed.buffer,
        j.protected.buffer,
        ...(j.manual ? [j.manual.data.buffer] : []),
      ])
    } catch {
      finish()
    }
  })
}
