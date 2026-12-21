import {
  pens,
  plots,
  comparisons,
  type Config,
  type Hints,
  type Evidence,
} from '../matting/settings'
import type { Mask, Mode } from '../selection/mask'
import type { Bounds, Point } from '../../core/types/geometry'
import type { Mark } from '../quick/settings'
import type { Matte } from '../modify/settings'
export const tools = [
  'smQuick',
  'smRefine',
  'smBrush',
  'smFree',
  'smPolygon',
  'smHybrid',
  'smHand',
  'smZoom',
  ...pens,
] as const
export type Tool = (typeof tools)[number]
export const views = [
  'smOnion',
  'moAnts',
  'smOverlay',
  'moBlackBg',
  'moWhiteBg',
  'moBW',
  'smLayers',
  'moTransparent',
  'smCustom',
  'smSplit',
  ...plots,
] as const
export const compares = ['moSplitX', 'moSplitY', 'moPair', 'smBefore', 'smAfter'] as const
export const outputs = [
  'smSelection',
  'smMask',
  'smNew',
  'smNewMask',
  'smDoc',
  'smDocMask',
  'smPNG',
] as const
export const modes = ['smAdd', 'smSubtract', 'smReplace', 'smFG', 'smBG', 'smErase'] as const
export const matteOps = ['smOff', 'moDefringe', 'moWhite', 'moBlack'] as const
export const diagnostic = [
  'smOff',
  'smRadiusMap',
  'moTrimap',
  'smConfidence',
  'smDetail',
  'smHair',
  'smAffected',
] as const
export const initView = () => ({
  mode: 'smOnion' as (typeof views)[number],
  split: 'moSplitX' as (typeof compares)[number],
  position: 0.5,
  swap: false,
  before: false,
  transparency: 50,
  color: '#ff354d',
  opacity: 50,
  selected: false,
  invert: false,
  custom: '#63758e',
  recent: [] as string[],
  grid: 12,
  light: false,
  protections: true,
  hintOpacity: 65,
  left: 'mtSelection' as (typeof comparisons)[number],
  right: 'mtComposite' as (typeof comparisons)[number],
  diagnostic: 'smOff' as (typeof diagnostic)[number],
})
export type Display = ReturnType<typeof initView>
export const defaults = {
  radius: 0,
  smart: false,
  min: 1,
  max: 24,
  sensitivity: 50,
  smooth: 0,
  feather: 0,
  contrast: 0,
  shift: 0,
  islands: 0,
  holes: 0,
  jagged: 0,
  thin: false,
  noise: 0,
  matte: 'smOff' as Matte | 'smOff',
  decontaminate: false,
  amount: 65,
  reach: 6,
  luma: true,
  safe: true,
}
export type Settings = typeof defaults
export const brushDefaults = {
  size: 40,
  hardness: 75,
  spacing: 15,
  opacity: 100,
  flow: 100,
  smoothing: 15,
  pressure: true,
  strength: 100,
  radius: 12,
  mode: 'smAdd' as (typeof modes)[number],
  all: false,
  enhance: true,
  operation: 'add' as Mode,
}
export type Brush = typeof brushDefaults
export type Stroke = { tool: Tool; brush: Brush; points: Mark[] }
export const initOutput = () => ({
  target: 'smSelection' as (typeof outputs)[number],
  hide: true,
  replace: false,
  trim: false,
  padding: 0,
  scale: 100,
  name: 'Cutout',
  transparent: true,
  background: '#ffffff',
  resolution: true,
  profile: true,
  finalAlpha: false,
})
export type Output = ReturnType<typeof initOutput>
export type Frame = Hints & {
  mat?: Config
  baseline?: Analysis
  working: Mask
  fg: Mask
  bg: Mask
  settings: Settings
}
export type Patch = Bounds & { data: Uint8ClampedArray }
export type Analysis = {
  evidence?: Evidence
  mask: Mask
  guide?: Mask
  patches: Patch[]
  pixels: number
  bytes: number
}
export type Job = {
  sessionId: string
  documentId: string
  taskId: number
  revision: number
  sourceRevision: string
  processingRegion: Bounds
  plot?: Display['mode']
  final?: boolean
  draftScale?: number
  priority: 'stroke' | 'preview'
  frame: Frame
  stroke?: Stroke
  diagnostic: Display['diagnostic']
  finalAlpha: boolean
}
export type Reply = { frame?: Frame; result?: Analysis }
export const hasColor = (s: Settings) => s.decontaminate || s.matte !== 'smOff'
export const mark = (p: Point, pressure = 1): Mark => ({ ...p, pressure, time: performance.now() })
