import type { Input } from '../extract/runner'
import type { Mask } from '../../../engines/selection/mask'
import type { Options, ScopeSource } from './model'
import { sampleRows, sizes } from './sampling'
import { begin, type Summary, type Reply } from './job'
import type { MaskSpec } from './mask'
export function run(
  input: Input,
  source: ScopeSource,
  options: Options,
  signal: AbortSignal,
  progress?: (n: number) => void,
): Promise<Summary>
export function run(
  input: Input,
  source: ScopeSource,
  options: Options,
  signal: AbortSignal,
  progress: undefined,
  mask: MaskSpec,
): Promise<Mask>
export function run(
  input: Input,
  source: ScopeSource,
  options: Options,
  signal: AbortSignal,
  progress?: (n: number) => void,
  mask?: MaskSpec,
) {
  return new Promise<Summary | Mask>((resolve, reject) => {
    signal.throwIfAborted()
    const { width, height } = sizes(source, mask ? 'Full' : options.quality),
      job = { source, options, width, height, mask }
    let worker: Worker | undefined,
      local: ReturnType<typeof begin> | undefined,
      closed = false
    function stop() {
      closed = true
      worker?.terminate()
      signal.removeEventListener('abort', abort)
    }
    function fail() {
      stop()
      reject(Error('scope'))
    }
    function abort() {
      stop()
      reject(new DOMException('cancel', 'AbortError'))
    }
    function handle(reply: Reply) {
      if (closed) return
      if ('error' in reply) return fail()
      if ('done' in reply) {
        stop()
        resolve(reply.done)
        return
      }
      try {
        const y = reply.next
        progress?.(y / height)
        const t = sampleRows(input, y, width, height)
        if (worker)
          worker.postMessage(t, [
            t.data.buffer,
            ...(t.coverage ? [t.coverage.buffer] : []),
          ] as Transferable[])
        else
          setTimeout(() => {
            if (!closed) void local!.push(t).then(handle, fail)
          }, 0)
      } catch {
        fail()
      }
    }
    function fallback() {
      if (closed) return
      worker?.terminate()
      worker = undefined
      try {
        local = begin({ ...job, options: { ...options, gpu: false } })
        handle({ next: 0 })
      } catch {
        fail()
      }
    }
    signal.addEventListener('abort', abort)
    try {
      worker = new Worker(new URL('./scope.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<Reply>) => handle(e.data)
      worker.onerror = (e) => {
        e.preventDefault()
        fallback()
      }
      worker.onmessageerror = fail
      worker.postMessage(job)
    } catch {
      fallback()
    }
  })
}
