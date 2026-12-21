import { editMask, projectedMask } from '../engines/masks/raster'
import type { Layer } from '../core/layer/model'
import type { Mask } from '../engines/selection/mask'

export type MaskJob = {
  layer: Layer
  width: number
  height: number
  selection?: Mask
  effective?: boolean
  fill?: number | 'invert'
}
self.onmessage = ({ data }: MessageEvent<MaskJob>) => {
  const { layer, selection, fill } = data,
    m = layer.pasteMask!
  const result =
    fill === undefined
      ? projectedMask(data, layer, m, data.effective)
      : editMask(layer, m, selection, fill)
  self.postMessage(result === m ? null : result)
}
