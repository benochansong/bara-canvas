import { Engine, type Query, type Result } from './engine'
import type { Pixels } from './edges'
import type { Bounds } from '../../core/types/geometry'
import type { Read } from './atlas'
export type Out = {
  id: number
  ask?: { box: Bounds; scale: number }
  result?: Result
  error?: boolean
}
export type In = { id: number; job?: Query; pixels?: Pixels }
export class Client {
  private worker?: Worker
  private fallback?: Engine
  private serial = 0
  private reject?: (e: Error) => void
  private controller = new AbortController()
  private failed = false
  private source = ''
  private revision = 0
  clear() {
    this.serial++
    this.controller.abort()
    this.controller = new AbortController()
    this.worker?.terminate()
    this.worker = undefined
    this.fallback?.clear()
    this.fallback = undefined
    this.reject?.(new DOMException('Cancelled', 'AbortError'))
    this.reject = undefined
  }
  async run(stamp: string, params: Omit<Query, 'revision'>, read: Read) {
    if (this.source !== stamp) {
      this.clear()
      this.source = stamp
      this.revision++
    }
    const id = ++this.serial,
      job = { ...params, revision: this.revision }
    const signal = this.controller.signal
    if (!this.failed && typeof Worker !== 'undefined') {
      try {
        const worker = (this.worker ??= new Worker(
          new URL('../../workers/magnetic.worker.ts', import.meta.url),
          { type: 'module' },
        ))
        return await new Promise<Result>((resolve, reject) => {
          this.reject = reject
          worker.onerror = (e) => {
            e.preventDefault()
            reject(Error('mgWorker'))
          }
          worker.onmessage = async ({ data }: MessageEvent<Out>) => {
            if (data.id !== id || signal.aborted) return
            if (data.ask) {
              try {
                const pixels = await read(data.ask.box, data.ask.scale)
                if (!signal.aborted) worker.postMessage({ id, pixels }, [pixels.data.buffer])
              } catch (e) {
                worker.terminate()
                this.worker = undefined
                reject(e)
              }
            } else if (data.result) resolve(data.result)
            else reject(Error('mgSourceError'))
          }
          worker.postMessage({ id, job })
        })
      } catch (e) {
        signal.throwIfAborted()
        if (e instanceof Error && e.message === 'mgSourceError') throw e
        this.worker?.terminate()
        this.worker = undefined
        this.failed = true
      } finally {
        if (id === this.serial) this.reject = undefined
      }
    }
    this.fallback ??= new Engine()
    return this.fallback.run(job, read, signal)
  }
}
