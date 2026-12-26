import { background, type Frame } from '../../core/chroma/harmony/wheel'
self.onmessage = ({ data }: { data: { p: Frame; id: number } }) => {
  const pixels = background(data.p)
  self.postMessage({ pixels, id: data.id }, { transfer: [pixels.buffer] })
}
