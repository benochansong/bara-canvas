import { field, clearMasks, shade, padding } from './shading'
import { blend, noise, type RGB, type Mapping } from '../blend/math'
import { seedFor } from '../blend/settings'
import type { Bounds } from '../../core/types/geometry'
import {
  effectSchema,
  kinds,
  supported,
  ready,
  makeFx,
  margin,
  sunlight,
  type Style,
  type Light,
  type Fx,
} from './model'
import { paint, type Space, type Sample } from './fills'
export type Plane = {
  data: Uint8ClampedArray
  width: number
  height: number
  inverse: Mapping
  space: Space
  light: Light
  zoom: number
  field?: ReturnType<typeof field>
}
export type Stage = { fx: Fx; sample: Sample; seed: number }
export const styleRegistry = kinds.map((type, i) => ({
  type,
  name: type,
  category: i < 3 ? 'overlay' : 'shading',
  status: ready.includes(type) ? 'READY' : 'FOUNDATION',
  order: i,
  defaults: () => makeFx(type),
  validate: (value: unknown) => {
    const r = effectSchema.safeParse(value)
    return r.success && r.data.type === type
  },
  render: ready.includes(type) ? paint : null,
  bounds: margin,
  scale: (n: number, k: number) => n * k,
  resources: (e: Fx) => ('pattern' in e ? e.pattern : undefined),
  key: (e: Fx) => JSON.stringify(e),
  migrate: (e: unknown) => effectSchema.parse(e),
}))
export function stage(fx: Fx, sample: Sample): Stage {
  return { fx, sample, seed: seedFor(fx.id) }
}
export function processStyle(p: Plane, s: Style, fill: number) {
  const stack = s.effects.filter(supported).filter((e) => e.enabled && e.opacity)
  const stages = stack.map((e) =>
    stage(e, styleRegistry.find((r) => r.type === e.type)!.render!(e, p.space)),
  )
  if (stages.some((s) => 'size' in s.fx)) shade(p, stages, fill, p.field ?? field(p.data, p.width))
  else compose(p, stages, fill)
}
export function compose({ data, width, inverse: m }: Plane, stages: Stage[], fill: number) {
  const c: RGB = [0, 0, 0],
    src: RGB = [0, 0, 0]
  for (let i = 0; i < data.length; i += 4) {
    const mask = data[i + 3]!
    if (!mask) continue
    const col = ((i / 4) % width) + 0.5,
      row = Math.floor(i / 4 / width) + 0.5
    const x = m.a * col + m.c * row + m.e,
      y = m.b * col + m.d * row + m.f
    let a = fill
    for (let k = 0; k < 3; k++) c[k] = data[i + k]! / 255
    for (const { fx, sample, seed } of stages) {
      let f = (sample(x, y, src) * fx.opacity) / 100
      if (!f) continue
      if (fx.blendMode === 'dissolve') f = noise(Math.floor(x), Math.floor(y), seed) < f ? 1 : 0
      if (!f) continue
      const mix = fx.blendMode === 'normal' ? src : blend(fx.blendMode, c, src)
      const result = f + (1 - f) * a
      for (let k = 0; k < 3; k++)
        c[k] = (f * ((1 - a) * src[k]! + a * mix[k]!) + (1 - f) * a * c[k]!) / result
      a = result
    }
    for (let k = 0; k < 3; k++) data[i + k] = c[k]! * 255
    data[i + 3] = mask * a
  }
}
export const styleStats = { bytes: 0, hits: 0, misses: 0, peak: 0, ms: 0, cache: true }
const recent = new Map<string, { original: Uint8ClampedArray; image: ImageData }>()
export function releaseStyles() {
  clearMasks()
  recent.clear()
  styleStats.bytes = 0
}
type Context = CanvasRenderingContext2D
export function renderStyle(
  g: Context,
  id: string,
  s: Style,
  box: Bounds,
  page: Bounds,
  fill: number,
  light: Light = sunlight,
  paintSource?: (g: Context) => void,
) {
  const start = performance.now(),
    width = g.canvas.width,
    height = g.canvas.height,
    m = g.getTransform()
  const inv = m.inverse()
  const data = g.getImageData(0, 0, width, height)
  let shape: ReturnType<typeof field> | undefined
  const border = padding(s, Math.hypot(m.a, m.b))
  if (border && paintSource) {
    const ratio = 2 ** Math.max(0, Math.ceil(Math.log2(border / 384))),
      pad = Math.ceil(border / ratio) + 2
    const tile = document.createElement('canvas')
    tile.width = Math.ceil(width / ratio) + 2 * pad
    tile.height = Math.ceil(height / ratio) + 2 * pad
    try {
      const q = tile.getContext('2d', { willReadFrequently: true })
      if (!q) throw Error('canvasError')
      q.imageSmoothingEnabled = g.imageSmoothingEnabled
      q.imageSmoothingQuality = g.imageSmoothingQuality
      q.setTransform(
        m.a / ratio,
        m.b / ratio,
        m.c / ratio,
        m.d / ratio,
        pad + m.e / ratio,
        pad + m.f / ratio,
      )
      paintSource(q)
      shape = field(q.getImageData(0, 0, tile.width, tile.height).data, tile.width, ratio, pad)
    } finally {
      tile.width = 0
    }
  }
  const key = JSON.stringify([
    shape?.serial,
    id,
    s,
    box,
    page,
    fill,
    light,
    width,
    height,
    m.a,
    m.b,
    m.c,
    m.d,
    m.e,
    m.f,
  ])
  const cached = styleStats.cache && recent.get(key)
  if (cached) {
    recent.delete(key)
    if (!cached.original.some((n, i) => data.data[i] !== n)) {
      recent.set(key, cached)
      styleStats.hits++
      g.putImageData(cached.image, 0, 0)
      return
    }
    styleStats.bytes -= cached.original.length * 2
  }
  styleStats.misses++
  const original = styleStats.cache ? data.data.slice() : undefined
  processStyle(
    {
      field: shape,
      data: data.data,
      width,
      height,
      inverse: inv,
      space: { box, page, scale: s.scale / 100 },
      light,
      zoom: Math.hypot(m.a, m.b),
    },
    s,
    fill,
  )
  g.putImageData(data, 0, 0)
  if (original) {
    const size = 2 * original.length
    for (const [k, t] of recent) {
      if (styleStats.bytes + size <= 24 * 1024 ** 2 && recent.size < 96) break
      styleStats.bytes -= t.original.length * 2
      recent.delete(k)
    }
    recent.set(key, { original, image: data })
    styleStats.bytes += size
    styleStats.peak = Math.max(styleStats.peak, styleStats.bytes)
  }
  styleStats.ms = performance.now() - start
}
