import { type V, clamp, decode, encode, read, coords } from '../math'
import { luma } from '../transfer'
import { type Correction, type Wheel, type Secondary, basic } from './model'
import { remap, smooth, curvePlan, table } from './curves'
import { coverage } from './matte'
import { transfer } from './matching'
export const expose = (linear: number, ev: number) => linear * 2 ** ev
export const pow = (v: number, gamma: number) =>
  Math.sign(v) * Math.abs(v) ** (1 / Math.max(0.05, gamma))
export function balance(v: V) {
  const rgb = remap(v, decode),
    level = luma(...rgb)
  return remap(rgb, (n) => (n < 1e-7 ? 1 : clamp(level / n, 8, 0.125)))
}
export const settings = (s: Correction) =>
  s.primary.map((n, i) => (s.off.includes(basic[i]!) ? (i === 3 ? 0.18 : 0) : n))
export function contrast(x: number, pivot: number, k: number, s: Correction) {
  if (!k) return x
  let y = pivot + (x - pivot) * (1 + k)
  if (s.contrast === 'Log') {
    const log = (v: number) => Math.sign(v) * Math.log1p(15 * Math.abs(v)),
      p = log(pivot),
      u = p + (log(x) - p) * (1 + k)
    y = (Math.sign(u) * Math.expm1(Math.abs(u))) / 15
  } else if (s.contrast === 'S Curve') y = x + k * (x - pivot) * 4 * clamp(x) * clamp(1 - x)
  const weight =
    (s.protectWhite ? 1 - smooth((x - 0.7) / 0.3) : 1) * (s.protectBlack ? smooth(x / 0.25) : 1)
  return x + (weight * (y - x)) / (1 + s.soft * Math.abs(y - x) * 4)
}
export function wheel(w: Wheel, i: number): V {
  const neutral = i === 1 || i === 2 ? 1 : 0
  if (!w.enabled) return [neutral, neutral, neutral]
  const color = read('hsv', [w.hue, 100, 100]).v,
    y = luma(...color)
  return remap(
    w.rgb,
    (n, k) => n + w.master + (color[k]! - y) * w.strength * (i === 0 || i >= 3 ? 0.25 : 1),
  )
}
export function tonal(s: Correction, n: number) {
  const w = [4, 5, 6].map((i) => {
    const o = s.wheels[i]!
    return smooth(1 - Math.abs(n - o.range - s.mix * 0.24) / (0.5 + s.blending) / o.falloff)
  })
  const sum = Math.max(1, w[0]! + w[1]! + w[2]!)
  return w.map((n) => (s.toneStrength * n) / sum)
}
function colorize(v: V, h: number, s: number, vibrance = 0, neutral = true) {
  if (!h && !s && !vibrance) return v
  const c = coords({ v, a: 1 }, 'oklch')
  if (c[1] < 0.00001) return v
  const protect = neutral ? clamp(c[1] / 0.025) : 1
  c[2] += h * protect
  c[1] *= Math.max(0, 1 + protect * (s + vibrance * (1 - clamp(c[1] / 0.32))))
  return read('oklch', c).v
}
export function primary(s: Correction) {
  const p = settings(s),
    w = s.wheels.map(wheel),
    amount = 2 ** p[0]!,
    temp = p[8]!,
    tint = p[9]!
  const wb: V = [
    amount * (1 + temp * 0.32 + tint * 0.1) * s.balance[0],
    amount * (1 - tint * 0.2) * s.balance[1],
    amount * (1 - temp * 0.32 + tint * 0.1) * s.balance[2],
  ]
  const zones = p.slice(4, 8).some(Boolean),
    tones = s.wheels.slice(4).some((o, i) => o.enabled && (o.sat || w[i + 4]!.some(Boolean)))
  const curves = curvePlan(s)
  const identityGamma = w[1]!.every((x) => x === 1)
  return (input: V): V => {
    let v: V = [decode(input[0]) * wb[0], decode(input[1]) * wb[1], decode(input[2]) * wb[2]]
    let bias = p[1]! * 0.23
    if (zones) {
      const y = encode(luma(...v))
      for (let i = 0; i < 4; i++) {
        const z = s.zones[i]!,
          d = Math.abs(y - z.center) / z.range
        bias += 0.3 * p[4 + i]! * smooth((1 - d) / Math.max(0.001, z.softness)) ** z.falloff
      }
    }
    for (let i = 0; i < 3; i++) {
      const x = v[i]! + bias,
        lifted = x + w[0]![i]! * (1 - clamp(x))
      v[i] = (identityGamma ? lifted : pow(lifted, w[1]![i]!)) * w[2]![i]! + w[3]![i]!
    }
    if (tones) {
      const y = luma(...v),
        a = tonal(s, encode(y))
      for (let i = 0; i < 4; i++) {
        const j = i + 4,
          o = s.wheels[j]!
        if (!o.enabled) continue
        for (let k = 0; k < 3; k++)
          v[k]! += (a[i] ?? s.toneStrength) * (w[j]![k]! + (v[k]! - y) * o.sat)
      }
      if (s.preserve) {
        const delta = y - luma(...v)
        v = remap(v, (n) => n + delta)
      }
    }
    if (p[2]) v = remap(v, (n) => contrast(n, p[3]!, p[2]!, s))
    if (p[15]) {
      const dark = Math.min(...v),
        haze = p[15]! * clamp(dark) * 0.5
      v = remap(v, (n) => (n - haze) / (1 - haze))
    }
    v = remap(v, (n) => encode(clamp(n, 128, -128)))
    return curves(colorize(v, p[12]!, p[10]!, p[11]!, s.neutral))
  }
}
export function secondary(o: Secondary) {
  const curve = table(o.curve),
    ev = 2 ** o.exposure
  return (input: V) => {
    const v = remap(input, (n, i) => {
      const x =
        decode(n) *
        ev *
        (1 + o.temperature * (i === 0 ? 0.3 : i === 2 ? -0.3 : 0) + o.tint * (i === 1 ? -0.2 : 0.1))
      const y = pow(x + o.lift * (1 - clamp(x)), o.gamma) * o.gain
      const e = encode(clamp((y - 0.18) * (1 + o.contrast) + 0.18, 128, -128))
      return curve ? curve(e) : e
    })
    return colorize(v, o.hue, o.sat)
  }
}
export function finish(s: Correction) {
  const match = s.match && transfer(s.match),
    f = s.film.amount
  const film = f.slice(0, 7).some(Boolean)
  return (original: V, input: V) => {
    let v = match ? match(input) : input
    if (film) {
      const y = luma(...v)
      v = remap(v, (n, i) => {
        const t = n + f[3]! * (v[(i + 1) % 3]! - n) * 0.18
        const density = t + f[4]! * (t - y) * 0.6 + f[5]! * (t - y) * (1 - clamp(y)) * 0.55
        const x =
          density + f[0]! * clamp(1 - density) ** 3 * 0.15 - f[1]! * clamp(density) ** 3 * 0.16
        return (
          x -
          (f[2]! * Math.max(0, x - 0.58) ** 2) / (0.2 + Math.abs(x - 0.58)) +
          f[6]! * clamp(1 - x) * 0.2
        )
      })
    }
    const skin = s.skin
    if (skin.amount) {
      const u = skin.amount * coverage(original, skin.q)
      if (u) {
        const before = coords({ v: original, a: 1 }, 'oklch'),
          after = coords({ v, a: 1 }, 'oklch')
        after[0] += u * skin.light * (before[0] - after[0])
        after[1] += u * skin.sat * (before[1] - after[1])
        after[2] += u * skin.hue * (((before[2] - after[2] + 540) % 360) - 180)
        v = read('oklch', after).v
      }
    }
    return v
  }
}
