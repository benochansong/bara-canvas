import { layerDefaults, type Layer } from '../layer/model'
import type { Size } from '../types/geometry'

export type Background = 'transparent' | 'white' | 'black' | 'customColor'
export interface DocumentSpec extends Size {
  name: string
  background: Background
  color: string
}
export interface RasterDocument extends Size {
  id: string
  name: string
  colorMode: 'RGB'
  bitDepth: 8
  background: Background
  layers: Layer[]
  activeLayerId: string
  createdAt: number
  modifiedAt: number
  dirty: boolean
  version: number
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
    version: 1,
  }
}
