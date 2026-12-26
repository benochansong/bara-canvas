import type { Definition } from './model'
import type { Size } from '../../types/geometry'
export const tasks = { active: 0 }
export async function render(
  g: Definition,
  size: Size,
  signal: AbortSignal,
  write: (pixels: Uint8ClampedArray<ArrayBuffer>, y: number, height: number) => void,
  aa = true,
) {
  signal.throwIfAborted()
  const w = new Worker(new URL('./gradient.worker.ts', import.meta.url), { type: 'module' })
  let abort = () => {}
  tasks.active++
  try {
    await new Promise<void>((resolve, reject) => {
      let y = 0
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      function send(buffer?: ArrayBuffer) {
        const height = Math.min(128, size.height - y)
        w.postMessage({ g: y ? undefined : g, size, y, height, buffer, aa }, buffer ? [buffer] : [])
      }
      w.onmessage = (e) => {
        try {
          signal.throwIfAborted()
          if (e.data.error) throw Error(e.data.error)
          const pixels = e.data.pixels,
            height = pixels.length / 4 / size.width
          write(pixels, y, height)
          y += height
          if (y === size.height) {
            signal.removeEventListener('abort', abort)
            resolve()
          } else send(pixels.buffer)
        } catch (e) {
          reject(e)
        }
      }
      w.onmessageerror = w.onerror = () => reject(Error('worker'))
      send()
    })
  } finally {
    signal.removeEventListener('abort', abort)
    tasks.active--
    w.terminate()
  }
}
export async function image(
  g: Definition,
  s: Size,
  signal: AbortSignal,
  aa = true,
  progress?: (n: number) => void,
) {
  if (s.width * s.height > 67108864 || s.width > 8192 || s.height > 8192) throw Error('size')
  const el = document.createElement('canvas')
  el.width = s.width
  el.height = s.height
  const ctx = el.getContext('2d')!
  try {
    await render(
      g,
      { width: s.width, height: s.height },
      signal,
      (pixels, y, h) => {
        ctx.putImageData(new ImageData(pixels, s.width, h), 0, y)
        if (ctx.isContextLost?.()) throw Error('memory')
        progress?.((y + h) / s.height)
      },
      aa,
    )
    return el
  } catch (e) {
    el.width = 0
    throw e
  }
}
