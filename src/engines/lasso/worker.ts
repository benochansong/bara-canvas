import { solve, type Job } from './raster'
export type Result = ReturnType<typeof solve>
let worker: Worker | undefined,
  serial = 0,
  abort: (() => void) | undefined
export function stop() {
  serial++
  worker?.terminate()
  worker = undefined
  abort?.()
  abort = undefined
}
export async function calculate(job: Job) {
  stop()
  const id = serial
  if (
    typeof Worker === 'undefined' ||
    (job.points.length < 1500 && job.width * job.height < 1048576)
  )
    return solve(job)
  try {
    return await new Promise<Result | undefined>((resolve, reject) => {
      abort = () => resolve(undefined)
      worker = new Worker(new URL('../../workers/lasso.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = ({ data }) => {
        if (serial !== id || data.id !== id) return
        if (data.error) reject(Error(data.error))
        else resolve(data.result)
      }
      worker.onerror = () => reject(Error('lpWorker'))
      worker.postMessage({ id, job })
    })
  } catch (e) {
    if (serial !== id) return
    if (e instanceof Error && ['lpInvalid', 'lpEmpty', 'lpLimit'].includes(e.message)) throw e
    return solve(job)
  } finally {
    if (serial === id) stop()
  }
}
