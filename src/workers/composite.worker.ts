import { compose } from '../engines/composite/render'
import { register } from '../engines/composite/alignment'
self.onmessage = ({ data: { id, op, d, max, view } }) => {
  const progress = (value: number) => self.postMessage({ id, value })
  try {
    if (op === 'register')
      self.postMessage({
        id,
        result: register(d.items, d.reference, d.options.alignment, progress),
      })
    else {
      const result = compose(d, max, view, progress)
      self.postMessage({ id, result }, { transfer: [result.image.data.buffer] })
    }
  } catch (e) {
    self.postMessage({ id, error: e instanceof Error ? e.message : 'chError' })
  }
}
