import type { RGB } from '../blend/math'
import type { Point } from '../../core/types/geometry'
export const scopes = ['clCurrent', 'clBelow', 'clAll'] as const
export const transfers = ['clImage', 'clMask', 'clLuma'] as const
export const interpolation = ['clNearest', 'clLinear', 'clCubic'] as const
export const modes = [
  'normal',
  'darken',
  'lighten',
  'multiply',
  'screen',
  'overlay',
  'color',
  'luminosity',
] as const
export const destinations = ['clActive', 'clNew', 'clRetouch'] as const
export const previews = ['normal', 'difference', 'multiply', 'screen'] as const
export type Scope = (typeof scopes)[number]
export type Transfer = (typeof transfers)[number]
export type Quality = (typeof interpolation)[number]
export type Mode = (typeof modes)[number]
export type Reference = {
  session: string
  layer: string
  point: Point
  revision: string
  createdAt: number
}
export type Anchor = Point & { session: string }
export function transform() {
  return { dx: 0, dy: 0, sx: 100, sy: 100, rotation: 0, flipX: false, flipY: false, linked: true }
}
export function empty() {
  return {
    ...transform(),
    scope: 'clCurrent' as Scope,
    aligned: true,
    source: undefined as Reference | undefined,
    anchor: undefined as Anchor | undefined,
  }
}
export type Slot = ReturnType<typeof empty>
export function origin(slot: Slot, d: Anchor) {
  return slot.aligned && slot.anchor?.session === d.session ? slot.anchor : d
}
// Rotation follows the clockwise, Y-down document convention. Scale and reflect before rotating.
export function mapping(slot: Slot, d: Anchor) {
  const s = slot.source?.point
  if (!s) throw Error('clHint')
  const start = origin(slot, d)
  const { rotation, dx, dy, sx, sy } = slot
  if (
    ![s.x, s.y, start.x, start.y, dx, dy, sx, sy, rotation].every(Number.isFinite) ||
    sx < 1 ||
    sx > 1000 ||
    sy < 1 ||
    sy > 1000 ||
    Math.abs(rotation) > 180
  )
    throw Error('badTransform')
  const r = (rotation * Math.PI) / 180
  const cos = Math.cos(r),
    sin = Math.sin(r)
  const xx = (slot.flipX ? -100 : 100) / sx,
    yy = (slot.flipY ? -100 : 100) / sy
  const a = cos * xx,
    b = sin * xx,
    c = -sin * yy,
    e = cos * yy
  const tx = s.x + dx,
    ty = s.y + dy
  return {
    a,
    b,
    c,
    e,
    start,
    offset: { x: tx - start.x, y: ty - start.y },
    point(x: number, y: number) {
      return {
        x: tx + a * (x - start.x) + b * (y - start.y),
        y: ty + c * (x - start.x) + e * (y - start.y),
      }
    },
    sampler(read: Read) {
      return (x: number, y: number, rgb: RGB) =>
        read(
          tx + a * (x - start.x) + b * (y - start.y),
          ty + c * (x - start.x) + e * (y - start.y),
          rgb,
        )
    },
  }
}
export type Read = (x: number, y: number, rgb: RGB) => number
export type PaintSource = { read: Read; mode: Mode }
