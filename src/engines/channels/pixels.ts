import { at, build, tile, type Mask } from '../selection/mask'
import { separate, unit } from '../blend/math'
import { summary } from '../adjust/histogram'
import { check } from '../file/project/limits'
import { colors, methods, modes, type Slot, type Part } from './model'
import { size, type Image } from './png'
import type { Size } from '../../core/types/geometry'
import { z } from 'zod'

export type Input = Mask | Image
export const clampByte = (v: number) => Math.round(unit(v / 255) * 255)
export function component(p: Input, k: Part, x: number, y: number) {
  if ('tiles' in p) return at(p, x, y)
  const i = (y * p.width + x) * 4,
    d = p.data
  if (k === 'gray') return Math.round(d[i]! * 0.2126 + d[i + 1]! * 0.7152 + d[i + 2]! * 0.0722)
  if (k === 'delta') return Math.abs(d[i]! - d[i + 2]!)
  return d[i + (k === 'r' ? 0 : k === 'g' ? 1 : k === 'b' ? 2 : 3)]!
}
export function mask(p: Input, k: Part = 'gray') {
  if ('tiles' in p) return p
  return build(p, 0, (_, x, y, w, h) => tile(x, y, w, h, (u, v) => component(p, k, u, v)))
}
export function gray(m: Mask): Image {
  const data = new Uint8Array(size(m) * 4)
  for (let y = 0, i = 0; y < m.height; y++)
    for (let x = 0; x < m.width; x++, i += 4) {
      data[i] = data[i + 1] = data[i + 2] = at(m, x, y)
      data[i + 3] = 255
    }
  return { width: m.width, height: m.height, data }
}
export function replace(
  image: Image,
  parts: Partial<Record<(typeof colors)[number], Mask>>,
  preserve = true,
): Image {
  const data = image.data.slice()
  for (const [k, c] of colors.entries()) {
    const m = parts[c]
    if (!m || (k === 3 && preserve)) continue
    check(m.width === image.width && m.height === image.height)
    for (let y = 0, i = k; y < m.height; y++)
      for (let x = 0; x < m.width; x++, i += 4) data[i] = at(m, x, y)
  }
  return { ...image, data }
}
export type View = {
  show: string
  color: boolean
  invert: boolean
  overlay?: { hex: string; opacity: number; masked: boolean }
}
export function display(p: Image, m: Mask | undefined, view: View): Image {
  const data = p.data.slice(),
    s = view.show,
    one = s.length === 1 && s !== 'm',
    o = view.overlay
  const tint = [1, 3, 5].map((i) => parseInt(o?.hex.slice(i, i + 2) ?? '00', 16))
  for (let i = 0; i < data.length; i += 4) {
    const q = m ? at(m, (i / 4) % p.width, Math.floor(i / 4 / p.width)) : 0,
      v = view.invert ? 255 - q : q
    const band = one ? p.data[i + 'rgba'.indexOf(s)]! : 0
    for (let c = 0; c < 3; c++) {
      if (m && o) {
        const a = ((o.masked ? 255 - v : v) / 255) * o.opacity
        data[i + c] = Math.round(p.data[i + c]! * (1 - a) + a * tint[c]!)
      } else if (m) data[i + c] = v
      else {
        const n =
          one && (!view.color || s === 'a') ? band : s.includes(colors[c]!) ? p.data[i + c]! : 0
        data[i + c] = view.invert ? 255 - n : n
      }
    }
    data[i + 3] = 255
  }
  return { width: p.width, height: p.height, data }
}
export function histogram(p: Input, part: Part | 'rgb', data = false) {
  const bins = new Float64Array(256),
    rgb = [new Float64Array(256), new Float64Array(256), new Float64Array(256)]
  let count = 0
  for (let y = 0, i = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++, i += 4) {
      if (!data && 'data' in p && part !== 'a' && !p.data[i + 3]) continue
      count++
      if (part === 'rgb' && 'data' in p)
        for (let k = 0; k < 3; k++) {
          const n = p.data[i + k]!
          rgb[k]![n]!++
          bins[n]! += 1 / 3
        }
      else bins[component(p, part === 'rgb' ? 'gray' : part, x, y)]!++
    }
  return { bins, rgb, count, stats: summary(bins) }
}
export function fit(p: Size, max = 512) {
  const ratio = Math.min(1, max / Math.max(p.width, p.height))
  return {
    width: Math.max(1, Math.round(p.width * ratio)),
    height: Math.max(1, Math.round(p.height * ratio)),
  }
}
function cubic(x: number) {
  const d = Math.abs(x)
  return d < 1 ? 1 + d * d * (1.5 * d - 2.5) : 2 + d * (-4 + d * (2.5 - 0.5 * d))
}
export function sampler(p: Input, k: Part, target: Size, method: Slot['method']) {
  const w = p.width,
    h = p.height,
    sx = w / target.width,
    sy = h / target.height
  if (sx === 1 && sy === 1) return (x: number, y: number) => component(p, k, x, y)
  const read = (x: number, y: number) =>
    component(p, k, Math.max(0, Math.min(x, w - 1)), Math.max(0, Math.min(y, h - 1)))
  return (u: number, v: number) => {
    const x = (u + 0.5) * sx - 0.5,
      y = (v + 0.5) * sy - 0.5,
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j
    if (method === 'nearest') return read(Math.floor(x + 0.5), Math.floor(y + 0.5))
    if (method === 'bilinear')
      return (
        (read(i, j) * (1 - a) + read(i + 1, j) * a) * (1 - b) +
        (read(i, j + 1) * (1 - a) + read(i + 1, j + 1) * a) * b
      )
    let sum = 0
    if (method === 'area') {
      const l = u * sx,
        t = v * sy,
        r = l + sx,
        d = t + sy
      for (let yy = Math.floor(t); yy < d; yy++)
        for (let xx = Math.floor(l); xx < r; xx++)
          sum +=
            read(xx, yy) *
            (Math.min(r, xx + 1) - Math.max(l, xx)) *
            (Math.min(d, yy + 1) - Math.max(t, yy))
      return sum / (sx * sy)
    }
    for (let yy = j - 1; yy <= j + 2; yy++)
      for (let xx = i - 1; xx <= i + 2; xx++) sum += read(xx, yy) * cubic(x - xx) * cubic(y - yy)
    return Math.min(255, Math.max(0, sum))
  }
}
export function resized(p: Input, s: Size, method: Slot['method'] = 'nearest'): Image {
  const read = colors.map((c) => sampler(p, c, s, method)),
    data = new Uint8Array(size(s) * 4)
  for (let y = 0, i = 0; y < s.height; y++)
    for (let x = 0; x < s.width; x++)
      for (let k = 0; k < 4; k++)
        data[i++] = k === 3 && 'tiles' in p ? 255 : clampByte(read[k]!(x, y))
  return { width: s.width, height: s.height, data }
}
export const calculation = z.strictObject({
  mode: z.enum(modes),
  opacity: z.number().min(0).max(1),
  scale: z.number().min(0.01).max(16),
  offset: z.number().min(-255).max(255),
  invert: z.boolean(),
  a: z.boolean(),
  b: z.boolean(),
  method: z.enum(methods),
  align: z.enum(['stretch', 'center', 'topLeft', 'reject']),
})
export type Calculation = z.infer<typeof calculation>
export const initial: Calculation = {
  mode: 'multiply',
  opacity: 1,
  scale: 1,
  offset: 0,
  invert: false,
  a: false,
  b: false,
  method: 'bilinear',
  align: 'stretch',
}
export function calculate(p: Mask, q: Mask, s: Size, options: Calculation, m?: Mask) {
  const v = calculation.parse(options)
  check(!m || (m.width === s.width && m.height === s.height), 'invalidSize')
  function read(source: Mask) {
    const mismatch = source.width !== s.width || source.height !== s.height
    check(!mismatch || v.align !== 'reject', 'invalidSize')
    if (!mismatch || v.align === 'stretch') return sampler(source, 'gray', s, v.method)
    const center = v.align === 'center',
      dx = center ? Math.floor((source.width - s.width) / 2) : 0,
      dy = center ? Math.floor((source.height - s.height) / 2) : 0
    return (x: number, y: number) => at(source, x + dx, y + dy)
  }
  const a = read(p),
    b = read(q),
    op =
      separate[
        v.mode === 'minimum'
          ? 'darken'
          : v.mode === 'maximum'
            ? 'lighten'
            : v.mode === 'add'
              ? 'linearDodge'
              : v.mode
      ]!
  return build(s, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, r) => {
      const start = a(u, r) / 255,
        other = b(u, r) / 255,
        value = unit(
          op(v.a ? 1 - start : start, v.b ? 1 - other : other) * v.scale + v.offset / 255,
        )
      const weight = v.opacity * (m ? at(m, u, r) / 255 : 1)
      return Math.round(255 * (start + ((v.invert ? 1 - value : value) - start) * weight))
    }),
  )
}
