import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import type { Bounds, Size } from '../../core/types/geometry'
import type { View } from './coordinates'

export type TileSize = 256 | 512 | 1024
export interface DisplaySettings {
  quality: 'automatic' | 'smooth' | 'pixelated'
  smoothing: 'balanced' | 'high'
  wheel: 'pointer' | 'center'
  grid: 'light' | 'dark' | 'solid'
  checker: 4 | 8 | 16
  solid: string
  background: string
  tiles: 'autoTiles' | 'alwaysTiles' | 'off'
  tileSize: TileSize
  limit: number
  navigator: boolean
  diagnostics: boolean
}
export const defaults: DisplaySettings = {
  quality: 'automatic',
  smoothing: 'balanced',
  wheel: 'pointer',
  grid: 'light',
  checker: 8,
  solid: '#ffffff',
  background: '#2c2c2c',
  tiles: 'autoTiles',
  tileSize: 512,
  limit: 96,
  navigator: true,
  diagnostics: false,
}
export interface Frame {
  session: string
  doc: RasterDocument
  area: Size
  dpr: number
  view: View
  settings: DisplaySettings
  target: 'stage' | 'navigator' | 'thumbnail'
  layer?: Layer
}
export type Damage =
  { kind: 'document' | 'viewport' } | { kind: 'region'; rects: Bounds[]; layers: string[] }
export interface Capabilities {
  backend: string
  gpuBackend: boolean
  maxBufferSide: number
}
export interface RenderResult {
  partial: boolean
  visibleTiles: number
  fallback: boolean
  compositions: number
}
export interface Renderer {
  initialize(canvas: HTMLCanvasElement): void
  resize(area: Size, dpr: number): void
  render(frame: Frame): RenderResult
  invalidate(damage: Damage): void
  clear(): void
  setViewport(view: View): void
  getCapabilities(): Capabilities
  dispose(): void
}
