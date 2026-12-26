import { z } from 'zod'
export const plots = [
  'Waveform',
  'RGB Parade',
  'Vectorscope',
  'Histogram',
  'CIE',
  'Exposure',
  'RGB Wave',
  'YCbCr',
  'Alpha',
  'Chroma',
  'Gamut',
  'Clipping',
  'Balance',
  'Saturation',
] as const
export type Plot = (typeof plots)[number]
export const channels = [
  'Signal',
  'R',
  'G',
  'B',
  'Y′',
  'Cb',
  'Cr',
  'Alpha',
  'Magnitude',
  'Y',
  'Lightness',
  'Hue',
  'HSV',
  'HSL',
  'OK C',
  'Lab C',
] as const
export type Channel = (typeof channels)[number]
export const bases = ['Y′', 'Y', 'Lightness', 'R', 'G', 'B', 'RGB'] as const
export const matrices = ['709', '601', '2020'] as const
export const targets = ['sRGB', 'P3', '2020', 'Adobe RGB', 'DCI-P3', 'Custom'] as const
export const qualities = ['Draft', 'Balanced', 'High', 'Full'] as const
export const units = ['IRE', '%', '0–1', '8', '10', '12', '16'] as const
export const overlays = [
  'None',
  'False',
  'Zebra',
  'Clipping',
  'Shadow',
  'Highlight',
  'Single',
  'Gamut',
  'Skin',
  'Neutral',
  'Zone',
  'Range',
] as const
export const scenes = [
  'Final',
  'Source',
  'Before',
  'After',
  'PreGrade',
  'PostGrade',
  'PreLUT',
  'PostLUT',
] as const
export const inputs = [
  'Composite',
  'Layer',
  'Layers',
  'Selection',
  'Mask',
  'Pattern',
  'External',
] as const
export const modes = ['Side', 'Split', 'Over', 'Difference'] as const
export const layouts: Plot[][] = [
  [plots[0]],
  ['Waveform', 'Vectorscope'],
  plots.slice(0, 3),
  plots.slice(0, 4),
  ['Waveform', 'Vectorscope', 'CIE', 'Gamut'],
  plots.slice(0, 6),
]
const number = z.number().finite(),
  int = (min: number, max: number) => number.int().min(min).max(max),
  fraction = number.min(0).max(1),
  color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const settings = z
  .object({
    matrix: z.enum(matrices),
    basis: z.enum(bases),
    unit: z.enum(units),
    limited: z.boolean(),
    alpha: z.enum(['Weighted', 'Visible', 'All']),
    quality: z.enum(qualities),
    gpu: z.boolean(),
    target: z.enum(targets),
    custom: z.array(fraction).length(6),
    epsilon: number.min(0).max(0.05),
    bins: int(2, 4096),
    resolution: int(64, 512),
    black: fraction,
    shadow: fraction,
    high: fraction,
    white: fraction,
    neutral: fraction,
    clip: fraction,
    uv: z.boolean(),
    skin: number.min(-180).max(180),
    tolerance: number.min(0).max(180),
    bar: fraction,
  })
  .strict()
  .refine((o) => o.black <= o.shadow && o.shadow <= o.high && o.high <= o.white && o.clip < 0.5)
export type Options = z.infer<typeof settings>
export const defaults: Options = {
  matrix: '709',
  basis: 'Y′',
  unit: 'IRE',
  limited: false,
  alpha: 'Weighted',
  quality: 'Balanced',
  target: 'sRGB',
  epsilon: 0.00001,
  bins: 256,
  resolution: 256,
  black: 0.05,
  shadow: 0.25,
  high: 0.75,
  white: 0.95,
  clip: 0,
  neutral: 0.035,
  uv: false,
  skin: 123,
  tolerance: 10,
  bar: 0.75,
  gpu: false,
  custom: [0.64, 0.33, 0.3, 0.6, 0.15, 0.06],
}
export const orders = ['RGB', 'RBG', 'GRB', 'GBR', 'BGR', 'BRG'] as const
export const densities = ['Log', 'Linear', 'Root', 'Max', 'Fixed'] as const
export const histModes = ['Bar', 'Fill', 'Line', 'Overlay', 'Stack', 'CDF'] as const
export const traces = ['Color', 'Green', 'White', 'Heat', 'Cyan'] as const
export const falseBasis = ['Signal', 'Y′', 'Y'] as const
export const zebraModes = ['Above', 'Below', 'Between', 'Around', 'Off'] as const
const zebra = z.object({ mode: z.enum(zebraModes), value: fraction, end: fraction, color })
const band = z.object({
  end: fraction,
  color,
  name: z.string().max(60),
  description: z.string().max(240),
})
export const layout = z.object({
  plots: z.array(z.enum(plots)).min(1).max(6),
  dock: z.enum(['Bottom', 'Right', 'Top']),
  size: int(25, 75),
  split: int(20, 80),
  rows: int(20, 80),
  left: z.boolean(),
  right: z.boolean(),
})
export const visuals = z.object({
  layout,
  order: z.enum(orders),
  hist: z.enum(histModes),
  channel: z.enum(channels),
  density: z.enum(densities),
  trace: z.enum(traces),
  grid: fraction,
  labels: z.boolean(),
  brightness: number.min(0.1).max(6),
  floor: number.min(0).max(100),
  zoom: number.min(1).max(12),
  xZoom: number.min(1).max(8),
  yZoom: number.min(1).max(8),
  panX: fraction,
  panY: fraction,
  reference: fraction,
  showSkin: z.boolean(),
  showTargets: z.boolean(),
  peaks: z.boolean(),
  fps: int(0, 60),
  overlay: z.enum(overlays),
  opacity: fraction,
  z1: zebra,
  z2: zebra,
  stripe: int(1, 50),
  spacing: int(1, 80),
  angle: int(-180, 180),
  speed: int(0, 100),
  bands: z
    .array(band)
    .min(1)
    .max(24)
    .refine((b) => b.at(-1)?.end === 1 && b.every((v, i) => v.end > (b[i - 1]?.end ?? 0))),
  overflow: color,
  zone: int(0, 23),
  falseBasis: z.enum(falseBasis),
})
export type Look = z.infer<typeof visuals>
export const schemes = {
  'BARA Standard': [5, 15, 35, 45, 65, 80, 95, 100],
  Shadow: [1, 3, 5, 10, 15, 20, 30, 100],
  Highlight: [70, 80, 85, 90, 95, 98, 99, 100],
  Contrast: [2, 10, 20, 40, 60, 80, 90, 100],
  Product: [8, 18, 28, 38, 55, 70, 90, 100],
  Landscape: [4, 12, 30, 45, 60, 75, 90, 100],
  Cinematic: [3, 12, 25, 40, 55, 70, 88, 100],
}
export function bands(k: keyof typeof schemes) {
  return schemes[k].map((end, i) => ({
    end: end / 100,
    color: ['#843cff', '#1855ee', '#00c5cc', '#46ba54', '#969696', '#ff9acb', '#ffdf40', '#ff3838'][
      i
    ]!,
    name: 'Z' + (i + 1),
    description: '',
  }))
}
export const look: Look = {
  layout: {
    plots: layouts[3]!,
    size: 50,
    split: 50,
    rows: 50,
    dock: 'Bottom',
    left: true,
    right: true,
  },
  order: 'RGB',
  hist: 'Overlay',
  channel: 'Signal',
  density: 'Log',
  trace: 'Color',
  grid: 0.35,
  labels: true,
  brightness: 1.4,
  floor: 0,
  zoom: 1,
  xZoom: 1,
  yZoom: 1,
  panX: 0.5,
  panY: 0.5,
  reference: 0.5,
  showSkin: true,
  showTargets: true,
  peaks: true,
  fps: 15,
  overlay: 'None',
  opacity: 0.85,
  z1: { mode: 'Above', value: 0.95, end: 1, color: '#ffdd45' },
  z2: { mode: 'Below', value: 0.05, end: 0.1, color: '#46d8ff' },
  stripe: 4,
  spacing: 5,
  angle: 45,
  speed: 0,
  bands: bands('BARA Standard'),
  overflow: '#ff00ff',
  zone: 0,
  falseBasis: 'Signal',
}
export const roiSchema = z.object({
  shape: z.enum(['Full', 'Rectangle', 'Ellipse', 'Polygon', 'Profile']),
  x: fraction,
  y: fraction,
  w: fraction,
  h: fraction,
  points: z.array(z.tuple([fraction, fraction])).max(128),
})
export type Roi = z.infer<typeof roiSchema>
export const entire: Roi = { shape: 'Full', x: 0.1, y: 0.1, w: 0.8, h: 0.8, points: [] }
export type ScopeSource = {
  id: string
  sourceRevision: string
  documentId?: string
  sourceType: string
  name: string
  layerId?: string
  pipelineStage: string
  width: number
  height: number
  region: Roi
  colorSpace: 'sRGB'
  transferFunction: 'sRGB'
  signalRange: 'Full'
  bitDepth: 8
  alphaMode: 'Straight'
  frameId?: string
  profile?: string
}
export type Range = { plot: Plot; channel: Channel; x: number; y: number; x2: number; y2: number }
export type Point = [number, number]
