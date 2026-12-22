import { blend, noise, type RGB } from '../blend/math'
import {
  kinds,
  category,
  descriptions,
  parameters,
  type Filter,
  type Parameters,
  type Stack,
} from './model'
import { coverage, type AlphaMask } from '../clipboard/mask'
import { asRaster } from '../vector/raster'
import { mul, scale } from '../transform/matrix'
import { blur, frame, radians, sampleBlur, support, type Bytes, type Frame } from './blur'
import { denoise, detail, median } from './detail'
import { diffuse, edges, emboss, grain, grid, oil } from './art'

export function process(p: Frame, v: Parameters, depth?: Uint8Array): Bytes {
  switch (v.type) {
    case 'gaussianBlur':
      return blur(p, v.radius * p.scale, v.spread)
    case 'boxBlur':
      return blur(p, v.radiusX * p.scale, v.spread, v.radiusY * p.scale)
    case 'lensBlur':
    case 'surfaceBlur':
    case 'motionBlur':
    case 'radialBlur':
      return sampleBlur(p, v, depth)
    case 'sharpen':
    case 'sharpenMore':
    case 'highPass':
    case 'smartSharpen':
    case 'unsharpMask':
      return detail(p, v)
    case 'noiseReduction':
      return denoise(p, v)
    case 'median':
    case 'dustScratches':
      return median(p, v)
    case 'mosaic':
    case 'pixelate':
      return grid(p, v)
    case 'diffuse':
      return diffuse(p, v)
    case 'emboss':
      return emboss(p, v)
    case 'addNoise':
      return grain(p, v)
    case 'glowingEdges':
    case 'findEdges':
      return edges(p, v)
    case 'oilPaint':
      return oil(p, v)
  }
}
// Each preceding stage is complete, so only the current halo is needed.
// Global trajectories use the immutable full input instead of extrapolating tile edges.
export function halo(v: Parameters, s = 1) {
  switch (v.type) {
    case 'radialBlur':
      return Infinity
    case 'motionBlur':
      return (
        Math.ceil(Math.abs(Math.sin(radians(v.angle))) * v.distance * s * (v.centered ? 0.5 : 1)) +
        1
      )
    case 'gaussianBlur':
    case 'unsharpMask':
    case 'highPass':
      return support(v.radius * s)
    case 'smartSharpen':
      return Math.max(support(v.radius * s), Math.ceil(v.radius * s) + 1)
    case 'dustScratches':
    case 'median':
    case 'lensBlur':
      return Math.ceil(v.radius * s)
    case 'surfaceBlur':
      return v.edges ? Math.ceil(v.radius * s) : support(v.radius * s)
    case 'boxBlur':
      return Math.round(v.radiusY * s)
    case 'noiseReduction':
      return 2
    case 'sharpen':
    case 'sharpenMore':
      return 1
    case 'addNoise':
      return 0
    case 'mosaic':
    case 'pixelate':
      return Math.ceil(v.size * s)
    case 'oilPaint':
      return Math.max(1, Math.ceil(v.brush * s))
    case 'emboss':
      return Math.max(1, Math.ceil(v.height * s))
    case 'diffuse':
      return v.iterations * Math.max(1, Math.ceil(v.radius * s))
    case 'glowingEdges':
      return (
        support(v.smoothness * s) + Math.max(1, Math.ceil(v.width * s)) + support(v.glowRadius * s)
      )
    case 'findEdges':
      return Math.max(1, Math.ceil(v.width * s))
  }
}
export const registry = kinds.map((type, i) => ({
  type,
  category: category[type],
  name: `sf${type}` as const,
  description: `sfTip${type}` as const,
  schema: parameters.options[i]!,
  controls: descriptions[type],
  defaults: parameters.parse({ type }),
  version: 1,
  space: 'srgb8',
  alpha: ['gaussianBlur', 'boxBlur', 'radialBlur', 'motionBlur', 'mosaic'].includes(type)
    ? 'optional'
    : 'preserve',
  preview: true,
  process,
  halo,
}))
function field(m: AlphaMask | undefined, s: number) {
  if (!m || m.enabled === false) return
  return coverage(m, scale(s, s))
}
export function mix(
  p: Frame,
  filtered: Bytes,
  f?: Pick<Filter, 'mask' | 'opacity' | 'blendMode'>,
  vector?: AlphaMask,
) {
  const d = p.data,
    mask = field(f?.mask, p.scale),
    path = field(vector, 1),
    opacity = (f?.opacity ?? 100) / 100,
    mode = f?.blendMode ?? 'normal'
  if (!mask && !path && opacity === 1 && mode === 'normal') return filtered
  for (let i = 0; i < d.length; i += 4) {
    const x = p.x + ((i / 4) % p.width),
      y = p.y + Math.floor(i / 4 / p.width)
    let w = opacity * (mask ? mask(x + 0.5, y + 0.5) : 1) * (path ? path(x + 0.5, y + 0.5) : 1)
    if (mode === 'dissolve') w = noise(x, y, 715) < w ? 1 : 0
    const a = d[i + 3]! * (1 - w),
      b = filtered[i + 3]! * w,
      t = a + b
    const triplet = (c: Bytes): RGB => [c[i]! / 255, c[i + 1]! / 255, c[i + 2]! / 255]
    const color =
      mode === 'normal' || mode === 'dissolve' || !d[i + 3]
        ? undefined
        : blend(mode, triplet(d), triplet(filtered))
    for (let k = 0; k < 3; k++)
      filtered[i + k] = t
        ? (d[i + k]! * a + b * (color ? color[k]! * 255 : filtered[i + k]!)) / t
        : d[i + k]!
    filtered[i + 3] = t
  }
  return filtered
}
export function stage(p: Frame, f: Filter, lines = Math.max(64, Math.floor(524288 / p.width))) {
  if (!f.enabled || !f.opacity) return p.data
  const { width: w, height: h, scale: s } = p,
    v = f.parameters
  const depth =
    v.type === 'lensBlur' &&
    field(v.depth === 'mask' ? f.mask : v.depth === 'depthMap' ? f.depthMap : undefined, s)
  const pad = halo(v, s)
  const block = pad >= h / 2 ? h : Math.max(lines, pad * 2)
  const out = block < h ? new Uint8ClampedArray(p.data.length) : undefined
  for (let y = 0; y < h; y += block) {
    const start = Math.max(y - pad, 0),
      end = Math.min(y + block + pad, h)
    const strip = {
      ...p,
      y: start,
      height: end - start,
      data: p.data.subarray(start * w * 4, end * w * 4),
    }
    const z = depth
      ? Uint8Array.from({ length: w * strip.height }, (_, i) =>
          Math.round(255 * depth((i % w) + 0.5, Math.floor(i / w) + start + 0.5)),
        )
      : undefined
    const next = mix(strip, process(strip, v, z), f)
    if (!out) return next
    out.set(next.subarray((y - start) * w * 4, (Math.min(y + block, h) - start) * w * 4), y * w * 4)
  }
  return out!
}
export function combine(input: Frame, s: Stack, result: Bytes) {
  if (!s.mask && !s.vector?.enabled) return result
  const v = s.vector
  const shape = v?.enabled
    ? asRaster(
        { ...v, feather: v.feather * input.scale },
        mul(scale(input.scale, input.scale), v.transform),
        input,
      )
    : undefined
  return mix(input, result.slice(), { mask: s.mask, opacity: 100, blendMode: 'normal' }, shape)
}
export function run(input: Frame, s: Stack, lines?: number, progress?: (n: number) => void) {
  if (!s.enabled) return input.data
  let data = input.data
  for (const [i, f] of s.filters.entries()) {
    data = stage({ ...input, data }, f, lines)
    progress?.((i + 1) / s.filters.length)
  }
  return combine(input, s, data)
}
export { frame }
