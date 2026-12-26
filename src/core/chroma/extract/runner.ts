import type { Analysis } from './engine'
import type { Job } from './extract.worker'
import { cacheKey, type Sample, type Settings, type Source } from './settings'
import type { Target } from './map'
export type Input = {
  source: Source
  read: (y: number, height: number) => Sample
  dispose?: () => void
}
export type Preview = {
  width: number
  height: number
  data: Uint8ClampedArray
  coverage: Uint8Array
}
export type Result = { r: Analysis; preview?: Preview; thumbnail?: string }
export const running = { workers: 0 }
const cache = new Map<string, Result>()
export function cached(source: Source, o: Settings) {
  return cache.get(cacheKey(source, o))
}
export function clearCache() {
  cache.clear()
}
export function shrink(width: number, height: number) {
  const scale = Math.min(1, 640 / Math.max(width, height)),
    w = Math.max(1, Math.round(width * scale)),
    h = Math.max(1, Math.round(height * scale))
  const preview = {
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4),
    coverage: new Uint8Array(w * h),
  }
  let j = 0
  function add({ data, y, coverage }: Sample) {
    while (j < h) {
      const srcY = Math.floor(((j + 0.5) * height) / h) - y
      if (srcY >= data.length / (width * 4)) break
      for (let i = 0; i < w; i++) {
        const k = srcY * width + Math.floor(((i + 0.5) * width) / w),
          dest = j * w + i
        for (let c = 0; c < 4; c++) preview.data[dest * 4 + c] = data[k * 4 + c]!
        preview.coverage[dest] = coverage?.[k] ?? 255
      }
      j++
    }
  }
  function url() {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    el.getContext('2d')!.putImageData(new ImageData(preview.data, w, h), 0, 0)
    return el.toDataURL()
  }
  return { preview, add, url }
}
export async function processInput(
  input: Input,
  o: Settings,
  signal: AbortSignal,
  progress: (v: number) => void,
  target?: Target,
) {
  const start = performance.now(),
    { source } = input,
    { width, height } = source
  const job: Job = { id: crypto.randomUUID(), source, o, target }
  let worker: Worker | undefined
  try {
    signal.throwIfAborted()
    const match = !target && cached(source, o)
    if (match) return { result: match, hit: true }
    if (
      ![width, height].every((n) => Number.isInteger(n) && n >= 1 && n <= 32768) ||
      width * height > 100000000
    )
      throw Error('size')
    const small = shrink(width, height),
      values = target ? new Uint8Array(width * height) : undefined
    const w = (worker = new Worker(new URL('./extract.worker.ts', import.meta.url), {
      type: 'module',
    }))
    running.workers++
    function send<T>(data: Job | Sample | 'end', transfer: Transferable[] = []) {
      return new Promise<T>((resolve, reject) => {
        signal.throwIfAborted()
        const cancel = () => reject(signal.reason)
        signal.addEventListener('abort', cancel, { once: true })
        const off = () => signal.removeEventListener('abort', cancel)
        w.onmessage = (e) => {
          off()
          if (e.data.error || e.data.id !== job.id) reject(Error(e.data.error || 'worker'))
          else resolve(e.data.value)
        }
        w.onmessageerror = w.onerror = () => {
          off()
          reject(Error('worker'))
        }
        w.postMessage(data, transfer)
      })
    }
    await send(job)
    for (let y = 0; y < height; y += 128) {
      signal.throwIfAborted()
      const block = input.read(y, Math.min(128, height - y))
      if (!target) small.add(block)
      const slice = await send<Uint8Array>(
        block,
        block.coverage ? [block.data.buffer, block.coverage.buffer] : [block.data.buffer],
      )
      if (values) values.set(slice, y * width)
      progress(Math.min(1, (y + 128) / height) * 0.94)
    }
    const r = await send<Analysis>('end')
    signal.throwIfAborted()
    if (values) return { values }
    const result = { r, preview: small.preview, thumbnail: small.url() }
    r.elapsedTime = performance.now() - start
    cache.set(cacheKey(source, o), result)
    if (cache.size > 5) cache.delete(cache.keys().next().value!)
    return { result, hit: false }
  } finally {
    worker?.terminate()
    if (worker) running.workers--
    input.dispose?.()
  }
}
