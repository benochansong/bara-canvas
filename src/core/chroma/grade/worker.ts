import { proxy, type View } from './pipeline'
import type { Grade } from './model'
export type Task = {
  data: Uint8ClampedArray
  width: number
  height: number
  w: number
  h: number
  g: Grade
  view?: View
}
export const run = (o: Task) => proxy(o.data, o.g, o.w, o.h, o.width, o.height, o.view)
// A studio owns one worker and at most one outstanding render. Superseded work is cancellable.
export class PreviewJob {
  private worker?: Worker
  dispose() {
    this.worker?.terminate()
    this.worker = undefined
  }
  run(o: Task, signal: AbortSignal): Promise<Uint8ClampedArray> {
    if (typeof Worker === 'undefined') return Promise.resolve(run(o))
    return new Promise((resolve, reject) => {
      const worker = (this.worker ??= new Worker(new URL('./thread.ts', import.meta.url), {
        type: 'module',
      }))
      const close = () => {
        worker.onmessage = null
        worker.onerror = null
        signal.removeEventListener('abort', cancel)
      }
      const cancel = () => {
        close()
        this.dispose()
        reject(new Error('cancel'))
      }
      if (signal.aborted) return cancel()
      signal.addEventListener('abort', cancel)
      worker.onmessage = (e) => {
        close()
        resolve(e.data)
      }
      worker.onerror = () => {
        close()
        this.dispose()
        try {
          resolve(run(o))
        } catch (e) {
          reject(e)
        }
      }
      worker.postMessage(o)
    })
  }
}
export function resize(image: ImageData, width: number, height: number) {
  const a = document.createElement('canvas'),
    b = document.createElement('canvas')
  a.width = image.width
  a.height = image.height
  b.width = width
  b.height = height
  try {
    a.getContext('2d')!.putImageData(image, 0, 0)
    const ctx = b.getContext('2d')!
    ctx.drawImage(a, 0, 0, width, height)
    return ctx.getImageData(0, 0, width, height)
  } finally {
    a.width = b.width = 0
  }
}
