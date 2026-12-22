import type { Stack } from './model'
import type { Bytes } from './blur'
export type Job = { key: string; bytes: Bytes; width: number; scale: number; stack: Stack }
export function compute(
  doc: string,
  layer: string,
  session: string,
  s: Stack,
  image: ImageData,
  scale: number,
  signal: AbortSignal,
  progress?: (value: number) => void,
) {
  signal.throwIfAborted()
  const key = JSON.stringify([
    doc,
    layer,
    session,
    s.revision,
    s.filters.map((f) => [f.id, f.revision]),
    crypto.randomUUID(),
  ])
  const worker = new Worker(new URL('../../workers/filter.worker.ts', import.meta.url), {
    type: 'module',
  })
  const job: Job = { key, bytes: image.data, width: image.width, scale, stack: s }
  const size = image.data.length
  return new Promise<Bytes>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    const done = () => signal.removeEventListener('abort', abort)
    worker.onerror = worker.onmessageerror = () => {
      done()
      reject(Error('sfError'))
    }
    worker.onmessage = ({ data }) => {
      if (data.key !== key || signal.aborted) {
        done()
        reject(Error('stale'))
        return
      }
      if (data.progress !== undefined) {
        progress?.(data.progress)
        return
      }
      done()
      if (!(data.data instanceof Uint8ClampedArray) || data.data.length !== size)
        return reject(Error('sfError'))
      resolve(data.data)
    }
    worker.postMessage(job, [image.data.buffer])
  }).finally(() => worker.terminate())
}
