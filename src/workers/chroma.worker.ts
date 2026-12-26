import { statistics } from '../core/chroma/batch'
self.onmessage = ({ data }: { data: { pixels: Uint8ClampedArray; raw: boolean } }) => {
  const result = statistics(data.pixels, data.raw)
  self.postMessage(result, { transfer: [result.bins.buffer] })
}
