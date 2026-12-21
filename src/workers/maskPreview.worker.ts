import { calculate, type Work } from '../engines/masks/studio'
self.onmessage = ({ data }: MessageEvent<Work>) => {
  const { id, job, document, revision, mask } = data
  const result = calculate(data)
  const buffers = result.patches.flatMap((p) =>
    p.data instanceof Uint8Array ? [p.data.buffer] : [],
  )
  self.postMessage({ id, job, document, revision, maskId: mask.id, result }, { transfer: buffers })
}
