import { z } from 'zod'
import { zipSync, strToU8 } from 'fflate'
import { unit } from '../blend/math'
import { check } from '../file/project/limits'
import {
  colors,
  packing,
  materialKeys,
  type Packing,
  type Slot,
  type Layout,
  type Semantic,
} from './model'
import { resized, sampler, type Input } from './pixels'
import { size, png, type Image } from './png'
import type { Size } from '../../core/types/geometry'

export type Sources = Record<string, Input>
const orm: Semantic[] = ['ambientOcclusion', 'roughness', 'metallic', 'custom']
export const mapping: Record<Layout, Semantic[]> = {
  ORM: orm,
  ARM: orm,
  RMA: ['roughness', 'metallic', 'ambientOcclusion', 'custom'],
  MRA: ['metallic', 'roughness', 'ambientOcclusion', 'custom'],
  'Mask Map': ['metallic', 'ambientOcclusion', 'detail', 'smoothness'],
  RGBA: ['custom', 'custom', 'custom', 'custom'],
  RGB: ['custom', 'custom', 'custom', 'custom'],
  Normal: ['normalX', 'normalY', 'normalZ', 'custom'],
}
export const defaultSlot = (semantic: Semantic, k: number): Slot => ({
  semantic,
  source: 'constant',
  constant:
    semantic === 'roughness' ||
    semantic === 'smoothness' ||
    semantic === 'normalX' ||
    semantic === 'normalY'
      ? 0.5
      : k === 3 || semantic === 'ambientOcclusion' || semantic === 'normalZ'
        ? 1
        : 0,
  part: colors[k]!,
  gain: 1,
  offset: 0,
  invert: false,
  gamma: 1,
  contrast: 1,
  min: 0,
  max: 1,
  method: 'bilinear',
})
export function defaults(layout: Layout = 'ORM', s: Size = { width: 1024, height: 1024 }): Packing {
  return {
    version: 1,
    name: 'Material',
    layout,
    slots: mapping[layout].map(defaultSlot),
    width: s.width,
    height: s.height,
    policy: 'customSize',
    rgb: layout === 'RGB',
    blue: false,
    normalize: false,
    convention: 'opengl',
    baseColor: 'constant',
    normal: 'constant',
    opacity: 'constant',
    emissive: 'constant',
    flipNormalY: false,
  }
}
export function dimensions(p: Packing, inputs: Sources) {
  const list = p.slots
    .slice(0, p.rgb ? 3 : 4)
    .filter((s) => s.source !== 'constant')
    .map((s) => {
      const v = inputs[s.source]
      check(v, 'chMissing')
      return v
    })
  if (!list.length || p.policy === 'customSize') return { width: p.width, height: p.height }
  if (p.policy === 'largest' || p.policy === 'smallest')
    list.sort((a, b) => (size(a) - size(b)) * (p.policy === 'largest' ? -1 : 1))
  const { width, height } = list[0]!
  if (p.policy === 'reject')
    check(
      list.every((s) => s.width === width && s.height === height),
      'invalidSize',
    )
  return { width, height }
}
export function normal(d: Uint8Array, i: number, blue: boolean, normalize: boolean) {
  let x = d[i]! / 127.5 - 1,
    y = d[i + 1]! / 127.5 - 1,
    z = blue ? Math.sqrt(Math.max(0, 1 - x * x - y * y)) : d[i + 2]! / 127.5 - 1
  if (normalize) {
    const len = Math.hypot(x, y, z)
    if (len < 0.007) {
      x = y = 0
      z = 1
    } else {
      x /= len
      y /= len
      z /= len
    }
    d[i] = Math.round(127.5 * (x + 1))
    d[i + 1] = Math.round(127.5 * (y + 1))
  }
  d[i + 2] = Math.round(127.5 * (z + 1))
}
export function transform(s: Slot, x: number) {
  let n = s.invert ? 1 - x : x
  if (s.contrast !== 1) n = unit((n - 0.5) * s.contrast + 0.5)
  if (s.gamma !== 1) n = unit(n) ** (1 / s.gamma)
  return Math.round(255 * Math.max(s.min, Math.min(s.max, n * s.gain + s.offset)))
}
export function pack(settings: Packing, inputs: Sources, out?: Size): Image {
  const p = packing.parse(settings),
    s = out ?? dimensions(p, inputs)
  const data = new Uint8Array(4 * size(s))
  for (const [k, slot] of p.slots.entries()) {
    if (slot.source === 'constant' || (p.rgb && k === 3)) {
      const n = p.rgb && k === 3 ? 255 : transform(slot, slot.constant)
      for (let i = k; i < data.length; i += 4) data[i] = n
      continue
    }
    const src = inputs[slot.source]
    check(src, 'chMissing')
    if (!('tiles' in src)) check(src.data.length === size(src) * 4, 'invalidSize')
    const read = sampler(src, slot.part, s, slot.method)
    const lut =
      src.width === s.width && src.height === s.height
        ? Uint8Array.from({ length: 256 }, (_, i) => transform(slot, i / 255))
        : undefined
    for (let y = 0, i = k; y < s.height; y++)
      for (let x = 0; x < s.width; x++, i += 4) {
        const a = read(x, y)
        data[i] = lut ? lut[a]! : transform(slot, a / 255)
      }
  }
  if (p.blue || p.normalize)
    for (let i = 0; i < data.length; i += 4) normal(data, i, p.blue, p.normalize)
  return { width: s.width, height: s.height, data }
}
export function maps(p: Packing, inputs: Sources, s: Size) {
  const result: Partial<Record<(typeof materialKeys)[number], Image>> = {}
  for (const key of materialKeys) {
    if (p[key] === 'constant') continue
    const src = inputs[p[key]]
    check(src, 'chMissing')
    const m = resized(src, s, 'bilinear')
    if (key === 'normal')
      for (let i = 0; i < m.data.length; i += 4) {
        if (p.flipNormalY) m.data[i + 1] = 255 - m.data[i + 1]!
        if (p.normalize) normal(m.data, i, false, true)
      }
    result[key] = m
  }
  return result
}
export function stem(n: string) {
  return (
    n
      .trim()
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 80) || 'Material'
  )
}
export function bundle(p: Packing, inputs: Sources, image: Image) {
  const name = stem(p.name),
    label = p.layout.replaceAll(' ', ''),
    root = label.toLowerCase()
  const files: Record<string, Uint8Array> = {},
    textures: Record<string, string> = {},
    colorSpace: Record<string, string> = {}
  function add(key: string, suffix: string, m: Image, kind: 1 | 3 | 4 = 4) {
    const file = name + '_' + suffix + '.png'
    files[file] = png(m, kind)
    textures[key] = file
    colorSpace[key] = key === 'baseColor' || key === 'emissive' ? 'srgb' : 'data'
  }
  add(root, label, image, p.rgb ? 3 : 4)
  for (const [k, v] of Object.entries(maps(p, inputs, image))) {
    if (k !== root) add(k, k[0]!.toUpperCase() + k.slice(1), v, k === 'opacity' ? 1 : 4)
  }
  const channels = Object.fromEntries(
    p.slots
      .slice(0, p.rgb ? 3 : 4)
      .map((s, i) => [['red', 'green', 'blue', 'alpha'][i]!, s.semantic]),
  )
  const manifest = {
    format: 'BARA_CANVAS_MATERIAL',
    version: 1,
    name,
    textures,
    channels,
    colorSpace,
    normalConvention: p.convention,
    packed: root,
    width: image.width,
    height: image.height,
  }
  files[name + '.bmaterial.json'] = strToU8(JSON.stringify(manifest, null, 2))
  return { files, manifest }
}
export const zip = (files: Record<string, Uint8Array>) => zipSync(files, { level: 0 })
const names = [
  'Red Extraction',
  'Green Extraction',
  'Blue Extraction',
  'Alpha Extraction',
  'RGB Invert',
  'High Contrast Mask',
  'Soft Selection Mask',
  'Channel Difference',
  'Standard ORM',
  'Standard RMA',
  'Standard MRA',
  'Mask Map',
  'Roughness to Smoothness',
  'Smoothness to Roughness',
  'Normal Green Flip',
  'Normal Blue Reconstruction',
  'Character Material',
  'Metallic Equipment',
  'Building Surface',
  'Terrain Mask',
  'Damage and Wetness',
  'Emissive Mask',
  'BARA ENGINE — PBR Material',
  'Custom RGBA Data',
]
export function preset(index: number, s: Size, source = 'merged') {
  const layout: Layout =
    index === 9
      ? 'RMA'
      : index === 10
        ? 'MRA'
        : index === 11
          ? 'Mask Map'
          : index === 14 || index === 15
            ? 'Normal'
            : [8, 16, 17, 18, 22].includes(index)
              ? 'ORM'
              : 'RGBA'
  const p = defaults(layout, s)
  if (index <= 7 || (index >= 12 && index <= 15) || index === 21 || index === 23) {
    p.slots.forEach((v, k) => {
      v.source = source
      if (index === 4) {
        v.invert = k < 3
        return
      }
      if (index === 14) {
        v.invert = k === 1
        p.convention = 'directx'
        return
      }
      if (index === 15) {
        p.blue = true
        return
      }
      if (index === 23) return
      if (k === 3) {
        v.source = 'constant'
        return
      }
      v.part = index < 4 ? colors[index]! : index === 7 ? 'delta' : 'gray'
      if (index === 5) v.contrast = 2
      if (index === 6) {
        v.gamma = 1.5
        v.contrast = 0.75
      }
      if (index === 12 || index === 13) {
        v.semantic = index === 12 ? 'smoothness' : 'roughness'
        v.invert = true
      }
      if (index === 21) v.semantic = 'emissive'
    })
  }
  if (index === 16) p.slots[1]!.constant = 0.42
  if (index === 17) {
    p.slots[2]!.constant = 1
    p.slots[1]!.constant = 0.24
  }
  if (index === 18) {
    p.slots[1]!.constant = 0.8
    p.slots[3]!.semantic = 'height'
  }
  if (index === 19) p.slots = (['height', 'detail', 'wetness', 'dirt'] as const).map(defaultSlot)
  if (index === 20) p.slots = (['damage', 'wetness', 'dirt', 'emissive'] as const).map(defaultSlot)
  if (index === 22) p.name = 'BARA'
  return { name: names[index]!, value: p }
}
export const builtins = names.map((_, i) => preset(i, { width: 1024, height: 1024 }))
const schema = z.strictObject({
  version: z.literal(1),
  items: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(100), value: packing }))
    .min(1)
    .max(64),
})
export function parsePresets(raw: string) {
  check(raw.length <= 1048576, 'tooLarge')
  return schema.parse(JSON.parse(raw)).items
}
export function encodePresets(items: typeof builtins) {
  return JSON.stringify(schema.parse({ version: 1, items }))
}
