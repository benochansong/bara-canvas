import { transform } from './extract'
self.onmessage = ({ data }) => {
  try {
    const out = transform(data.pixels, data.edit)
    postMessage(out, { transfer: [out.data.buffer] })
  } catch (e) {
    postMessage({ error: (e as Error).message })
  }
}
