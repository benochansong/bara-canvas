import { bound } from '../brush/pressure'
import { random } from '../brush/dynamics'
import type { Pixels, Material } from './definition'
import { empty } from './extract'
const cache = new Map<string, Pixels>()
const { cos, sin, atan2, hypot, abs, pow, PI } = Math
export function shape(name: Material['shape'], x: number, y: number, n: number) {
  const r = hypot(x, y),
    t = atan2(y, x)
  const leaf = (a: number, b: number) =>
    abs(b) < 1 && abs(a) < 0.52 * (1 - b * b) ? (abs(a + 0.05 * b) < 0.025 ? 0.45 : 1) : 0
  const blade = (a: number, b: number, w: number) =>
    abs(b) < 1 && abs(a - 0.33 * b * b + 0.16) < (w * (b + 1)) / 2 ? 1 : 0
  switch (name) {
    case 'blade':
      return blade(x, y, 0.22)
    case 'thin':
      return Math.max(
        blade(x, y, 0.085),
        blade(x + 0.24, y * 1.25, 0.06),
        blade(x - 0.32, y * 1.3, 0.05),
      )
    case 'leaf':
      return leaf(x, y)
    case 'petal':
      return r < 0.95 && abs(x) < 0.62 * (1 - y) * (0.72 + 0.28 * cos(4 * t)) ? 1 - 0.33 * r : 0
    case 'foliage': {
      let a = 0
      for (let i = 0; i < 11; i++) {
        const u = i * 2.4,
          v = x - 0.57 * sin(u),
          w = y - 0.57 * cos(u)
        a = Math.max(
          a,
          leaf(3 * (cos(u) * v - sin(u) * w), 2.55 * (sin(u) * v + cos(u) * w)) *
            (0.65 + i * 0.035),
        )
      }
      return a
    }
    case 'star':
      return r *
        (cos(((t + PI * 2.5) % (PI * 0.4)) - PI * 0.2) +
          1.62 * abs(sin(((t + PI * 2.5) % (PI * 0.4)) - PI * 0.2))) <
        0.83
        ? 1
        : 0
    case 'spark':
      return bound((1 - abs(x) - abs(y) * 7) * 3)
    case 'snow':
      return r < 0.15 ||
        (r < 0.9 &&
          (abs(sin(3 * t)) * r < 0.09 ||
            (r > 0.42 && r < 0.72 && abs(abs(sin(t * 3)) - 0.54) < 0.14)))
        ? bound((1 - r) * 4)
        : 0
    case 'light':
      return pow(bound(1 - r), 2.4) * 0.85 + bound(1 - r * 4)
    case 'dust':
      return r < 1 && n > 0.87 ? bound(1 - r * r) : 0
    case 'cloud':
      return (
        bound(
          1.05 -
            1.3 *
              Math.min(
                hypot(x * 1.2, y * 1.5 + 0.3),
                hypot(x + 0.53, y - 0.14) * 1.9,
                hypot(x - 0.48, y - 0.1) * 1.85,
              ) +
            0.09 * sin(13 * x) * cos(11 * y) +
            0.045 * n,
        ) * bound((1 - r) * 5)
      )
    case 'smoke':
      return (
        bound(1 - r) *
        bound(0.55 + 0.26 * sin(11 * x + 5 * sin(4 * y)) + 0.14 * cos(23 * y - x) + n * 0.24)
      )
    case 'dry':
      return r < 0.98 && sin(y * 114 + sin(x * 3)) + 0.5 * sin(32 * y) > -0.38 && n > 0.12
        ? 0.2 + 0.8 * n
        : 0
    case 'strands':
      return r < 1 && abs(sin(y * 25 + x * x * 2)) < 0.34 ? 1 - r * 0.4 : 0
    default:
      return bound((1 - r) * 35)
  }
}
export function procedural(kind: 'tip' | 'texture' | 'pattern', name: string) {
  const key = kind + name,
    old = cache.get(key)
  if (old) return old
  const size = kind === 'pattern' ? 32 : 128,
    p = empty(size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x,
        n = random(34, i, 0),
        u = x / size,
        v = y / size,
        a = u * PI * 2,
        b = v * PI * 2
      let c = 1,
        alpha = 1
      if (kind === 'tip') alpha = shape(name as Material['shape'], 2 * u - 1, 2 * v - 1, n)
      else if (kind === 'texture') {
        const coarse = random(41, Math.floor(x / 4) + 32 * Math.floor(y / 4), 1)
        switch (name) {
          case 'finePaper':
            c = 0.56 + 0.44 * n
            break
          case 'roughPaper':
            c = 0.12 + 0.55 * coarse + 0.4 * n
            break
          case 'canvasFabric':
            c = 0.55 + 0.22 * cos(a * 24) + 0.17 * sin(b * 32) + 0.14 * n
            break
          case 'charcoal':
            c = n > 0.4 ? 0.21 + 0.75 * coarse : 0
            break
          case 'pencilGrain':
            c = 0.27 + 0.49 * n + 0.23 * sin(a * 3 + b * 57)
            break
          case 'watercolor':
            c = 0.59 + 0.23 * n + 0.09 * sin(a * 5 + cos(b * 6)) + 0.16 * coarse
            break
          case 'sand':
            c = n > 0.25 ? 0.4 + 0.6 * n : 0.08
            break
          case 'crosshatch':
            c = (x + y) % 10 < 2 || abs(x - y) % 10 < 2 ? 0.18 : 0.92
            break
          case 'wood':
            c = 0.5 + 0.33 * sin(a * 15 + sin(3 * b) + 2 * cos(a * 4 + b)) + 0.15 * n
            break
          default:
            c = n
        }
      } else {
        switch (name) {
          case 'dots':
            alpha = +(hypot((x % 16) - 8, (y % 16) - 8) < 4)
            break
          case 'lines':
            alpha = +(y % 8 < 3)
            break
          case 'diagonal':
            alpha = +((x + y) % 16 < 5)
            break
          case 'crosshatch':
            alpha = +((x + y) % 16 < 3 || (x - y + 32) % 16 < 3)
            break
          case 'checker':
            alpha = +(((x >> 4) + (y >> 4)) % 2 === 0)
            break
          case 'brick':
            alpha = +(y % 16 > 1 && (x + (y >> 4) * 16) % 32 > 1)
            break
          case 'tile':
            alpha = +(x % 16 > 1 && y % 16 > 1)
            break
          case 'fabric':
            alpha = 0.32 + 0.31 * (x % 4 < 2 ? 1 : 0) + 0.37 * (y % 4 < 2 ? 1 : 0)
            break
          case 'geometric':
            alpha = +(abs(abs(x - 16) + abs(y - 16) - 12) < 3)
            break
        }
      }
      const j = i * 4
      p.data[j] = p.data[j + 1] = p.data[j + 2] = bound(c) * 255
      p.data[j + 3] = bound(alpha) * 255
    }
  if (cache.size >= 48) cache.delete(cache.keys().next().value!)
  cache.set(key, p)
  return p
}
