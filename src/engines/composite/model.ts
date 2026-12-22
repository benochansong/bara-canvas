import { z } from 'zod'
import { identity, normalized, type Matrix } from '../transform/matrix'
import type { Image } from '../channels/png'
import type { Mask } from '../selection/mask'
import { check } from '../file/project/limits'
export const modes = [
  'autoBlend',
  'panorama',
  'focusStack',
  'exposureFusion',
  'manual',
  'seamlessClone',
] as const
export const alignment = [
  'auto',
  'translation',
  'similarity',
  'affine',
  'perspective',
  'manual',
] as const
export const projections = ['planar', 'cylindrical', 'spherical'] as const
export const matching = ['off', 'statistics', 'luminance', 'rgb', 'red', 'green', 'blue'] as const
export const clones = ['normal', 'mixed', 'transfer', 'alpha'] as const
export const views = [
  'composite',
  'reference',
  'source',
  'difference',
  'overlay',
  'split',
  'checker',
  'flicker',
  'seam',
  'focus',
  'index',
  'confidence',
  'weights',
  'ghost',
  'mask',
  'depth',
  'black',
  'white',
] as const
export type View = (typeof views)[number]
const n = (a: number, b: number) => z.number().min(a).max(b)
const pos = n(-32768, 32768),
  dim = z.int().min(1).max(8192),
  unit = n(0, 1),
  strength = n(0, 4),
  hex = z.string().regex(/^#[a-f\d]{6}$/i),
  b = z.boolean(),
  rel = n(-1, 1),
  angle = n(-180, 180)
const matrix = z
  .array(n(-1e8, 1e8))
  .length(9)
  .transform((m) => m as Matrix)
const rect = z.strictObject({ x: pos, y: pos, width: dim, height: dim })
export const options = z
  .strictObject({
    mode: z.enum(modes),
    alignment: z.enum(alignment),
    projection: z.enum(projections),
    fov: n(10, 160),
    centerX: unit,
    centerY: unit,
    horizon: angle,
    offsetX: pos,
    offsetY: pos,
    fit: b,
    crop: b,
    manualCrop: rect.optional(),
    resolution: n(0.05, 4),
    seam: b,
    levels: z.int().min(0).max(8),
    width: n(0, 128),
    detail: unit,
    feather: n(0, 128),
    radius: z.int().min(1).max(50),
    sensitivity: n(0.1, 8),
    noise: unit,
    contrast: strength,
    saturation: strength,
    exposed: strength,
    high: strength,
    low: strength,
    ghost: unit,
    threshold: n(0.01, 1),
    soft: n(0, 64),
    match: z.enum(matching),
    amount: unit,
    chroma: n(0, 2),
    protect: unit,
    skin: unit,
    neutral: unit,
    preserve: b,
    temp: rel,
    tint: rel,
    light: unit,
    direction: angle,
    gradient: rel,
    rim: rel,
    ev: n(-4, 4),
    shadow: rel,
    highlight: rel,
    shift: n(-24, 24),
    edgeContrast: n(0.1, 4),
    matte: z.enum(['off', 'white', 'black', 'defringe']),
    clean: unit,
    clone: z.enum(clones),
    iterations: z.int().min(1).max(2000),
    strength: unit,
    colorKeep: unit,
    cast: unit,
    castAngle: angle,
    length: n(0, 3),
    distance: pos,
    shadowColor: hex,
    blur: n(0, 128),
    falloff: strength,
    foot: unit,
    contact: unit,
    spread: n(0.01, 2),
    height: n(0.002, 1),
    reflect: unit,
    reach: n(0.01, 2),
    rough: n(0, 100),
    skew: n(-2, 2),
    fade: strength,
    invert: b,
    near: unit,
    far: unit,
    focus: unit,
    depthBlur: n(0, 64),
    foreground: unit,
    haze: strength,
    hazeColor: hex,
    reduction: unit,
    depthAngle: angle,
    grain: n(0, 40),
    mono: b,
    seed: z.int().min(0).max(1000000),
    sharpen: n(-1, 3),
    size: n(0.1, 32),
    texture: unit,
  })
  .refine((s) => s.far > s.near)
export type Options = z.infer<typeof options>
export function defaults(): Options {
  return {
    mode: 'autoBlend',
    alignment: 'auto',
    projection: 'planar',
    fov: 72,
    centerX: 0.5,
    centerY: 0.5,
    horizon: 0,
    offsetX: 0,
    offsetY: 0,
    fit: true,
    crop: false,
    resolution: 1,
    seam: true,
    levels: 4,
    width: 4,
    detail: 0.9,
    feather: 0,
    radius: 4,
    sensitivity: 3,
    noise: 0.25,
    contrast: 1,
    saturation: 0.4,
    exposed: 1,
    high: 0,
    low: 0,
    ghost: 0,
    threshold: 0.13,
    soft: 2,
    match: 'off',
    amount: 0.65,
    chroma: 1,
    protect: 0,
    skin: 0,
    neutral: 0,
    preserve: true,
    temp: 0,
    tint: 0,
    light: 0,
    direction: 0,
    gradient: 0,
    rim: 0,
    ev: 0,
    shadow: 0,
    highlight: 0,
    shift: 0,
    edgeContrast: 1,
    matte: 'off',
    clean: 0.8,
    clone: 'mixed',
    iterations: 250,
    strength: 1,
    colorKeep: 0.03,
    cast: 0,
    castAngle: 32,
    length: 0.75,
    distance: 0,
    shadowColor: '#14202e',
    blur: 6,
    falloff: 1,
    foot: 1,
    contact: 0,
    spread: 0.85,
    height: 0.07,
    reflect: 0,
    reach: 0.65,
    rough: 2,
    skew: 0,
    fade: 1.5,
    invert: false,
    near: 0,
    far: 1,
    focus: 0,
    depthBlur: 0,
    foreground: 1,
    haze: 0,
    hazeColor: '#bbd5f2',
    reduction: 0,
    depthAngle: -90,
    grain: 0,
    mono: true,
    seed: 271,
    sharpen: 0,
    size: 2,
    texture: 0,
  }
}
const key = z.uuid()
export const source = z
  .strictObject({
    id: key,
    revision: z.int().nonnegative(),
    name: z.string().min(1).max(150),
    origin: z.string().max(256),
    enabled: b,
    width: dim,
    height: dim,
    matrix,
    opacity: unit,
    confidence: unit,
    points: z.int().nonnegative(),
    ratio: unit,
    error: n(0, 1e6),
    manual: b,
    mask: b,
  })
  .superRefine((s, ctx) => {
    try {
      normalized(s.matrix, s)
    } catch {
      ctx.addIssue({ code: 'custom', message: 'badTransform' })
    }
  })
export const schema = z
  .strictObject({
    algorithmVersion: z.literal(1),
    id: key,
    revision: z.int().nonnegative(),
    sources: z.array(source).min(2).max(20),
    reference: key,
    options,
    bounds: rect,
    depth: b,
  })
  .refine(
    (v) =>
      new Set(v.sources.map((r) => r.id)).size === v.sources.length &&
      v.sources.some((r) => r.enabled && r.id === v.reference) &&
      v.sources.filter((r) => r.enabled).length >= 2,
  )
export type Session = z.infer<typeof schema>
export type Source = z.infer<typeof source>
export type Input = { image: Image; s: Source; mask?: Mask }
export type Draft = { items: Input[]; reference: string; options: Options; depth?: Mask }
export function item(image: Image, name: string, origin = ''): Input {
  const { width, height } = image
  return {
    image,
    s: {
      id: crypto.randomUUID(),
      name: name.slice(0, 150) || 'Source',
      revision: 0,
      origin,
      width,
      height,
      enabled: true,
      matrix: [...identity],
      opacity: 1,
      points: 0,
      confidence: 0,
      error: 0,
      ratio: 0,
      manual: false,
      mask: false,
    },
  }
}
export function replace(old: Input, image: Image, name: string, origin = '') {
  const a = item(image, name, origin)
  const m = old.s.matrix.slice() as Matrix
  for (let i = 0; i < 9; i += 3) {
    m[i]! *= old.s.width / image.width
    m[i + 1]! *= old.s.height / image.height
  }
  return {
    ...a,
    s: {
      ...old.s,
      matrix: m,
      width: image.width,
      height: image.height,
      name: a.s.name,
      origin,
      revision: old.s.revision + 1,
      mask: false,
      manual: true,
    },
  }
}
export function reorder(d: Draft, items: Input[]): Draft {
  check(items.length <= 20 && new Set(items.map((a) => a.s.id)).size === items.length, 'tooLarge')
  const reference = items.some((x) => x.s.enabled && x.s.id === d.reference)
    ? d.reference
    : (items.find((x) => x.s.enabled)?.s.id ?? '')
  return { ...d, items, reference }
}
export const active = (d: Draft) => d.items.filter((a) => a.s.enabled)
export const memory = (items: Input[]) =>
  items.reduce((n, a) => n + a.image.data.byteLength + (a.mask?.bytes ?? 0), 0)
export const base = (d: Draft) => d.items.find((x) => x.s.id === d.reference && x.s.enabled)
