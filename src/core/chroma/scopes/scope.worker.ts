import { begin, type Job } from './job'
import type { Tile } from './engine'
let current: ReturnType<typeof begin>
self.onmessage = async (e: MessageEvent<Job | Tile>) => {
  try {
    if ('source' in e.data) {
      current = begin(e.data)
      self.postMessage({ next: 0 })
    } else self.postMessage(await current.push(e.data))
  } catch {
    self.postMessage({ error: true })
  }
}
