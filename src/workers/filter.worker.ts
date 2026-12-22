import { frame, run } from '../engines/filters/engine'
import type { Job } from '../engines/filters/jobs'
self.onmessage = ({ data: job }: MessageEvent<Job>) => {
  const { key, bytes, width, scale, stack } = job
  try {
    const data = run(frame(bytes, width, scale), stack, undefined, (progress) =>
      self.postMessage({ key, progress }),
    )
    self.postMessage({ key, data }, { transfer: [data.buffer] })
  } catch {
    self.postMessage({ key, error: true })
  }
}
