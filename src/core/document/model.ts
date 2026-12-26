import type { Link } from '../layer/links'
import type { LayerComp } from '../layer/comps'
import { layerDefaults, type Layer } from '../layer/model'
import type { Size } from '../types/geometry'

export type Background = 'transparent' | 'white' | 'black' | 'customColor'
export interface DocumentSpec extends Size {
  name: string
  background: Background
  color: string
  resolution?: number
}
export const FORMAT = '1.0.0' as const
export interface RasterDocument extends Size {
  themeBook?: import('../chroma/theme/model').Book
  gradients?: import('../chroma/gradient/model').Definition[]
  palettes?: import('../chroma/palette/model').Palette[]
  harmony?: import('../chroma/harmony/model').Harmony
  chroma?: import('../chroma/profile').Profile
  channels?: import('../../engines/channels/model').Channels
  marquee?: import('../../engines/selection/mask').Selection
  vectors?: import('../../engines/vector/model').Vectors
  precision?: import('../../engines/precision/model').Precision
  projectId: string
  resolution: number
  resolutionUnit: 'ppi'
  backgroundColor: string | null
  lastSavedAt: number | null
  revision: number
  savedRevision: number | null
  formatVersion: typeof FORMAT
  metadata: Record<string, string>
  id: string
  name: string
  colorMode: 'RGB'
  bitDepth: 8
  background: Background
  layers: Layer[]
  links?: Link[]
  comps?: LayerComp[]
  globalLight?: import('../../engines/styles/model').Light
  activeComp?: string
  activeLayerId: string
  createdAt: number
  modifiedAt: number
  dirty: boolean
}

export const MAX_SIDE = 8192
export const estimatedMiB = ({ width, height }: Size) => Math.ceil((width * height * 4) / 1024 ** 2)
export function validSize({ width, height }: Size, limit = MAX_SIDE) {
  return [width, height].every(
    (v) => Number.isInteger(v) && v >= 1 && v <= Math.min(MAX_SIDE, limit),
  )
}

export function createDocument(spec: DocumentSpec, resourceId?: string): RasterDocument {
  const { width, height, background, color } = spec
  if (!validSize(spec)) throw new RangeError('size')
  const name = spec.name.trim()
  if (!name) throw new Error('name')
  const colors = { white: '#ffffff', black: '#000000', customColor: color, transparent: null }
  const base: Layer = {
    ...layerDefaults('Background', width, height),
    type: 'background',
    resourceId: null,
    color: colors[background],
  }
  const layers: Layer[] = [base]
  if (resourceId) layers.push({ ...layerDefaults(name, width, height), type: 'image', resourceId })
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    name,
    width,
    height,
    colorMode: 'RGB',
    bitDepth: 8,
    background,
    layers,
    activeLayerId: layers[layers.length - 1]!.id,
    createdAt: now,
    modifiedAt: now,
    dirty: !resourceId,
    projectId: crypto.randomUUID(),
    resolution: spec.resolution ?? 72,
    resolutionUnit: 'ppi',
    backgroundColor: colors[background],
    lastSavedAt: null,
    revision: 1,
    savedRevision: null,
    formatVersion: FORMAT,
    metadata: {},
  }
}
