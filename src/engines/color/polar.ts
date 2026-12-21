import { linear, type RGBA } from './space'
export const wrap = (h: number) => ((h % 360) + 360) % 360
export const arc = (a: number, b: number) => Math.abs(wrap(a - b + 180) - 180)
export type Polar = { h: number | null; s: number; v: number; l: number; sl: number }
export function polar(r: number, g: number, b: number): Polar {
  const high = Math.max(r, g, b),
    low = Math.min(r, g, b),
    d = high - low
  const v = (100 * high) / 255,
    l = (50 * (high + low)) / 255
  if (!d) return { h: null, s: 0, sl: 0, l, v }
  const h = wrap(60 * (high === r ? (g - b) / d : high === g ? (b - r) / d + 2 : (r - g) / d + 4))
  return { h, s: (100 * d) / high, sl: (100 * d) / (255 - Math.abs(high + low - 255)), l, v }
}
export function rgb(h: number | null, s: number, value: number, hsl = false): RGBA {
  const v = value / 100,
    c = ((hsl ? 1 - Math.abs(2 * v - 1) : v) * s) / 100
  const a = wrap(h ?? 0) / 60,
    x = c * (1 - Math.abs((a % 2) - 1)),
    m = v - c * (hsl ? 0.5 : 1)
  const [r, g, b] =
    a < 1
      ? [c, x, 0]
      : a < 2
        ? [x, c, 0]
        : a < 3
          ? [0, c, x]
          : a < 4
            ? [0, x, c]
            : a < 5
              ? [x, 0, c]
              : [c, 0, x]
  return [Math.round((r! + m) * 255), Math.round((g! + m) * 255), Math.round((b! + m) * 255), 255]
}
const table = Float64Array.from({ length: 256 }, (_, i) => linear(i))
export const relative = (r: number, g: number, b: number) =>
  0.2126 * table[r]! + 0.7152 * table[g]! + 0.0722 * table[b]!
