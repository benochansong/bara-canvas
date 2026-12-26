import type { Grade } from '../grade/model'
import { bake } from './bake'
self.onmessage = (e: MessageEvent<{ grade: Grade; n: number }>) => {
  try {
    const t = bake(e.data.grade, e.data.n, true)
    self.postMessage(t, { transfer: [t.data] })
  } catch {
    self.postMessage(null)
  }
}
