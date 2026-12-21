import type { Tab } from '../../stores/workspace'
import type { Layer } from '../../core/layer/model'
import type { Action } from '../../core/commands/layers'
import type { AlphaMask } from '../clipboard/mask'
import type { Placement } from './geometry'
import { gradient, refine, type Edges, type Gradient } from './edits'
import type { Mask } from '../selection/mask'
import type { Matrix } from '../transform/matrix'
import { precompute, type Patch } from './feather'
export const previews = [
  'mxNormal',
  'lmOnly',
  'mxOnBlack',
  'mxOnWhite',
  'mxTransparent',
  'lmOverlay',
  'mxLayers',
] as const
export const comparisons = ['mxAfter', 'mxBefore', 'mxVertical', 'mxHorizontal'] as const
export type Tool =
  'mxTransform' | 'mxRefine' | 'mxGradient' | 'mxDensity' | 'mxFeather' | 'mxPreset'
export type Session = {
  id: string
  tab: Tab
  l: Layer
  source: AlphaMask
  mask: AlphaMask
  shown: AlphaMask
  kind: Tool
  action: Action
  edges: Edges
  gradient: Gradient
  lock: boolean
  previous: 'normal' | 'only' | 'overlay'
  preview: (typeof previews)[number]
  raw: boolean
  compare: (typeof comparisons)[number]
  split: number
  hold: boolean
  job: number
  pending: boolean
  finish: boolean
}
export type Transfer = {
  t: Tab
  source: AlphaMask
  from?: string
  dest: string
  placement: Placement
  action: 'mxDuplicate' | 'mxMove' | 'mxPaste'
  confirm: boolean
}
export type Work = {
  id: string
  job: number
  document: string
  revision: number
  mask: AlphaMask
  world: Matrix
  width: number
  height: number
  edges?: Edges
  gradient?: Gradient
  selection?: Mask
  warm: boolean
}
export type Result = { pixels?: Mask; patches: Patch[] }
export function calculate(v: Work): Result {
  const before = v.mask.pixels!
  const pixels = v.gradient
    ? gradient(before, v.world, v.gradient, v.selection, v.mask.inverted)
    : v.edges
      ? refine(before, v.edges, v.mask.inverted, v.world)
      : before
  const patches = v.warm ? precompute({ ...v.mask, transform: v.world, pixels }, v) : []
  return { pixels: pixels === before ? undefined : pixels, patches }
}
