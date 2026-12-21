import { random, type Dab } from '../brush/dynamics'
import { bound } from '../brush/pressure'
import { wrap } from '../brush/input'
import { rgb, type Ink } from '../brush/settings'
import type { RGB } from '../blend/math'
import { procedural } from './procedural'
import type { Loaded, Material, Pixels } from './definition'
export type Style = Loaded & { background: Ink }
const rad = Math.PI / 180
export function textureMix(
  a: number,
  b: number,
  d: number,
  mode: Material['texture']['blend'] | 'intersect',
) {
  if (!a || !d) return a
  const combined =
    mode === 'overlay'
      ? a < 0.5
        ? 2 * a * b
        : 1 - 2 * (1 - a) * (1 - b)
      : mode === 'darken' || mode === 'intersect'
        ? Math.min(a, b)
        : mode === 'lighten'
          ? Math.max(a, b)
          : mode === 'subtract'
            ? Math.max(0, a - b)
            : a * b
  return bound(a + (combined - a) * bound(d))
}
export function scatter(d: Dab, m: Material, seed: number, send: (v: Dab) => void) {
  if (m.single && d.index) return
  const s = m.scatter,
    angle = (d.direction ?? 0) * rad,
    co = Math.cos(angle),
    si = Math.sin(angle)
  const radius = s.on ? ((d.size * s.amount) / 100) * (s.pressure ? (d.pressure ?? 1) : 1) : 0
  const count =
    m.single || !s.on
      ? 1
      : Math.max(1, Math.round(s.count * (1 - (random(seed, d.index ?? 0, 35) * s.jitter) / 100)))
  for (let j = 0; j < count; j++) {
    const i = (d.index ?? 0) * 16 + j,
      r = (k: number) => random(seed, i, k + 40) * 2 - 1
    const along = s.both ? radius * r(0) : 0,
      across = radius * r(1)
    const jitter = s.on ? (d.size * s.position) / 100 : 0
    send({
      ...d,
      stamp: i,
      x: d.x + co * along - si * across + jitter * r(2),
      y: d.y + si * along + co * across + jitter * r(3),
      size: bound(d.size * (1 + (m.scale * (r(4) - 1)) / 200), 0.1, 5000),
      angle: (d.angle ?? 0) + r(5) * m.rotation * 1.8,
      flip: m.flip && r(6) < 0,
    })
  }
}
export function tint(fg: RGB, bg: RGB, c: Material['colors'], d: Dab, seed: number): RGB {
  if (!c.on || !(c.mix || c.hue || c.saturation || c.brightness || c.purity)) return fg
  const next = (n: number) => random(seed, c.perTip ? (d.stamp ?? 0) : 0, n + 55)
  const control =
    c.source === 'random'
      ? next(0)
      : c.source === 'pressure'
        ? (d.pressure ?? 0)
        : c.source === 'tilt'
          ? (d.tilt ?? 0)
          : c.source === 'velocity'
            ? bound((d.velocity ?? 0) / 1500)
            : c.source === 'fade'
              ? bound((d.distance ?? 0) / 300)
              : 1
  const a = (control * c.mix) / 100
  const [r, g, b] = fg.map((v, i) => v * (1 - a) + bg[i]! * a) as RGB
  const v = Math.max(r, g, b),
    diff = v - Math.min(r, g, b)
  const angle = diff
    ? (v === r ? (g - b) / diff : v === g ? 2 + (b - r) / diff : 4 + (r - g) / diff) * 60
    : 0
  const h = wrap(angle + (2 * next(1) - 1) * c.hue * 1.8) / 60
  const sat = bound((v ? diff / v : 0) + (c.purity + (2 * next(2) - 1) * c.saturation) / 100)
  const value = bound(v + ((2 * next(3) - 1) * c.brightness) / 100)
  return [5, 3, 1].map(
    (n) => value * (1 - sat * bound(Math.min((n + h) % 6, 4 - ((n + h) % 6)))),
  ) as RGB
}
export function repeated(v: number, w: number, repeat: boolean, mirror: boolean) {
  const n = Math.floor(v / w)
  if (!repeat && n !== 0) return -1
  const p = Math.floor(v - n * w)
  return mirror && n % 2 ? w - 1 - p : p
}
function mapped(
  p: Pixels,
  o: Material['pattern'] | Material['texture'],
  originX: number,
  originY: number,
  scale = 1,
) {
  const k = 100 / o.scale / scale,
    c = Math.cos(o.rotation * rad) * k,
    s = Math.sin(o.rotation * rad) * k
  return (x: number, y: number) => {
    const a = x - originX - o.x,
      b = y - originY - o.y,
      m = 'mirror' in o && o.mirror
    const u = repeated(a * c + b * s, p.width, !('repeatX' in o) || o.repeatX, m),
      v = repeated(b * c - a * s, p.height, !('repeatY' in o) || o.repeatY, m)
    return u < 0 || v < 0 ? -1 : 4 * (u + p.width * v)
  }
}
function stamp(
  p: Pixels,
  size: number,
  angle: number,
  ratio: number,
  flip: boolean,
  nearest: boolean,
) {
  const scale = Math.max(p.width, p.height) / size,
    c = Math.cos(angle * rad) * scale,
    s = Math.sin(angle * rad) * scale
  const a = p.data,
    w = p.width,
    h = p.height
  return (x: number, y: number, out?: RGB) => {
    const u = (c * x + s * y) * (flip ? -1 : 1) + w / 2,
      v = (c * y - s * x) / ratio + h / 2
    if (u < 0 || v < 0 || u >= w || v >= h) return 0
    const i = (Math.floor(u) + Math.floor(v) * w) * 4
    if (nearest) {
      if (out) {
        out[0] = a[i]! / 255
        out[1] = a[i + 1]! / 255
        out[2] = a[i + 2]! / 255
      }
      return a[i + 3]! / 255
    }
    const l = Math.floor(u - 0.5),
      t = Math.floor(v - 0.5),
      fx = u - 0.5 - l,
      fy = v - 0.5 - t
    let alpha = 0,
      r = 0,
      g = 0,
      b = 0
    for (let dy = 0; dy <= 1; dy++)
      for (let dx = 0; dx <= 1; dx++) {
        const j = 4 * (bound(l + dx, 0, w - 1) + bound(t + dy, 0, h - 1) * w)
        const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * a[j + 3]!
        alpha += weight
        if (out) {
          r += a[j]! * weight
          g += a[j + 1]! * weight
          b += a[j + 2]! * weight
        }
      }
    if (out && alpha) {
      out[0] = r / (alpha * 255)
      out[1] = g / (alpha * 255)
      out[2] = b / (alpha * 255)
    }
    return alpha / 255
  }
}
export function shader(style: Style, d: Dab, seed: number, ink: Ink, first: Dab) {
  const { brush, assets, background } = style,
    m = brush.material,
    { texture: t, pattern: p, dual, colors } = m
  const idx = d.stamp ?? 0,
    angle = d.angle ?? 0,
    q = (d.roundness ?? 100) / 100
  const tip =
    m.shape === 'custom' ? assets.tip : m.shape === 'round' ? undefined : procedural('tip', m.shape)
  const origin = tip ? stamp(tip, d.size, angle, q, !!d.flip, m.nearest) : undefined
  const primary = m.preserve && !!origin
  const tex = t.on
    ? assets.texture && t.kind === 'custom'
      ? assets.texture
      : procedural('texture', t.kind)
    : undefined
  const pat = p.on
    ? assets.pattern && p.kind === 'custom'
      ? assets.pattern
      : procedural('pattern', p.kind)
    : undefined
  const pattern = pat ? mapped(pat, p, p.aligned ? 0 : first.x, p.aligned ? 0 : first.y) : undefined
  const shift = t.mapping === 'each',
    local = shift || t.mapping === 'brush'
  const ta = local ? angle : t.mapping === 'stroke' ? (d.direction ?? 0) : 0
  const tc = Math.cos(ta * rad),
    ts = Math.sin(ta * rad)
  const texture = tex
    ? mapped(
        tex,
        t,
        shift ? random(seed, idx, 71) * tex.width : 0,
        shift ? random(seed, idx, 72) * tex.height : 0,
        local ? d.size / 128 : 1,
      )
    : undefined
  const depth = (t.depth / 100) * (t.pressure ? (d.pressure ?? 1) : 1)
  const secondary = dual.on
    ? dual.shape === 'custom'
      ? assets.secondary
      : procedural('tip', dual.shape)
    : undefined
  const size = (dual.ratio * d.size) / 100
  const second = secondary
    ? stamp(secondary, size, angle + dual.angle, 1, dual.flip, m.nearest)
    : undefined
  const offsets = Array.from({ length: second ? dual.count : 0 }, (_, i) => {
    const dist = ((i - (dual.count - 1) / 2) * size * dual.spacing) / 100
    return [
      dist * Math.cos(angle * rad) +
        ((random(seed, idx, 80 + 2 * i) - 0.5) * size * dual.scatter) / 100,
      dist * Math.sin(angle * rad) +
        ((random(seed, idx, 81 + 2 * i) - 0.5) * size * dual.scatter) / 100,
    ] as const
  })
  const normalize = (v: Ink) => rgb(v.hex).map((x) => x / 255) as RGB
  const color = tint(normalize(ink), normalize(background), colors, colors.perTip ? d : first, seed)
  const output: RGB = [...color]
  const variable = primary || (!!pat && p.preserve && p.kind === 'custom') || colors.on
  const opacity = colors.on
    ? 1 - (random(seed, colors.perTip ? idx : 0, 59) * colors.opacity) / 100
    : 1
  return {
    custom: !!origin,
    color: variable ? output : undefined,
    opacity,
    sample(x: number, y: number, base: number) {
      const dx = x - d.x,
        dy = y - d.y
      let a = origin ? origin(dx, dy, primary ? output : undefined) : base
      if (!a) return 0
      if (texture && tex && depth) {
        const ux =
          t.mapping === 'document'
            ? x
            : tc * dx + ts * dy + (t.mapping === 'stroke' ? (d.distance ?? 0) : 0)
        const uy = t.mapping === 'document' ? y : (tc * dy - ts * dx) / (local ? q : 1)
        const j = texture(ux, uy),
          b = tex.data
        let v = ((0.2126 * b[j]! + 0.7152 * b[j + 1]! + 0.0722 * b[j + 2]!) * b[j + 3]!) / 65025
        v = bound((v - 0.5) * (1 + t.contrast / 100) ** 3 + 0.5 + t.brightness / 100)
        a = textureMix(a, t.invert ? 1 - v : v, depth, t.blend)
      }
      if (second && a) {
        let b = 0
        for (const [ox, oy] of offsets) b = Math.max(b, second(dx - ox, dy - oy))
        a = textureMix(a, b, dual.strength / 100, dual.blend)
      }
      if (pattern && pat && a) {
        const i = pattern(x, y)
        if (i < 0) return 0
        const b = pat.data
        a *= ((b[i + 3]! / 255) * p.opacity) / 100
        if (p.kind === 'custom' && p.preserve) {
          output[0] = b[i]! / 255
          output[1] = b[i + 1]! / 255
          output[2] = b[i + 2]! / 255
        }
      }
      return bound(a)
    },
  }
}
