import { cache } from '../brush/tip'
import { accumulate } from '../brush/composite'
import { levels, interpolate } from '../adjust/curves'
import { build, at, key, type Mask, type Tiles } from '../selection/mask'
import { clampByte } from './pixels'
import { check } from '../file/project/limits'

export const tools = [
  'brush',
  'pencil',
  'eraser',
  'gradient',
  'bucket',
  'clone',
  'blur',
  'sharpen',
  'dodge',
  'burn',
] as const
export type Ink = {
  tool: (typeof tools)[number]
  size: number
  value: number
  opacity: number
  flow: number
  hardness: number
  pressure: boolean
  dual: boolean
  dx: number
  dy: number
}
export type Point = { x: number; y: number; pressure: number }
export const ink: Ink = {
  tool: 'brush',
  size: 32,
  value: 255,
  opacity: 1,
  flow: 1,
  hardness: 75,
  pressure: true,
  dual: false,
  dx: 10,
  dy: 0,
}
export function tone(m: Mask, black: number, white: number, gamma: number, mid: number) {
  check(black < white && gamma > 0 && Number.isFinite(mid), 'invalidSize')
  const curve = interpolate([
    { x: 0, y: 0 },
    { x: 128, y: mid },
    { x: 255, y: 255 },
  ])
  const lut = Uint8Array.from({ length: 256 }, (_, v) =>
    clampByte(curve(levels(v, { black, white, gamma, low: 0, high: 255 }))),
  )
  return build(m, lut[m.base]!, (i) => {
    const a = m.tiles[i]
    return typeof a === 'number' ? lut[a] : a?.map((v) => lut[v]!)
  })
}
export function stroke(m: Mask, points: Point[], s: Ink, selection?: Mask) {
  const { width: w, height: h } = m,
    a = points[0],
    b = points.at(-1)
  if (!a || !b) return m
  const touched: Tiles = {},
    weights = new Map<number, Float32Array>()
  const read = (x: number, y: number) =>
    at(m, Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y)))
  function dot(x: number, y: number, amount: number, value = s.value) {
    if (x < 0 || y < 0 || x >= w || y >= h || !amount) return
    const cov = selection ? at(selection, x, y) / 255 : 1
    if (!cov) return
    const k = key(x, y),
      left = x & ~255,
      top = y & ~255,
      width = Math.min(w - left, 256),
      height = Math.min(h - top, 256),
      i = (y - top) * width + x - left
    let t = touched[k] as Uint8Array | undefined
    if (!t) {
      const old = m.tiles[k] ?? m.base
      t = typeof old === 'number' ? new Uint8Array(width * height).fill(old) : old.slice()
      touched[k] = t
    }
    const src = at(m, x, y)
    if (s.tool === 'eraser') value = 0
    if (s.tool === 'clone') value = read(x - s.dx, y - s.dy)
    if (s.tool === 'blur' || s.tool === 'sharpen') {
      const mean = (read(x - 1, y) + read(x + 1, y) + read(x, y - 1) + read(x, y + 1) + src * 4) / 8
      value = s.tool === 'blur' ? mean : 2 * src - mean
    }
    if (s.tool === 'dodge') value = src + (255 - src) * 0.3
    if (s.tool === 'burn') value = src * 0.7
    if (s.tool !== 'bucket' && s.tool !== 'gradient') {
      let f = weights.get(k)
      if (!f) {
        f = new Float32Array(t.length)
        weights.set(k, f)
      }
      amount = f[i] = accumulate(f[i]!, amount * s.flow)
    }
    t[i] = clampByte(src + (value - src) * amount * s.opacity * cov)
  }
  if (s.tool === 'gradient') {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = dx * dx + dy * dy
    if (!len) return m
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - a.x) * dx + (y + 0.5 - a.y) * dy) / len))
        dot(x, y, 1, 255 - s.value + t * (2 * s.value - 255))
      }
  } else if (s.tool === 'bucket') {
    const x = Math.floor(a.x),
      y = Math.floor(a.y),
      n = at(m, x, y)
    if (x < 0 || y < 0 || x >= w || y >= h) return m
    const seen = new Uint8Array(w * h),
      stack = [y * w + x]
    const ok = (u: number, v: number) =>
      u >= 0 &&
      v >= 0 &&
      u < w &&
      v < h &&
      !seen[v * w + u] &&
      at(m, u, v) === n &&
      (!selection || at(selection, u, v) > 0)
    while (stack.length) {
      const i = stack.pop()!,
        v = Math.floor(i / w)
      let u = i % w
      if (!ok(u, v)) continue
      while (ok(u - 1, v)) u--
      let above = false,
        below = false
      for (; ok(u, v); u++) {
        seen[v * w + u] = 1
        dot(u, v, 1)
        const p = ok(u, v - 1),
          q = ok(u, v + 1)
        if (p && !above) stack.push((v - 1) * w + u)
        if (q && !below) stack.push((v + 1) * w + u)
        above = p
        below = q
      }
    }
  } else {
    for (const [i, end] of points.entries()) {
      const start = points[i - 1] ?? end,
        n = Math.max(
          1,
          Math.ceil(Math.hypot(end.x - start.x, end.y - start.y) / Math.max(0.5, s.size * 0.12)),
        )
      for (let j = 1; j <= n; j++) {
        const ratio = j / n,
          x = start.x + (end.x - start.x) * ratio,
          y = start.y + (end.y - start.y) * ratio
        const force = s.pressure
          ? Math.max(0.05, start.pressure + (end.pressure - start.pressure) * ratio)
          : 1
        const d = Math.max(1, s.size * force),
          r = d / 2,
          tip = cache.get({ hardness: s.hardness, angle: 0, roundness: 100 }, d)
        for (let v = Math.max(0, Math.floor(y - r)); v < Math.min(h, y + r + 1); v++)
          for (let u = Math.max(0, Math.floor(x - r)); u < Math.min(w, x + r + 1); u++) {
            const dx = u + 0.5 - x,
              dy = v + 0.5 - y
            let weight =
              s.tool === 'pencil' ? Number(dx * dx + dy * dy <= r * r) : tip.sample(dx, dy)
            if (s.dual) weight *= tip.sample(dx * 0.75 + dy * 0.6, dy * 1.6)
            dot(u, v, weight * force)
          }
      }
    }
  }
  return build(m, m.base, (i) => touched[i] ?? m.tiles[i])
}
