import { fromHex } from '../color/space'
import { sobel } from '../magnetic/edges'
import { blur, index, light, radians, random, type Frame } from './blur'
import type { Params } from './model'
export function grain(p: Frame, v: Params<'addNoise'>) {
  const out = p.data.slice()
  if (!v.amount) return out
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue
    let delta = 0
    for (let k = 0; k < 3; k++) {
      if (!k || !v.mono) {
        const seed = v.seed + 2 * k,
          u = random(p, i, seed)
        delta =
          v.amount *
          2.55 *
          (v.distribution === 'uniform'
            ? 2 * u - 1
            : Math.sqrt(-2 * Math.log(Math.max(1e-10, u))) *
              Math.cos(2 * Math.PI * random(p, i, seed + 1)) *
              0.5)
      }
      out[i + k]! += delta
    }
  }
  return out
}
export function grid(p: Frame, v: Params<'mosaic'> | Params<'pixelate'>) {
  const d = p.data,
    out = d.slice(),
    n = Math.max(1, Math.round(v.size * p.scale)),
    avg = v.type === 'mosaic'
  if (n === 1) return out
  const start = (origin: number, offset: number) => ((((offset - origin) % n) + n) % n || n) - n
  const x0 = start(
    p.x,
    avg
      ? Math.round(v.offsetX * p.scale)
      : v.alignment === 'center'
        ? Math.floor((p.fullWidth - n) / 2)
        : 0,
  )
  const y0 = start(
    p.y,
    avg
      ? Math.round(v.offsetY * p.scale)
      : v.alignment === 'center'
        ? Math.floor((p.fullHeight - n) / 2)
        : 0,
  )
  for (let y = y0; y < p.height; y += n)
    for (let x = x0; x < p.width; x += n) {
      const top = Math.max(0, y),
        bottom = Math.min(y + n, p.height),
        left = Math.max(0, x),
        right = Math.min(x + n, p.width)
      let a = 0,
        r = 0,
        g = 0,
        b = 0,
        representative = -1,
        dist = Infinity
      for (let j = top; j < bottom; j++)
        for (let u = left; u < right; u++) {
          const i = (j * p.width + u) * 4,
            w = d[i + 3]!
          if (!w) continue
          if (avg) {
            a += w
            r += d[i]! * w
            g += d[i + 1]! * w
            b += d[i + 2]! * w
          } else {
            const center = v.sample === 'center',
              s =
                (u - (center ? Math.floor((left + right) / 2) : left)) ** 2 +
                (j - (center ? Math.floor((top + bottom) / 2) : top)) ** 2
            if (s < dist) {
              dist = s
              representative = i
            }
          }
        }
      if (!avg && representative >= 0) {
        a = 1
        r = d[representative]!
        g = d[representative + 1]!
        b = d[representative + 2]!
      }
      if (!a) continue
      for (let j = top; j < bottom; j++)
        for (let u = left; u < right; u++) {
          const i = (j * p.width + u) * 4
          if (avg && !v.preserveAlpha) out[i + 3] = a / ((right - left) * (bottom - top))
          if (!out[i + 3]) continue
          out[i] = r / a
          out[i + 1] = g / a
          out[i + 2] = b / a
        }
    }
  return out
}
export function diffuse(p: Frame, v: Params<'diffuse'>) {
  let d = p.data
  const radius = Math.max(1, Math.round(v.radius * p.scale)),
    amount = v.amount / 100
  for (let pass = 0; pass < v.iterations; pass++) {
    const out = d.slice()
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue
      const x = (i / 4) % p.width,
        y = Math.floor(i / 4 / p.width),
        l = light(d, i)
      if (v.mode === 'anisotropic') {
        for (const j of [
          index(p, x - radius, y),
          index(p, x + radius, y),
          index(p, x, y - radius),
          index(p, x, y + radius),
        ]) {
          const gain = (((amount * 0.23) / (1 + ((l - light(d, j)) / 22) ** 2)) * d[j + 3]!) / 255
          for (let k = 0; k < 3; k++) out[i + k]! += gain * (d[j + k]! - d[i + k]!)
        }
      } else {
        const offset = (k: number) =>
          Math.floor(random(p, i, v.seed + pass * 2 + k) * (2 * radius + 1)) - radius
        const j = index(p, x + offset(0), y + offset(1))
        if (
          !d[j + 3] ||
          (v.mode === 'darken' && light(d, j) >= l) ||
          (v.mode === 'lighten' && light(d, j) <= l)
        )
          continue
        for (let k = 0; k < 3; k++) out[i + k] = d[i + k]! + amount * (d[j + k]! - d[i + k]!)
      }
    }
    d = out
  }
  return d
}
export function oil(p: Frame, v: Params<'oilPaint'>) {
  const d = p.data,
    out = d.slice(),
    radius = Math.max(1, Math.round(v.brush * p.scale)),
    skip = Math.max(1, Math.floor(radius / 5))
  const dx = Math.cos(radians(v.angle)),
    dy = Math.sin(radians(v.angle))
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const x = (i / 4) % p.width,
      y = Math.floor(i / 4 / p.width),
      l = light(d, i)
    let min = Infinity,
      R = 0,
      G = 0,
      B = 0
    for (const u of [-1, 1])
      for (const z of [-1, 1]) {
        let r = 0,
          g = 0,
          b = 0,
          sum = 0,
          sq = 0,
          n = 0
        for (let a = 0; a <= radius; a += skip)
          for (let h = 0; h <= radius; h += skip) {
            const j = index(p, x + a * u, y + h * z),
              c = light(d, j),
              weight = d[j + 3]! / (1 + (100 - v.clean) * ((c - l) / 255) ** 2)
            n += weight
            r += weight * d[j]!
            g += weight * d[j + 1]!
            b += weight * d[j + 2]!
            sum += weight * c
            sq += weight * c * c
          }
        const variance = Math.max(0, sq / n - (sum / n) ** 2)
        if (variance < min) {
          min = variance
          R = r / n
          G = g / n
          B = b / n
        }
      }
    const amount = v.stylize / 100 / (1 + (v.detail * min) / 30000)
    const value = (x: number, y: number) => {
      const j = index(p, x, y)
      return d[j + 3] ? light(d, j) : l
    }
    const shine = v.lighting
      ? (v.shine / 200) *
        (dx * (value(x + 1, y) - value(x - 1, y)) + dy * (value(x, y + 1) - value(x, y - 1)))
      : 0
    for (let k = 0; k < 3; k++)
      out[i + k] = d[i + k]! + amount * ((k === 0 ? R : k === 1 ? G : B) - d[i + k]! + shine)
  }
  return out
}
export function emboss(p: Frame, v: Params<'emboss'>) {
  const d = p.data,
    out = d.slice(),
    r = Math.max(1, v.height * p.scale),
    dx = Math.round(r * Math.cos(radians(v.angle))),
    dy = Math.round(r * Math.sin(radians(v.angle)))
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    const x = (i / 4) % p.width,
      y = Math.floor(i / 4 / p.width)
    const at = (j: number) => (d[j + 3] ? light(d, j) : light(d, i))
    const diff =
      (((at(index(p, x + dx, y + dy)) - at(index(p, x - dx, y - dy))) * v.amount) / 100) *
      (v.reverse ? -1 : 1)
    for (let k = 0; k < 3; k++) out[i + k] = (v.mono ? 128 : d[i + k]!) + diff
  }
  return out
}
export function edges(p: Frame, v: Params<'glowingEdges'> | Params<'findEdges'>) {
  const glow = v.type === 'glowingEdges',
    d = glow && v.smoothness ? blur(p, v.smoothness * p.scale) : p.data,
    out = d.slice()
  const values = Float32Array.from({ length: d.length / 4 }, (_, i) =>
    d[i * 4 + 3] ? light(d, i * 4) : 0,
  )
  const lines = new Float32Array(values.length),
    tint = glow ? fromHex(v.color) : undefined
  for (let j = 0; j < values.length; j++) {
    const { x, y } = sobel(values, p.width, j)
    lines[j] = Math.max(0, Math.hypot(x, y) - (glow ? 0 : v.threshold))
  }
  const radius = Math.max(0, Math.round(v.width * p.scale) - 1)
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    let level = lines[i / 4]!
    for (let t = -radius; t <= radius; t++)
      for (let u = -radius; u <= radius; u++)
        level = Math.max(
          level,
          lines[index(p, ((i / 4) % p.width) + u, Math.floor(i / 4 / p.width) + t) / 4]!,
        )
    for (let k = 0; k < 3; k++) {
      const c = glow ? (v.preserveColor ? d[i + k]! : tint![k]!) : v.mono ? 255 : d[i + k]!
      const a = (level * (glow ? v.brightness : v.strength) * c) / 25500
      out[i + k] = !glow && v.invert ? 255 - a : a
    }
  }
  if (glow && v.intensity) {
    const halo = blur({ ...p, data: out }, v.glowRadius * p.scale)
    for (let i = 0; i < d.length; i++) if (i % 4 !== 3) out[i]! += (halo[i]! * v.intensity) / 100
  }
  return out
}
