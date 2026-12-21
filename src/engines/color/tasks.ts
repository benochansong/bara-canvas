import type { Read } from './sample'
import type { Pixels } from '../magnetic/edges'
import type { Bounds } from '../../core/types/geometry'
export type Execute<Q, R> = (
  q: Q,
  read: Read,
  progress: (v: number) => void,
  signal: AbortSignal,
) => Promise<R>
type Request<Q> = { id: number; job?: Q; pixels?: Pixels }
type Answer<R> = { id: number; ask?: Bounds; progress?: number; error?: string; result?: R }
export function serve<Q, R>(execute: Execute<Q, R>) {
  let pending: ((v: Pixels) => void) | undefined
  const signal = new AbortController().signal
  self.onmessage = async ({ data }: MessageEvent<Request<Q>>) => {
    const { id, job, pixels } = data
    if (pixels) {
      pending?.(pixels)
      pending = undefined
      return
    }
    if (!job) return
    const send = (v: Omit<Answer<R>, 'id'>) => self.postMessage({ id, ...v })
    try {
      const result = await execute(
        job,
        (box) =>
          new Promise((resolve) => {
            pending = resolve
            send({ ask: box })
          }),
        (progress) => send({ progress }),
        signal,
      )
      send({ result })
    } catch (e) {
      send({ error: e instanceof Error ? e.message : 'selError' })
    }
  }
}
export class Tasks<Q, R> {
  private id = 0
  private worker?: Worker
  private failed = false
  private cancel?: () => void
  private local?: Execute<Q, R>
  constructor(
    private start: () => Worker,
    private fallback: () => Execute<Q, R>,
  ) {}
  clear() {
    this.id++
    this.cancel?.()
    this.cancel = undefined
    this.worker?.terminate()
    this.worker = undefined
    this.local = undefined
  }
  async run(job: Q, read: Read, progress: (v: number) => void = () => {}) {
    if (this.cancel) this.clear()
    const id = ++this.id,
      controller = new AbortController(),
      signal = controller.signal
    try {
      if (!this.failed && typeof Worker !== 'undefined') {
        try {
          const w = (this.worker ??= this.start())
          return await new Promise<R>((resolve, reject) => {
            this.cancel = () => {
              controller.abort()
              reject(new DOMException('Cancelled', 'AbortError'))
            }
            w.onerror = (e) => {
              e.preventDefault()
              reject(Error('workerUnavailable'))
            }
            w.onmessage = async ({ data }: MessageEvent<Answer<R>>) => {
              if (data.id !== id || id !== this.id) return
              if (data.ask) {
                try {
                  const pixels = await read(data.ask)
                  if (!signal.aborted) w.postMessage({ id, pixels }, [pixels.data.buffer])
                } catch (e) {
                  // A late pixel read must never detach a newer job's Worker.
                  if (signal.aborted || this.worker !== w || id !== this.id) return
                  w.terminate()
                  this.worker = undefined
                  reject(e)
                }
              } else if (data.progress !== undefined) progress(data.progress)
              else if (data.result !== undefined) resolve(data.result)
              else reject(Error(data.error ?? 'selError'))
            }
            w.postMessage({ id, job })
          })
        } catch (e) {
          signal.throwIfAborted()
          if (this.worker && e instanceof Error && e.message !== 'workerUnavailable') throw e
          this.worker?.terminate()
          this.worker = undefined
          this.failed = true
        }
      }
      this.cancel = () => controller.abort()
      this.local ??= this.fallback()
      const result = await this.local(job, read, progress, signal)
      signal.throwIfAborted()
      return result
    } finally {
      if (id === this.id) this.cancel = undefined
    }
  }
}
export const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
