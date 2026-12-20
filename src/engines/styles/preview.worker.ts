import { processStyle } from './renderer'
import type { PreviewJob } from './queue'
self.onmessage = ({ data }: { data: PreviewJob }) => {
  const start = performance.now()
  const { id, p, style, fill } = data
  processStyle(p, style, fill)
  self.postMessage(
    { id, data: p.data, ms: performance.now() - start },
    { transfer: [p.data.buffer] },
  )
}
