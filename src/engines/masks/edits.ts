import type { Point, Size } from '../../core/types/geometry'
import { type Mask, at, build, invert } from '../selection/mask'
import { readPlane, writePlane } from '../selection/filters'
import { operation } from '../modify/pipeline'
import { step, plan } from '../modify/settings'
import { same } from '../lasso/raster'
import { type Matrix, project, guard } from '../transform/matrix'
import { maskMix } from './raster'

export const types = ['mxLinear', 'mxRadial', 'mxAngle', 'mxReflected', 'mxDiamond'] as const
export const blends = ['mxNormal', 'mxMultiply', 'mxScreen', 'mxLighten', 'mxDarken'] as const
export type Gradient = {
  start: Point
  end: Point
  from: number
  to: number
  middle: number
  opacity: number
  reverse: boolean
  dither: boolean
  kind: (typeof types)[number]
  blend: (typeof blends)[number]
  stops: { offset: number; value: number }[]
}
export function defaultGradient(s: Size): Gradient {
  return {
    start: { x: s.width * 0.2, y: s.height * 0.5 },
    end: { x: s.width * 0.8, y: s.height * 0.5 },
    from: 0,
    to: 255,
    middle: 50,
    opacity: 100,
    reverse: false,
    dither: false,
    kind: 'mxLinear',
    blend: 'mxNormal',
    stops: [],
  }
}
export function ramp(g: Gradient) {
  const dx = g.end.x - g.start.x,
    dy = g.end.y - g.start.y,
    r = dx * dx + dy * dy
  guard(Number.isFinite(r) && r > 1e-8 && g.middle > 0 && g.middle < 100)
  const stops = [
    { offset: 0, value: g.from },
    ...g.stops.slice().sort((a, b) => a.offset - b.offset),
    { offset: 100, value: g.to },
  ]
  const mid = g.middle / 100
  return (x: number, y: number) => {
    const a = x - g.start.x,
      b = y - g.start.y,
      u = (a * dx + b * dy) / r,
      v = (b * dx - a * dy) / r
    const raw =
      g.kind === 'mxRadial'
        ? Math.hypot(u, v)
        : g.kind === 'mxReflected'
          ? Math.abs(u)
          : g.kind === 'mxDiamond'
            ? Math.abs(u) + Math.abs(v)
            : g.kind === 'mxAngle'
              ? (Math.atan2(v, u) / (2 * Math.PI) + 1) % 1
              : u
    const t = Math.min(1, Math.max(0, g.reverse ? 1 - raw : raw))
    const z = 100 * (t <= mid ? (0.5 * t) / mid : 0.5 + (0.5 * (t - mid)) / (1 - mid))
    let i = 1
    while (i < stops.length - 1 && stops[i]!.offset < z) i++
    const l = stops[i - 1]!,
      h = stops[i]!
    const noise = g.dither
      ? ((Math.imul(Math.floor(x), 73856093) ^ Math.imul(Math.floor(y), 19349663)) & 255) / 256 -
        0.5
      : 0
    return Math.min(
      255,
      Math.max(
        0,
        l.value +
          ((h.value - l.value) * (z - l.offset)) / Math.max(0.001, h.offset - l.offset) +
          noise,
      ),
    )
  }
}
export function gradient(m: Mask, world: Matrix, g: Gradient, sel?: Mask, negative = false) {
  if (!g.opacity || (sel && !sel.count)) return m
  const sample = ramp(g)
  const out = build(m, m.base, (k, x, y, w, h) => {
    const src = m.tiles[k] ?? m.base
    let data: Uint8Array | undefined
    for (let i = 0; i < w * h; i++) {
      const p = project(world, { x: x + (i % w) + 0.5, y: y + Math.floor(i / w) + 0.5 })
      const weight = ((sel ? at(sel, Math.floor(p.x), Math.floor(p.y)) : 255) * g.opacity) / 100
      if (!weight) continue
      const v = typeof src === 'number' ? src : src[i]!,
        old = negative ? 255 - v : v
      const c = sample(p.x, p.y)
      const value =
        g.blend === 'mxMultiply'
          ? (old * c) / 255
          : g.blend === 'mxScreen'
            ? 255 - ((255 - old) * (255 - c)) / 255
            : g.blend === 'mxLighten'
              ? Math.max(old, c)
              : g.blend === 'mxDarken'
                ? Math.min(old, c)
                : c
      const next = maskMix(old, value, weight)
      if (next === old) continue
      data ??= typeof src === 'number' ? new Uint8Array(w * h).fill(src) : src.slice()
      data[i] = negative ? 255 - next : next
    }
    return data ?? src
  })
  return same(m, out) ? m : out
}
export const emptyEdges = { expand: 0, contract: 0, smooth: 0, contrast: 0, shift: 0 }
export type Edges = typeof emptyEdges
export function refine(m: Mask, v: Edges, negative = false, world?: Matrix) {
  if (!Object.values(v).some(Boolean)) return m
  const { width: w, height: h } = m
  const original = negative ? invert(m) : m
  let a: Uint8Array = readPlane(original, 0, 0, w, h)
  // Convert document distances with the area-equivalent scale at the mask center.
  const [u, b, c, d, e, f, g, i, j] = world ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]
  const determinant = u * (e * j - f * i) - b * (d * j - f * g) + c * (d * i - e * g)
  const scale = Math.sqrt(Math.abs(determinant / ((g * w) / 2 + (i * h) / 2 + j) ** 3))
  guard(Number.isFinite(scale) && scale > 0)
  const p = plan([], { protect: true })
  for (const [op, r] of [
    ['moExpand', v.expand],
    ['moContract', v.contract],
  ] as const)
    if (r) a = operation(a, w, step(op, { r, shape: r > 12 ? 'moSquare' : 'moDisk' }), p)
  if (v.smooth)
    a = operation(
      a,
      w,
      step('moSmooth', {
        r: Math.ceil(v.smooth / 20),
        amount: v.smooth,
        corners: true,
        protectHoles: false,
      }),
      p,
    )
  if (v.shift)
    a = operation(
      a,
      w,
      step('moShift', { shift: Math.max(-500, Math.min(500, v.shift / (10 * scale))) }),
      p,
    )
  if (v.contrast)
    a = a.map((x) =>
      Math.min(255, Math.max(0, Math.round((x - 127.5) * (1 + v.contrast * 0.04) + 127.5))),
    )
  const result = writePlane(m, 0, 0, w, h, a)
  return same(original, result) ? m : negative ? invert(result) : result
}
