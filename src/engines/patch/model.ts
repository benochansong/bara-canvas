import { transform, type Scope, type Quality } from '../clone/mapping'
import type { Mask, Mode } from '../selection/mask'
import type { Bounds } from '../../core/types/geometry'
import type { Pixels, Stage, Settings as Healing } from '../healing/model'

export const tools = ['ptFree', 'ptPolygon', 'selRect', 'selEllipse', 'ptMoveMask'] as const
export const outputs = ['hlActive', 'hlNew', 'ptDuplicate', 'hlRetouch', 'ptMasked'] as const
export const modes = ['ptSource', 'ptDestination'] as const
export const uses = ['ptRemoval', 'ptInpaint', 'ptTexture'] as const
export const areas = ['hlAuto', 'selRect', 'hlCustom', 'ptAll'] as const
export const guards = ['ptBoth', 'ptTarget', 'ptExclude'] as const
export const angles = ['ptNone', 'ptLow', 'hlMedium', 'ptHigh', 'ptFull'] as const
export const mirrors = ['ptNone', 'ptHorizontal', 'ptVertical', 'ptBoth'] as const
export const colors = ['ptNone', 'ptDefault', 'ptHigh', 'ptStrong'] as const
export const views = [
  'ptPair',
  'ptOriginal',
  'ptResult',
  'ptVertical',
  'ptHorizontal',
  'difference',
  'ptConfidence',
  'ptUsage',
  'ptSample',
  'ptProtected',
] as const
export function defaults() {
  return {
    ...transform(),
    scope: 'clCurrent' as Scope,
    interpolation: 'clLinear' as Quality,
    mode: 'ptSource' as (typeof modes)[number],
    tool: 'ptFree' as (typeof tools)[number],
    operation: 'replace' as Mode,
    aa: true,
    feather: 2,
    opacity: 100,
    structure: 4,
    color: 5,
    output: 'hlNew' as (typeof outputs)[number],
    protectAlpha: true,
    review: true,
    auto: false,
    aware: false,
    intent: 'ptInpaint' as (typeof uses)[number],
    grow: 3,
    area: 'hlAuto' as (typeof areas)[number],
    guard: 'ptBoth' as (typeof guards)[number],
    angle: 'ptNone' as (typeof angles)[number],
    scale: false,
    mirror: 'ptNone' as (typeof mirrors)[number],
    adapt: 'ptDefault' as (typeof colors)[number],
    strength: 65,
    texture: 95,
    light: 100,
    edge: true,
    repeat: 35,
    blend: 80,
    radius: 'hlAuto' as Healing['radius'],
    distance: 160,
    quality: 'hlBalanced' as Healing['quality'],
    final: 'hlHigh' as Healing['quality'],
    seed: 37,
    patch: 11,
    iterations: 3,
  }
}
export type Options = ReturnType<typeof defaults>
export type Masks = {
  selection?: Mask
  include?: Mask
  exclude?: Mask
  invert?: boolean
  protection?: Mask
}
export type Draft = Masks & { o: Options }
export type Input = {
  field: Pixels
  box: Bounds
  manual?: Pixels
  mask: Uint8Array
  allowed: Uint8Array
  protected: Uint8Array
  o: Options
  radius: number
}
export type Progress = {
  stage: Stage | 'ptSynthesis' | 'ptPreparing' | 'ptRender'
  level?: number
  iteration?: number
}
export type FillResult = {
  box: Bounds
  field: Bounds
  rgb: Uint8ClampedArray
  coverage: Float32Array
  requested: Uint8Array
  confidence: Uint8Array
  usage: Uint16Array
  offsets: Int32Array
  score: number
  boundary: number
  missing: number
  fallback: boolean
  quality: Options['quality']
  seed: number
  searchMs: number
  voteMs: number
  time: number
  iterations: number
  levels: number
  bytes: number
}
export type Task = {
  taskId: number
  sessionId: string
  documentId: string
  sourceRevision: number
  targetRevision: number
  revision: number
  input: Input
}
export type Reply = Pick<Task, 'taskId' | 'revision'> & {
  result?: FillResult
  error?: string
  progress?: Progress
}
