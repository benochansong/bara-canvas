import { alpha, blur, invert, lut, morph, sample, signed, threshold, type Mask } from './masks'
import { unit, noise, blend, type RGB } from '../blend/math'
import { seedFor } from '../blend/settings'
import { gradientAt, patternSampler, rgb, type Sample } from './fills'
import { vector, type Fx, type Style, supported } from './model'
import type { Plane, Stage } from './renderer'
type Field = {
  serial: number
  a: Mask
  w: number
  ratio: number
  pad: number
  cache: Map<string, Mask>
}
export const maskStats = { bytes: 0, hits: 0, builds: 0 }
let serial = 0
const fields: Field[] = []
export function clearMasks() {
  fields.length = 0
  maskStats.bytes = 0
}
export function field(data: Uint8ClampedArray, w: number, ratio = 1, pad = 0) {
  const a = alpha(data),
    match = fields.findIndex(
      (v) =>
        v.w === w &&
        v.pad === pad &&
        v.ratio === ratio &&
        a.length === v.a.length &&
        !v.a.some((x, i) => a[i] !== x),
    )
  if (match >= 0) {
    const f = fields.splice(match, 1)[0]!
    fields.unshift(f)
    return f
  }
  const f: Field = { serial: ++serial, a, w, ratio, pad, cache: new Map() }
  fields.unshift(f)
  maskStats.bytes += a.byteLength
  prune()
  return f
}
function prune() {
  while (maskStats.bytes > 40 * 1024 ** 2 || fields.length > 8) {
    const f = fields.at(-1)!
    if (fields.length === 1 && f.cache.size) {
      f.cache.delete(f.cache.keys().next().value!)
      maskStats.bytes -= f.a.byteLength
    } else {
      fields.pop()
      maskStats.bytes -= f.a.byteLength * (1 + f.cache.size)
    }
  }
}
function reuse(f: Field, key: unknown, build: () => Mask) {
  const id = JSON.stringify(key),
    prev = f.cache.get(id)
  if (prev) {
    maskStats.hits++
    return prev
  }
  const mask = build()
  maskStats.builds++
  if (fields.includes(f)) {
    f.cache.set(id, mask)
    maskStats.bytes += mask.byteLength
    prune()
  }
  return mask
}
export function padding(s: Style, zoom: number) {
  let n = 0
  for (const e of s.effects) {
    if (!supported(e) || !e.enabled || !('size' in e)) continue
    n = Math.max(
      n,
      e.size + ('distance' in e ? e.distance : 0) + (e.type === 'bevel' ? e.soften : 0),
    )
  }
  return n ? Math.ceil((n * zoom * s.scale) / 100) + 5 : 0
}
export function strokeDistance(d: number, e: Extract<Fx, { type: 'stroke' }>, z: number) {
  const r = e.size * z
  const center = e.position === 'outside' ? r / 2 : e.position === 'inside' ? -r / 2 : 0
  return Math.abs(d - center) - r / 2
}
export function normal(a: Mask, w: number, i: number, k: number, sobel = false) {
  const x = i % w,
    y = Math.floor(i / w),
    p = (dx: number, dy: number) =>
      a[Math.max(0, Math.min(y + dy, a.length / w - 1)) * w + Math.max(0, Math.min(w - 1, x + dx))]!
  const gx = (dy: number) => p(1, dy) - p(-1, dy),
    gy = (dx: number) => p(dx, 1) - p(dx, -1)
  const dx = sobel ? (gx(-1) + 2 * gx(0) + gx(1)) / 8 : gx(0) / 2
  const dy = sobel ? (gy(-1) + 2 * gy(0) + gy(1)) / 8 : gy(0) / 2
  const length = Math.hypot(k * dx, k * dy, 1)
  return [(-k * dx) / length, (-k * dy) / length, 1 / length] as RGB
}
type Bevel = Extract<Fx, { type: 'bevel' }>
export function profile(e: Bevel, d: number, r: number) {
  const n = d / Math.max(0.01, r)
  const x = unit(
    e.style === 'innerBevel'
      ? -n
      : e.style === 'outerBevel'
        ? 1 - n
        : e.style === 'pillow'
          ? Math.abs(n)
          : e.style === 'strokeEmboss'
            ? -n
            : 0.5 - n,
  )
  return e.technique === 'chiselHard'
    ? x
    : e.technique === 'smooth'
      ? Math.sin((x * Math.PI) / 2)
      : x * x * (3 - 2 * x)
}
function lighting(
  p: Plane,
  f: Field,
  d: Mask,
  e: Bevel,
  z: number,
  strokes: Extract<Fx, { type: 'stroke' }>[],
) {
  const r = e.size * z,
    stroke = e.style === 'strokeEmboss' ? strokes.at(-1) : undefined
  if (!r || (e.style === 'strokeEmboss' && !stroke)) return
  const face = (v: number) => (stroke ? strokeDistance(v, stroke, z) : v)
  const map = lut(e.contour),
    gloss = lut(e.gloss),
    texture = e.texture ? patternSampler(e, p.space) : null,
    m = p.inverse,
    c: RGB = [0, 0, 0]
  const key = [
    e.style,
    e.size,
    e.technique,
    e.soften,
    e.contour,
    stroke?.position,
    stroke?.size,
    z,
    texture && [
      e.pattern,
      e.scale,
      e.x,
      e.y,
      e.linked,
      e.invert,
      e.textureDepth,
      p.space,
      m.a,
      m.d,
      m.e,
      m.f,
    ],
  ]
  const height = reuse(f, key, () =>
    blur(
      d.map((v, i) => {
        const u = profile(e, face(v), r)
        let h = map(u)
        if (texture) {
          const tx = ((i % f.w) - f.pad + 0.5) * f.ratio,
            ty = (Math.floor(i / f.w) - f.pad + 0.5) * f.ratio
          const a = texture(tx * m.a + ty * m.c + m.e, tx * m.b + ty * m.d + m.f, c)
          h += ((a * ((c[0] + c[1] + c[2]) / 3 - 0.5) * e.textureDepth) / 100) * (e.invert ? -1 : 1)
        }
        return unit(h)
      }),
      f.w,
      e.soften * z,
    ),
  )
  const light = e.global ? p.light : e,
    angle = (light.angle * Math.PI) / 180,
    alt = (light.altitude * Math.PI) / 180
  const lx = Math.cos(angle) * Math.cos(alt),
    ly = -Math.sin(angle) * Math.cos(alt),
    lz = Math.sin(alt)
  const k = ((Math.max(r, 1) * e.depth) / 100) * (e.down ? -1 : 1)
  return d.map((v, i) => {
    const t = face(v)
    if ((t > 0 || !texture) && Math.abs(t) > r + e.soften * z + 1) return 0
    if (e.style === 'outerBevel' ? t < 0 : (e.style === 'innerBevel' || stroke) && t > 0) return 0
    const [x, y, h] = normal(height, f.w, i, k, e.aa)
    const diffuse = x * lx + y * ly + h * lz
    const half = Math.max(0, (x * lx + y * ly + h * (lz + 1)) / Math.sqrt(2 + 2 * lz))
    const specular = half ** 18 - ((lz + 1) / 2) ** 9
    const value = diffuse - lz + specular * 0.6
    return Math.sign(value) * gloss(Math.abs(value)) * Math.min(1, Math.abs(value) * 12)
  })
}
type Pass = { fx: Fx; mask: (i: number, x: number, y: number) => number; sample: Sample }
export function shade(p: Plane, stages: Stage[], fill: number, f: Field) {
  const { width, data, inverse: m } = p,
    { a, w, pad, ratio } = f
  if (!a.some(Boolean)) {
    data.fill(0)
    return
  }
  const z = (p.zoom * p.space.scale) / ratio
  const d = reuse(f, 'distance', () => signed(a, w))
  const inside: Pass[] = [],
    outside: Pass[] = [],
    over: Pass[] = []
  const strokes = stages.map((s) => s.fx).filter((e) => e.type === 'stroke')
  function at(mask: Mask, i: number, dx = 0, dy = 0) {
    const x = i % width,
      y = Math.floor(i / width)
    if (ratio === 1 && !dx && !dy) return mask[(y + pad) * w + x + pad]!
    return sample(mask, w, (x + 0.5) / ratio - 0.5 + pad - dx, (y + 0.5) / ratio - 0.5 + pad - dy)
  }
  for (const stage of stages) {
    const { fx: e } = stage
    if (!('size' in e)) {
      inside.push({ ...stage, mask: () => 1 })
      continue
    }
    const size = e.size * z
    if (e.type === 'stroke') {
      const pass: Pass = { ...stage, mask: (i) => threshold(strokeDistance(at(d, i), e, z), e.aa) }
      if (e.chromaGradient && e.gradientAxis === 'Across') {
        let progress = 0
        pass.mask = (i) => {
          const distance = at(d, i)
          progress =
            distance / Math.max(size, 1e-7) +
            (e.position === 'inside' ? 1 : e.position === 'center' ? 0.5 : 0)
          return threshold(strokeDistance(distance, e, z), e.aa)
        }
        pass.sample = (_, y, out) => stage.sample(progress, y, out)
      }
      if (e.position === 'inside') inside.push(pass)
      else over.push(pass)
      continue
    }
    const remap = lut(e.contour)
    const vectorAngle = 'global' in e && e.global ? p.light.angle : 'angle' in e ? e.angle : 0
    const v = vector(vectorAngle, 'distance' in e ? e.distance * z : 0)
    if (e.type === 'bevel') {
      const levels = lighting(p, f, d, e, z, strokes)
      if (!levels) continue
      for (const high of [false, true]) {
        const color = rgb(high ? e.highlight : e.shadow)
        const fx = {
          ...e,
          opacity: (e.opacity * (high ? e.high : e.low)) / 100,
          blendMode: high ? e.highlightMode : e.shadowMode,
        }
        const pass = {
          fx,
          sample: (_: number, __: number, c: RGB) => {
            c[0] = color[0]
            c[1] = color[1]
            c[2] = color[2]
            return 1
          },
          mask: (i: number) => unit(at(levels, i) * (high ? 1 : -1)),
        }
        if (e.style === 'innerBevel') inside.push(pass)
        else over.push(pass)
      }
      continue
    }
    if (e.type === 'satin') {
      const b = reuse(f, ['satin', size, v], () =>
        blur(
          a.map((_, i) => {
            const x = i % w,
              y = Math.floor(i / w)
            return Math.abs(sample(a, w, x + v.x, y + v.y) - sample(a, w, x - v.x, y - v.y))
          }),
          w,
          size,
        ),
      )
      inside.push({
        ...stage,
        mask: (i) => {
          const n = remap(at(b, i))
          return e.invert ? 1 - n : n
        },
      })
      continue
    }
    const inner = e.type === 'innerShadow' || e.type === 'innerGlow'
    const spread = (size * e.spread) / 100,
      r = size - spread
    const glow = e.type === 'innerGlow' || e.type === 'outerGlow'
    const precise = glow && e.technique === 'precise'
    const grad = glow && e.fill === 'gradient' ? gradientAt(e.gradient) : undefined
    const b = precise
      ? undefined
      : reuse(f, ['blur', inner, size, spread], () => {
          const mask = morph(a, d, inner ? -spread : spread)
          return blur(inner ? invert(mask) : mask, w, r)
        })
    const phase = e.seed ?? stage.seed
    let level = 0
    const mask = (i: number, x: number, y: number) => {
      const pos = at(d, i),
        dist = inner ? -pos : pos
      const u = at(a, i)
      if (!inner && e.type === 'outerGlow' && u >= 1) return 0
      if (!inner && e.type === 'dropShadow' && e.knockout && u >= 1) return 0
      let amount = b ? at(b, i, v.x, v.y) : unit(1 - (dist - spread) / Math.max(0.5, r)) ** 2
      if (glow) {
        if (dist > size + 1 && !(e.type === 'innerGlow' && e.source === 'center')) return 0
        if (!precise) amount = unit(amount * 1.8)
        amount = unit((amount * 50) / e.range)
      }
      if (e.type === 'innerGlow' && e.source === 'center')
        amount = 1 - unit(1 - (dist - spread) / Math.max(1, r))
      if (amount <= 0) return 0
      const random = noise(Math.floor(x), Math.floor(y), phase)
      level = unit(1 - amount + (glow ? ((random - 0.5) * e.jitter) / 100 : 0))
      const value = remap(e.aa ? amount : Math.round(255 * amount) / 255)
      const cut = !inner && (glow || (e.type === 'dropShadow' && e.knockout)) ? 1 - u : 1
      return unit(value + ((random - 0.5) * e.noise) / 100) * cut
    }
    ;(inner ? inside : outside).push({
      fx: e,
      mask,
      sample: grad ? (_, __, c) => grad(level, c) : stage.sample,
    })
  }
  const c: RGB = [0, 0, 0],
    src: RGB = [0, 0, 0]
  let coverage = 0
  function mix(s: RGB, sa: number, mode: Fx['blendMode']) {
    if (!sa) return
    const col = mode === 'normal' || !coverage ? s : blend(mode, c, s)
    const next = sa + (1 - sa) * coverage
    for (let k = 0; k < 3; k++)
      c[k] =
        (sa * ((1 - coverage) * s[k]! + coverage * col[k]!) + (1 - sa) * coverage * c[k]!) / next
    coverage = next
  }
  function run(passes: Pass[], j: number, x: number, y: number) {
    for (const { fx, mask, sample } of passes) {
      const n = mask(j, x, y)
      if (n <= 0) continue
      let sa = (n * sample(x, y, src) * fx.opacity) / 100
      if (fx.blendMode === 'dissolve')
        sa = Number(noise(Math.floor(x), Math.floor(y), seedFor(fx.id)) < sa)
      mix(src, sa, fx.blendMode)
    }
  }
  for (let i = 0; i < data.length; i += 4) {
    const j = i / 4,
      tx = (j % width) + 0.5,
      ty = Math.floor(j / width) + 0.5
    const x = m.a * tx + m.c * ty + m.e,
      y = m.b * tx + m.d * ty + m.f
    const shape = data[i + 3]! / 255
    coverage = 0
    run(outside, j, x, y)
    if (shape) {
      const outer: RGB = [...c],
        alpha = coverage
      coverage = fill
      for (let k = 0; k < 3; k++) c[k] = data[i + k]! / 255
      run(inside, j, x, y)
      const body: RGB = [...c],
        opacity = coverage * shape
      for (let k = 0; k < 3; k++) c[k] = outer[k]!
      coverage = alpha
      mix(body, opacity, 'normal')
    }
    run(over, j, x, y)
    for (let k = 0; k < 3; k++) data[i + k] = coverage ? c[k]! * 255 : 0
    data[i + 3] = coverage * 255
  }
}
