import { filterRows, type Filter } from './filters'
import type { Size } from '../../core/types/geometry'
type Request = { source: ImageBitmap | ImageData; target: Size; method: Filter; linear: boolean }
self.onmessage = ({ data: { source, target, method, linear } }: MessageEvent<Request>) => {
  try {
    const w = source.width,
      band = 32
    const extent = { width: w, height: source.height }
    if ('data' in source) {
      const result = new ImageData(target.width, target.height)
      const peak = filterRows(
        extent,
        target,
        method,
        linear,
        (i) => source.data.subarray(i * w * 4, (i + 1) * w * 4),
        (i, row) => {
          result.data.set(row, i * target.width * 4)
          if (i % band === band - 1 || i === target.height - 1)
            self.postMessage({ progress: (i + 1) / target.height })
        },
      )
      self.postMessage(
        { pixels: result, peak: peak + result.data.byteLength + source.data.byteLength },
        { transfer: [result.data.buffer] },
      )
      return
    }
    const from = new OffscreenCanvas(w, source.height).getContext('2d', {
      willReadFrequently: true,
    })
    const canvas = new OffscreenCanvas(target.width, target.height),
      ctx = canvas.getContext('2d')
    if (!from || !ctx) throw Error()
    // Read back the input once. Redrawing the GPU bitmap for each band can trigger full texture copies.
    from.drawImage(source, 0, 0)
    source.close()
    let start = -1,
      data: Uint8ClampedArray
    const output = ctx.createImageData(target.width, band)
    const peak = filterRows(
      extent,
      target,
      method,
      linear,
      (i) => {
        const top = i - (i % band)
        if (top !== start) {
          data = from.getImageData(0, top, w, band).data
          start = top
        }
        return data.subarray((i - top) * w * 4, (i - top + 1) * w * 4)
      },
      (i, bytes) => {
        output.data.set(bytes, (i % band) * target.width * 4)
        if (i % band === band - 1 || i === target.height - 1) {
          ctx.putImageData(output, 0, i - (i % band))
          self.postMessage({ progress: (i + 1) / target.height })
        }
      },
    )
    if (ctx.isContextLost?.() || from.isContextLost?.()) throw Error()
    from.canvas.width = 0
    const result = canvas.transferToImageBitmap()
    self.postMessage({ result, peak: peak + (target.width + w) * band * 4 }, { transfer: [result] })
  } catch {
    self.postMessage({ error: true })
  } finally {
    if ('close' in source) source.close()
  }
}
