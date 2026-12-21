import type { Mask } from '../selection/mask'
export const ranges = {
  radius: [12, 1, 250, 'px'],
  min: [2, 1, 50, 'px'],
  max: [24, 1, 250, 'px'],
  density: [60, 0, 100, '%'],
  edge: [55, 0, 100, '%'],
  detail: [80, 0, 100, '%'],
  preserve: [80, 0, 100, '%'],
  transparency: [92, 0, 100, '%'],
  suppress: [45, 0, 100, '%'],
  smooth: [30, 0, 100, '%'],
  threshold: [40, 0, 100, '%'],
  strength: [100, 0, 100, '%'],
  fur: [25, 0, 100, '%'],
  length: [6, 1, 64, 'px'],
  texture: [60, 0, 100, '%'],
  soft: [40, 0, 100, '%'],
  priority: [65, 0, 100, '%'],
  furRecovery: [55, 0, 100, '%'],
  search: [30, 1, 250, 'px'],
  opacity: [0, -100, 100, '%'],
  color: [0, 0, 100, '%'],
  spillAmount: [70, 0, 100, '%'],
  similarity: [50, 0, 100, '%'],
  width: [12, 1, 250, 'px'],
  haloWidth: [5, 1, 100, 'px'],
  haloStrength: [60, 0, 100, '%'],
  guard: [70, 0, 100, '%'],
} as const
export type Field = keyof typeof ranges
export const qualities = ['mtFast', 'mtBalanced', 'mtHigh'] as const
export const profiles = [
  'mtGeneral',
  'mtPortrait',
  'mtHair',
  'mtFur',
  'mtFine',
  'mtFabric',
  'mtGlass',
  'mtProduct',
  'mtArchitecture',
  'mtGame',
  'mtCustom',
] as const
export const halos = ['smOff', 'mtWhite', 'mtBlack', 'mtTint', 'mtDefringe'] as const
export const pens = [
  'mtHairPen',
  'mtFrontPen',
  'mtBackPen',
  'mtUnknownPen',
  'mtDetailPen',
  'mtErasePen',
] as const
export const plots = [
  'mtAlpha',
  'mtTri',
  'mtHairMap',
  'mtFineMap',
  'mtTrust',
  'mtLow',
  'mtFront',
  'mtBack',
  'mtSpillMap',
  'mtRecovered',
  'mtArea',
] as const
export const comparisons = [
  'mtImage',
  'mtSelection',
  'mtInitial',
  'mtAlpha',
  'mtBeforeRGB',
  'mtAfterRGB',
  'mtComposite',
  'mtOriginalBg',
  'mtCustomBg',
] as const
export type Quality = (typeof qualities)[number]
export type Profile = (typeof profiles)[number]
export type Config = Record<Field, number> & {
  enabled: boolean
  mode: Profile
  quality: Quality
  final: Quality
  adaptive: boolean
  highlights: boolean
  shadows: boolean
  spill: boolean
  skin: boolean
  luma: boolean
  original: boolean
  auto: boolean
  bg: string
  halo: (typeof halos)[number]
  keepAlpha: boolean
}
export const base: Config = {
  ...(Object.fromEntries(Object.entries(ranges).map(([k, [v]]) => [k, v])) as Record<
    Field,
    number
  >),
  enabled: false,
  mode: 'mtGeneral',
  quality: 'mtBalanced',
  final: 'mtHigh',
  adaptive: true,
  highlights: true,
  shadows: true,
  spill: false,
  skin: true,
  luma: false,
  original: true,
  auto: true,
  bg: '#00ff00',
  halo: 'smOff',
  keepAlpha: true,
}
const profilesData: Record<Profile, Partial<Config>> = {
  mtGeneral: {},
  mtPortrait: { radius: 16, skin: true, soft: 65, edge: 70 },
  mtHair: {
    radius: 19,
    max: 36,
    priority: 95,
    preserve: 98,
    detail: 100,
    edge: 82,
    smooth: 16,
    density: 80,
  },
  mtFur: {
    radius: 16,
    max: 34,
    fur: 90,
    length: 10,
    texture: 92,
    soft: 80,
    furRecovery: 97,
    smooth: 12,
  },
  mtFine: { radius: 9, detail: 100, preserve: 100, smooth: 4, priority: 92 },
  mtFabric: { radius: 14, soft: 83, detail: 95, transparency: 100, texture: 92 },
  mtGlass: {
    radius: 20,
    max: 40,
    search: 64,
    soft: 97,
    suppress: 5,
    transparency: 100,
    smooth: 42,
  },
  mtProduct: { radius: 4, min: 1, max: 7, suppress: 86, edge: 25, smooth: 10 },
  mtArchitecture: {
    radius: 7,
    max: 13,
    priority: 80,
    detail: 100,
    suppress: 15,
    smooth: 2,
    preserve: 96,
    edge: 45,
  },
  mtGame: { radius: 8, max: 16, soft: 75, preserve: 96, detail: 97, transparency: 99 },
  mtCustom: {},
}
export const preset = (mode: Profile): Config => ({
  ...base,
  ...profilesData[mode],
  mode,
  enabled: true,
})
export const colors = (s?: Config) =>
  !!s?.enabled &&
  !!(s.color || (s.spill && s.spillAmount) || (s.halo !== 'smOff' && s.haloStrength))
export function normalize(o: Partial<Config>, last?: string) {
  const s = { ...base, ...o }
  for (const k of Object.keys(ranges) as Field[]) {
    const [value, min, max] = ranges[k]
    s[k] = Number.isFinite(s[k]) ? Math.max(min, Math.min(max, Math.round(s[k]))) : value
  }
  if (s.min > s.max) {
    if (last === 'max') s.min = s.max
    else s.max = s.min
  }
  if (!/^#[0-9a-f]{6}$/i.test(s.bg)) s.bg = base.bg
  return s
}
export function readPreset(raw: string): Config {
  const v = JSON.parse(raw)
  if (
    !v ||
    !profiles.includes(v.mode) ||
    !qualities.includes(v.quality) ||
    !qualities.includes(v.final) ||
    !halos.includes(v.halo)
  )
    throw Error('invalidProject')
  for (const k of Object.keys(base) as (keyof Config)[])
    if (typeof v[k] !== typeof base[k]) throw Error('invalidProject')
  return normalize(Object.fromEntries(Object.keys(base).map((k) => [k, v[k]])))
}
export type Hints = { unknown?: Mask; detail?: Mask; zone?: Mask; focus?: Mask }
export type Stats = {
  trimap: number
  features: number
  solve: number
  ms: number
  unknown: number
  missing: number
  tiles: number
  cached: number
  peak: number
  quality: Quality
  revision: number
}
export type Evidence = {
  raw?: Mask
  confidence: Mask
  trimap: Mask
  initial: Mask
  stats: Stats
  estimates?: import('../refine/model').Patch[]
}

export function analysisPlot(mode?: string) {
  return mode &&
    ['mtFront', 'mtBack', 'mtArea', 'mtHairMap', 'mtFineMap', 'mtSpillMap', 'mtRecovered'].includes(
      mode,
    )
    ? mode
    : undefined
}
