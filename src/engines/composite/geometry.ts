import type { Point, Size, Bounds } from '../../core/types/geometry'
import {
  around,
  identity,
  bounds,
  inverse,
  mapQuad,
  mul,
  normalized,
  project,
  pt,
  rect,
  rotate,
  translate,
  validateQuad,
  type Matrix,
} from '../transform/matrix'
import { check } from '../file/project/limits'
import { at } from '../selection/mask'
import { valid } from '../luma/engine'
import {
  active,
  base,
  memory,
  options,
  type Draft,
  type Input,
  type Options,
  type Source,
} from './model'
import type { Image } from '../channels/png'
export function projector(s: Size, v: Options) {
  const f = s.width / (2 * Math.tan((v.fov * Math.PI) / 360)),
    cx = s.width * v.centerX,
    cy = s.height * v.centerY
  const level = mul(translate(v.offsetX, v.offsetY), around(pt(cx, cy), rotate(v.horizon))),
    back = inverse(level)
  const sphere = v.projection === 'spherical',
    flat = v.projection === 'planar'
  function forward(p: Point) {
    const x = p.x - cx,
      y = p.y - cy,
      k = Math.hypot(x, f)
    return project(
      level,
      flat ? p : pt(cx + f * Math.atan2(x, f), cy + f * (sphere ? Math.atan2(y, k) : y / k)),
    )
  }
  function undo(p: Point) {
    const a = project(back, p)
    if (flat) return a
    const t = (a.x - cx) / f,
      u = (a.y - cy) / f
    if (Math.abs(t) >= Math.PI / 2 || (sphere && Math.abs(u) >= Math.PI / 2)) return pt(-1e9, -1e9)
    return pt(cx + f * Math.tan(t), cy + (f * (sphere ? Math.tan(u) : u)) / Math.cos(t))
  }
  return { forward, undo, f, unchanged: flat && level.every((v, i) => v === identity[i]) }
}
export type Projection = ReturnType<typeof projector>
export function extent(s: Source, p: Projection) {
  const m = normalized(s.matrix, s),
    q = mapQuad(m, rect(s))
  validateQuad(q)
  const list: Point[] = []
  for (let j = 0; j < 4; j++) {
    const a = q[j]!,
      b = q[(j + 1) % 4]!,
      count = Math.max(16, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8))
    check(count < 10000, 'tooLarge')
    for (let i = 0; i <= count; i++)
      list.push(p.forward(pt(a.x + ((b.x - a.x) * i) / count, a.y + ((b.y - a.y) * i) / count)))
  }
  return list
}
export function canvas(d: Draft) {
  const items = active(d),
    r = base(d),
    v = d.options
  options.parse(v)
  check(r && items.length >= 2 && d.items.length <= 20, 'chMissing')
  const p = projector(r.s, v)
  const list = items.flatMap((a) => {
    valid(a.image)
    check(
      a.s.width === a.image.width &&
        a.s.height === a.image.height &&
        (!a.mask || (a.mask.width === a.s.width && a.mask.height === a.s.height)),
      'invalidSize',
    )
    return extent(a.s, p)
  })
  const b =
    v.manualCrop ?? (v.fit ? bounds(list) : { x: 0, y: 0, width: r.s.width, height: r.s.height })
  const x = Math.floor(b.x + 1e-7),
    y = Math.floor(b.y + 1e-7)
  const width = Math.ceil(b.x + b.width - x - 1e-7),
    height = Math.ceil(b.y + b.height - y - 1e-7)
  check(width > 0 && height > 0 && width <= 163840 && height <= 163840, 'invalidSize')
  return { x, y, width, height }
}
export function estimate(d: Draft, box: Bounds, max = Infinity) {
  const scale = Math.min(d.options.resolution, max / Math.max(box.width, box.height))
  const width = Math.max(1, Math.round(box.width * scale)),
    height = Math.max(1, Math.round(box.height * scale)),
    n = width * height,
    count = active(d).length
  const input = memory(d.items) + (d.depth?.bytes ?? 0),
    output = n * 4,
    masks = n * count * 5,
    scratch = n * (72 + count * 8),
    bands = d.options.levels ? n * 72 : 0
  const bytes = input * 2 + output + masks + scratch + bands
  return {
    width,
    height,
    scale,
    input,
    output,
    masks,
    scratch,
    bands,
    bytes,
    ok: width <= 8192 && height <= 8192 && input <= 384 * 1024 ** 2 && bytes <= 2048 * 1024 ** 2,
  }
}
export function unmap(p: Point, m: Matrix, pj: Projection) {
  const q = pj.undo(p)
  const det = m[6] * q.x + m[7] * q.y + m[8]
  if (Math.abs(det) < 1e-9) return pt(-1e9, -1e9)
  return project(m, q)
}
export type Surface = { image: Image; manual?: Uint8Array }
export function resample(a: Input, pj: Projection, b: Bounds, s: Size): Surface {
  const { width, height } = s,
    { data: d, width: w, height: h } = a.image,
    m = inverse(a.s.matrix)
  // Return an independent surface. Ignore latent RGB and mask values where
  // alpha is zero, just like the general premultiplied sampler below.
  if (
    pj.unchanged &&
    m.every((v, i) => v === identity[i]) &&
    !b.x &&
    !b.y &&
    width === w &&
    height === h &&
    b.width === w &&
    b.height === h
  ) {
    const data = d.slice(),
      manual = a.mask ? new Uint8Array(w * h).fill(128) : undefined
    for (let i = 0, j = 0; j < data.length; i++, j += 4) {
      if (!data[j + 3]) {
        data[j] = data[j + 1] = data[j + 2] = 0
        continue
      }
      if (manual && a.mask) manual[i] = at(a.mask, i % w, Math.floor(i / w))
      data[j + 3] = Math.round(data[j + 3]! * a.s.opacity)
    }
    return { image: { width, height, data }, manual }
  }
  const data = new Uint8Array(width * height * 4),
    manual = a.mask ? new Uint8Array(width * height).fill(128) : undefined
  for (let y = 0, j = 0; y < height; y++)
    for (let x = 0; x < width; x++, j += 4) {
      const q = unmap(
        pt(b.x + ((x + 0.5) * b.width) / width, b.y + ((y + 0.5) * b.height) / height),
        m,
        pj,
      )
      if (q.x < 0 || q.y < 0 || q.x >= w || q.y >= h) continue
      const u = q.x - 0.5,
        v = q.y - 0.5,
        i = Math.floor(u),
        k = Math.floor(v),
        tx = u - i,
        ty = v - k
      let alpha = 0,
        r = 0,
        g = 0,
        blue = 0
      for (let corner = 0; corner < 4; corner++) {
        const xx = Math.min(w - 1, Math.max(0, i + (corner & 1))),
          yy = Math.min(h - 1, Math.max(0, k + (corner >> 1))),
          o = 4 * (yy * w + xx)
        const z = d[o + 3]! * (corner & 1 ? tx : 1 - tx) * (corner & 2 ? ty : 1 - ty)
        alpha += z
        r += d[o]! * z
        g += d[o + 1]! * z
        blue += d[o + 2]! * z
      }
      if (!alpha) continue
      if (manual && a.mask) manual[j / 4] = at(a.mask, Math.floor(q.x), Math.floor(q.y))
      data[j] = Math.round(r / alpha)
      data[j + 1] = Math.round(g / alpha)
      data[j + 2] = Math.round(blue / alpha)
      data[j + 3] = Math.round(alpha * a.s.opacity)
    }
  return { image: { width, height, data }, manual }
}
export function overlap(a: Bounds, b: Bounds) {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  }
}
// Maximal opaque rectangle in O(width * height), including holes and ragged boundaries.
export function trim(im: Image): Bounds {
  const { width: w, height: h, data } = im,
    runs = new Int32Array(w + 1)
  let best = { width: 0, height: 0, x: 0, y: 0 }
  for (let y = 0; y < h; y++) {
    const stack: number[] = []
    for (let x = 0; x <= w; x++) {
      runs[x] = x < w && data[(x + y * w) * 4 + 3]! >= 254 ? runs[x]! + 1 : 0
      while (stack.length && runs[stack.at(-1)!]! > runs[x]!) {
        const height = runs[stack.pop()!]!,
          left = (stack.at(-1) ?? -1) + 1
        if ((x - left) * height > best.width * best.height)
          best = { width: x - left, height, x: left, y: y - height + 1 }
      }
      stack.push(x)
    }
  }
  check(best.width, 'chMissing')
  return best
}
export function crop(im: Image, b: Bounds) {
  const { x, y, width, height } = b,
    data = new Uint8Array(width * height * 4)
  for (let i = 0; i < height; i++) {
    const j = ((y + i) * im.width + x) * 4
    data.set(im.data.subarray(j, j + width * 4), i * width * 4)
  }
  return { width, height, data }
}
