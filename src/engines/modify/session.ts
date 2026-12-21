import type { Mask } from '../selection/mask'
import type { Plan, View, MatteOptions } from './settings'
import type { Pixels } from '../magnetic/edges'
import { operation } from './pipeline'
import { band, trimap } from './morph'
export interface RefinementSession {
  original: Mask
  working: Mask
  preview?: Mask
  view: View
  tool: 'quick' | 'refine' | 'brush' | 'lasso' | 'hand' | 'zoom'
  parameters: {
    radius: number
    smartRadius: boolean
    smooth: number
    feather: number
    contrast: number
    shift: number
    preserveDetails: boolean
    decontaminate?: MatteOptions
  }
  history: Plan[]
  output: 'selection' | 'layer'
}
export interface MatteSolver {
  sample: (source: Pixels, labels: Uint8Array) => { foreground: Pixels; background: Pixels }
  estimate: (source: Pixels, labels: Uint8Array) => { alpha: Uint8Array; confidence: Float32Array }
  refine: (alpha: Uint8Array, confidence: Float32Array) => Uint8Array
  decontaminate: (source: Pixels, alpha: Uint8Array) => Pixels
}
export const refinement = { operation, band, trimap }
