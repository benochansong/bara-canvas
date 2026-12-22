import type { register } from './alignment'
import type { compose } from './render'
import type { Draft } from './model'
export function run<T extends 'register' | 'compose'>(
  key: string,
  op: T,
  d: Draft,
  signal: AbortSignal,
  progress: (value: number) => void,
  max = Infinity,
  view?: import('./render').Preview,
) {
  signal.throwIfAborted()
  const id = key + '/' + crypto.randomUUID()
  const w = new Worker(new URL('../../workers/composite.worker.ts', import.meta.url), {
    type: 'module',
  })
  let stop = () => {}
  return new Promise<
    T extends 'register' ? ReturnType<typeof register> : ReturnType<typeof compose>
  >((resolve, reject) => {
    stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, { once: true })
    w.onerror = w.onmessageerror = () => reject(Error('chError'))
    w.onmessage = ({ data: r }) => {
      if (signal.aborted || r.id !== id) return reject(Error('smartStale'))
      if (r.error) return reject(Error(r.error))
      if (r.value !== undefined) progress(r.value)
      else resolve(r.result)
    }
    w.postMessage({ id, op, d, max, view })
  }).finally(() => {
    signal.removeEventListener('abort', stop)
    w.terminate()
  })
}
