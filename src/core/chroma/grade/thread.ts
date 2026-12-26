import { proxy } from './pipeline'
import type { Task } from './worker'
self.onmessage = (e: MessageEvent<Task>) => {
  const { data, g, w, h, width, height, view } = e.data,
    result = proxy(data, g, w, h, width, height, view)
  self.postMessage(result, { transfer: [result.buffer] })
}
