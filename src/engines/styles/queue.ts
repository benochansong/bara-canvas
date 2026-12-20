import { processStyle, type Plane } from './renderer'
import type { Style } from './model'
export type PreviewJob = { id: number; p: Plane; style: Style; fill: number }
type Task = PreviewJob & { paint: (a: Uint8ClampedArray) => void; dead: boolean }
let worker: Worker | undefined,
  active: Task | undefined,
  revision = 0,
  timer: number | undefined
const pending: Task[] = []
export const workerStats = { ms: 0, done: 0, cancelled: 0, stale: 0, fallbacks: 0 }
function next() {
  if (active) return
  const task = pending.shift()
  if (!task) {
    timer = window.setTimeout(() => {
      worker?.terminate()
      worker = undefined
    }, 1200)
    return
  }
  active = task
  function finish(a: Uint8ClampedArray) {
    if (active !== task) return
    if (!task!.dead) {
      task!.paint(a)
      workerStats.done++
    } else workerStats.stale++
    active = undefined
    next()
  }
  function fallback() {
    worker?.terminate()
    worker = undefined
    workerStats.fallbacks++
    if (!task!.dead) processStyle(task!.p, task!.style, task!.fill)
    finish(task!.p.data)
  }
  try {
    worker ??= new Worker(new URL('./preview.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = fallback
    worker.onmessage = ({ data }) => {
      if (data.id === task.id) {
        workerStats.ms = data.ms
        finish(data.data)
      }
    }
    const { id, p, style, fill } = task,
      bytes = p.data.slice()
    worker.postMessage({ id, p: { ...p, data: bytes }, style, fill }, [bytes.buffer])
  } catch {
    fallback()
  }
}
export function enqueue(p: Plane, style: Style, fill: number, paint: Task['paint']) {
  window.clearTimeout(timer)
  const task = { p, style, fill, paint, dead: false, id: ++revision }
  if (p.width > 100) pending.unshift(task)
  else pending.push(task)
  next()
  return () => {
    task.dead = true
    const i = pending.indexOf(task)
    if (i >= 0) {
      pending.splice(i, 1)
      workerStats.cancelled++
    }
  }
}
