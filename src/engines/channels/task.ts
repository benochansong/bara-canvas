import { preview as lumaPreview, generate, batch } from '../luma/engine'
import { align, blend } from '../luma/exposure'
import { type Mask } from '../selection/mask'
import { colors, materialKeys, type Part, type Packing } from './model'
import { type Sources, pack, maps, dimensions, bundle, stem, zip } from './packing'
import { decode, png, size, type Image } from './png'
import {
  calculate,
  fit,
  histogram,
  mask,
  resized,
  gray,
  type Calculation,
  type Input,
} from './pixels'
import { stroke, type Ink, type Point } from './edit'
import { check } from '../file/project/limits'
import type { Size } from '../../core/types/geometry'
import { compile } from '../adjust/color'
import type { Adjustment } from '../adjust/model'

export function produce(
  p: Packing,
  sources: Sources,
  action: 'preview' | 'merge' | 'png' | 'package' | 'manifest' | 'split',
  include: boolean[],
  max = 512,
) {
  const full = dimensions(p, sources),
    preview = action === 'preview',
    s = preview ? fit(full, max) : full,
    n = size(s)
  const count = materialKeys.filter((k) => p[k] !== 'constant').length
  const budget =
    Object.values(sources).reduce((a, b) => a + ('tiles' in b ? b.bytes : b.data.byteLength), 0) +
    n *
      (action === 'package' || action === 'manifest'
        ? 18 + count * 10
        : action === 'split'
          ? 20
          : action === 'png'
            ? 18
            : 5)
  check(budget <= 1536 * 1024 ** 2, 'tooLarge')
  const image = pack(p, sources, s)
  const files: Record<string, Uint8Array> = {}
  const name = stem(p.name)
  const split: { name: string; pixels: Mask }[] = []
  if (action === 'split') {
    for (const [i, k] of colors.entries()) {
      if (!include[i] || (i === 3 && p.rgb)) continue
      const semantic = p.slots[i]!.semantic
      const suffix =
        semantic === 'ambientOcclusion'
          ? 'AO'
          : semantic === 'custom'
            ? k.toUpperCase()
            : semantic[0]!.toUpperCase() + semantic.slice(1)
      let label = name.slice(0, 52) + '_' + suffix
      if (split.some((r) => r.name === label)) label += '_' + k.toUpperCase()
      split.push({ name: label, pixels: mask(image, k) })
    }
    check(split.length, 'chMissing')
  }
  if (action === 'png')
    files[name + '_' + p.layout.replaceAll(' ', '') + '.png'] = png(image, p.rgb ? 3 : 4)
  if (action === 'package' || action === 'manifest') {
    const data = bundle(p, sources, image)
    if (action === 'package') files[name + '.zip'] = zip(data.files)
    else files[name + '.bmaterial.json'] = data.files[name + '.bmaterial.json']!
  }
  return {
    image: preview || action === 'merge' ? image : undefined,
    full,
    files,
    split,
    material: preview ? maps(p, sources, s) : {},
  }
}
export function splitFiles(
  split: { name: string; pixels: Mask }[],
  archive: boolean,
  name: string,
) {
  const files: Record<string, Uint8Array> = {}
  for (const r of split) {
    const file = stem(r.name) + '.png'
    check(!files[file], 'invalidName')
    files[file] = png(gray(r.pixels), 1)
  }
  return archive ? { [stem(name) + '.zip']: zip(files) } : files
}
export function mixer(src: Image, v: Extract<Adjustment, { kind: 'channelMixer' }>, k: number) {
  const mix = compile(v),
    d = src.data,
    out = d.slice()
  for (let i = 0; i < d.length; i += 4)
    out[i] = Math.round(mix(d[i]!, d[i + 1]!, d[i + 2]!, 0, 0)[k]!)
  return mask({ ...src, data: out }, 'r')
}
export const tasks = {
  lumaPreview,
  generate,
  batch,
  align,
  blend,
  encode: (image: Image) => png(image),
  decode: (data: Uint8Array) => decode(data),
  histogram: (p: Input, part: Part | 'rgb', data: boolean) => histogram(p, part, data),
  paint: (m: Mask, points: Point[], ink: Ink, sel?: Mask) => {
    const result = stroke(m, points, ink, sel)
    // Keep untouched tiles in the originating document, across the worker boundary.
    const tiles = { ...result.tiles },
      shared: number[] = []
    for (const k of Object.keys(tiles)) {
      if (tiles[+k] === m.tiles[+k]) {
        delete tiles[+k]
        shared.push(+k)
      }
    }
    return { result: { ...result, tiles }, shared }
  },
  calculate: (a: Mask, b: Mask, s: Size, v: Calculation, m?: Mask) => calculate(a, b, s, v, m),
  produce,
  splitFiles,
  mixer,
  preview: (input: Input, s: Size) => resized(input, s),
}
