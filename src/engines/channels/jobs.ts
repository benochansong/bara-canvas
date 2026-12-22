import type { tasks } from './task'
type Tasks = typeof tasks
export function job<K extends keyof Tasks>(
  id: string,
  op: K,
  args: Parameters<Tasks[K]>,
  signal: AbortSignal,
): Promise<ReturnType<Tasks[K]>> {
  signal.throwIfAborted()
  const key = id + '/' + crypto.randomUUID()
  const worker = new Worker(new URL('../../workers/channel.worker.ts', import.meta.url), {
    type: 'module',
  })
  let stop = () => {}
  return new Promise<ReturnType<Tasks[K]>>((resolve, reject) => {
    stop = () => reject(signal.reason)
    signal.addEventListener('abort', stop, { once: true })
    worker.onerror = worker.onmessageerror = () => reject(Error('chError'))
    worker.onmessage = ({ data }) => {
      if (key !== data.key || signal.aborted) return reject(Error('smartStale'))
      if (data.error) return reject(Error(data.error))
      resolve(data.result)
    }
    worker.postMessage({ key, op, args })
  }).finally(() => {
    worker.terminate()
    signal.removeEventListener('abort', stop)
  })
}
