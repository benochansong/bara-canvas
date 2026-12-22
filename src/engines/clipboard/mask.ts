import { binding } from '../luma/model'
import { density, softened } from '../masks/feather'
import type { Layer } from '../../core/layer/model'
import { matrix } from '../transform/matrix'
import { alpha as opacity, at, type Mask } from '../selection/mask'
import { maskValue } from '../selection/persistence'
import { z } from 'zod'
import type { Point } from '../../core/types/geometry'
import {
  identity,
  project,
  rect,
  mapQuad,
  inverse,
  bounds,
  mul,
  type Matrix,
} from '../transform/matrix'
const coord = z.number().min(-1e9).max(1e9),
  point = z.strictObject({ x: coord, y: coord })
export const maskSchema = z
  .strictObject({
    id: z.uuid(),
    luminosity: binding.optional(),
    enabled: z.boolean().optional(),
    linked: z.boolean().optional(),
    pixels: maskValue.optional(),
    shape: z.enum(['rectangle', 'ellipse', 'polygon']),
    width: z.number().positive().max(8192),
    height: z.number().positive().max(8192),
    points: z
      .array(point.refine((p) => p.x >= 0 && p.y >= 0 && p.x <= 1 && p.y <= 1))
      .min(3)
      .max(64),
    density: z.number().min(0).max(1).default(1),
    feather: z.number().min(0).max(1000).default(0),
    origin: point.optional(),
    initialTransform: z
      .tuple([coord, coord, coord, coord, coord, coord, coord, coord, coord])
      .optional(),
    inverted: z.boolean(),
    transform: z.tuple([coord, coord, coord, coord, coord, coord, coord, coord, coord]),
  })
  .refine((m) => {
    if (m.pixels && (m.width !== m.pixels.width || m.height !== m.pixels.height)) return false
    try {
      inverse(m.transform)
      if (m.initialTransform) inverse(m.initialTransform)
      return true
    } catch {
      return false
    }
  })
export type AlphaMask = z.infer<typeof maskSchema>
export function selection(width: number, height: number): AlphaMask {
  return {
    id: crypto.randomUUID(),
    shape: 'rectangle',
    width,
    height,
    points: [
      { x: 0.5, y: 0 },
      { x: 1, y: 0.4 },
      { x: 0.8, y: 1 },
      { x: 0.2, y: 0.85 },
      { x: 0, y: 0.45 },
    ],
    density: 1,
    feather: 0,
    inverted: false,
    transform: identity,
  }
}
export const mapMask = (mask: AlphaMask, m: Matrix) => ({
  ...mask,
  transform: mul(m, mask.transform),
  ...(mask.initialTransform ? { initialTransform: mul(m, mask.initialTransform) } : {}),
})
export function maskBounds(mask: AlphaMask) {
  const b = mask.pixels?.box
  return bounds(mapQuad(mask.transform, b ? rect(b, b) : rect(mask)))
}
function poly(p: Point, points: Point[]) {
  let inside = false,
    d = Infinity
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!,
      b = points[(i + 1) % points.length]!,
      x = b.x - a.x,
      y = b.y - a.y
    if (a.y > p.y !== b.y > p.y && p.x < a.x + (x * (p.y - a.y)) / y) inside = !inside
    const s = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)))
    d = Math.min(d, (p.x - a.x - x * s) ** 2 + (p.y - a.y - y * s) ** 2)
  }
  return (inside ? 1 : -1) * Math.sqrt(d)
}
export function coverage(m: AlphaMask, screen: Matrix = identity) {
  if (m.pixels && m.density === 0) return () => 1
  if (m.pixels && m.feather > 0) return softened(m, screen)
  const back = inverse(mul(screen, m.transform)),
    a = m.width / 2,
    b = m.height / 2
  const raster = m.pixels
  if (raster)
    return (x: number, y: number) => {
      const p = project(back, { x, y })
      const v = at(raster, Math.floor(p.x), Math.floor(p.y)) / 255
      return density(m.inverted ? 1 - v : v, m.density)
    }
  const pts = m.points.map((p) => ({ x: p.x * m.width, y: p.y * m.height }))
  return (x: number, y: number) => {
    const p = project(back, { x, y }),
      u = Math.abs(p.x - a),
      v = Math.abs(p.y - b)
    const d =
      m.shape === 'rectangle'
        ? Math.min(a - u, b - v)
        : m.shape === 'ellipse'
          ? (1 - Math.hypot(u / a, v / b)) * Math.min(a, b)
          : poly(p, pts)
    const value = m.density * Math.min(1, Math.max(0, 0.5 + d / Math.max(1, 2 * m.feather)))
    return m.inverted ? 1 - value : value
  }
}
export function applyMask(g: CanvasRenderingContext2D, mask: AlphaMask, finalAlpha = false) {
  const { a, b, c, d, e, f } = g.getTransform(),
    alpha = coverage(mask, [a, c, e, b, d, f, 0, 0, 1])
  const { width, height } = g.canvas
  for (let y = 0; y < height; y += 128) {
    const image = g.getImageData(0, y, width, Math.min(128, height - y))
    for (let i = 3; i < image.data.length; i += 4) {
      const j = i >> 2
      const weight = alpha((j % width) + 0.5, y + Math.floor(j / width) + 0.5)
      image.data[i] = finalAlpha
        ? opacity(image.data[i]!, Math.round(255 * weight), true)
        : image.data[i]! * weight
    }
    g.putImageData(image, 0, y)
  }
}
export function splitAlpha(a: number, m: number) {
  const part = a * m
  return { part, left: part >= 1 ? 0 : (a - part) / (1 - part) }
}

export function adapter(m?: Mask): AlphaMask | undefined {
  return m ? { ...selection(m.width, m.height), id: m.id, pixels: m } : undefined
}

// Linked masks store a map from the original document grid into layer coordinates.
export function inDocument(l: Layer, m: AlphaMask) {
  return m.linked ? mapMask(m, matrix(l)) : m
}
export function attached(l: Layer, pixels: Mask): AlphaMask {
  const linked = l.type !== 'group'
  return {
    ...adapter(pixels)!,
    id: crypto.randomUUID(),
    enabled: true,
    linked,
    transform: linked ? inverse(matrix(l)) : identity,
  }
}
