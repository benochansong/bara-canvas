import type { Bounds } from '../types/geometry'
import type { Affine, BlendMode } from './blend'
interface LayerBase extends Bounds {
  id: string
  name: string
  visible: boolean
  opacity: number
  locked: boolean
  transform: Affine
  metadata: Record<string, string>
  blendMode: BlendMode
}
export type Layer = LayerBase &
  (
    | { type: 'background'; color: string | null; resourceId: null }
    | { type: 'image'; resourceId: string }
  )
export function layerDefaults(name: string, width: number, height: number): LayerBase {
  return {
    id: crypto.randomUUID(),
    name,
    width,
    height,
    x: 0,
    y: 0,
    visible: true,
    opacity: 1,
    locked: false,
    transform: [1, 0, 0, 1, 0, 0],
    metadata: {},
    blendMode: 'normal',
  }
}
