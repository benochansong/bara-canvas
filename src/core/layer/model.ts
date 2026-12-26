import type { ClipRef, ClipMode } from './clipping'
import type { Effect } from './effects'
import type { Bounds } from '../types/geometry'
import type { Affine, BlendMode } from './blend'
export const labels = [
  'none',
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
  'gray',
] as const
export type Label = (typeof labels)[number]
export const locks = [
  'locked',
  'positionLock',
  'pixelLock',
  'alphaLock',
  'transformLock',
  'effectLock',
] as const
export type Lock = (typeof locks)[number]
export const MAX_NODES = 1024
interface LayerBase extends Bounds {
  gradientFill?: import('../chroma/gradient/model').Definition
  exposureBlend?: import('../../engines/luma/exposure').Stack
  compositeSession?: import('../../engines/composite/model').Session
  filterStack?: import('../../engines/filters/model').Stack
  localFilter?: import('../../engines/local/model').FilterLayer
  retouch?: import('../../engines/retouch/model').RetouchLayer
  vectorMask?: import('../../engines/vector/model').Vector
  pasteMask?: import('../../engines/clipboard/mask').AlphaMask
  id: string
  name: string
  visible: boolean
  opacity: number
  fillOpacity: number
  schemaVersion: 1
  smart?: import('../../engines/smart/model').Smart
  style?: import('../../engines/styles/model').Style
  effects?: Effect[]
  clip?: ClipRef
  clipView?: ClipMode
  composition?: 'isolated' | 'passThrough'
  transformLock: boolean
  effectLock: boolean
  locked: boolean
  parentId: string | null
  label: Label
  positionLock: boolean
  pixelLock: boolean
  alphaLock: boolean
  createdAt: number
  modifiedAt: number
  contentRevision: number
  thumbnailRevision: number
  transform: Affine
  projection?: [number, number]
  pivot?: { x: number; y: number }
  interpolation?: 'automatic' | 'nearest' | 'bilinear' | 'highQuality'
  transformVersion?: 1
  transformRevision?: number
  metadata: Record<string, string>
  blending?: import('../../engines/blend/settings').Blending
  blendView?: import('../../engines/blend/settings').CoverageView
  blendMode: BlendMode
}
export type Layer = LayerBase &
  (
    | { type: 'background'; color: string | null; resourceId: null }
    | { type: 'image'; resourceId: string }
    | { type: 'raster'; resourceId: string | null }
    | { type: 'group'; resourceId: null }
    | {
        type: 'adjustment'
        resourceId: null
        adjustment: import('../../engines/adjust/model').Adjustment
        parameterVersion: 1
        processingVersion: 1
        compare?: import('../../engines/adjust/render').Comparison
      }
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
    fillOpacity: 1,
    schemaVersion: 1,
    transformLock: false,
    effectLock: false,
    locked: false,
    parentId: null,
    label: 'none',
    positionLock: false,
    pixelLock: false,
    alphaLock: false,
    createdAt: Date.now(),
    modifiedAt: Date.now(),
    contentRevision: 0,
    thumbnailRevision: 0,
    transform: [1, 0, 0, 1, 0, 0],
    metadata: {},
    blendMode: 'normal',
  }
}
