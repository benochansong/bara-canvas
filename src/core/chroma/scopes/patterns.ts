import { encode, read, type V } from '../math'
export const patterns = [
  'Black',
  'White',
  'Gray',
  '18%',
  'Ramp',
  'Steps',
  'Red',
  'Green',
  'Blue',
  'RGB',
  '75%',
  '100%',
  'Saturation',
  'Hue',
  'Clip',
  'Shadow',
  'Highlight',
  'Boundary',
  'Alpha',
] as const
export type Pattern = (typeof patterns)[number]
export const colors: V[] = [
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 1],
  [0, 1, 0],
  [1, 1, 0],
]
export function pattern(p: Pattern, w = 768, h = 432) {
  const data = new Uint8ClampedArray(w * h * 4)
  for (let i = 0; i < w; i++) {
    const x = i / Math.max(1, w - 1),
      grey = (k: number): V => [k, k, k]
    function v(): V {
      switch (p) {
        case 'Black':
          return grey(0)
        case 'White':
        case 'Alpha':
          return grey(1)
        case 'Gray':
          return grey(0.5)
        case '18%':
          return grey(encode(0.18))
        case 'Ramp':
          return grey(x)
        case 'Steps':
          return grey(Math.min(10, Math.floor(x * 11)) / 10)
        case 'Red':
          return [x, 0, 0]
        case 'Green':
          return [0, x, 0]
        case 'Blue':
          return [0, 0, x]
        case 'RGB':
          return colors[[0, 4, 2][Math.min(2, Math.floor(3 * x))]!]!
        case '75%':
        case '100%': {
          const i = Math.min(7, Math.floor(x * 8)),
            k = p === '75%' ? 0.75 : 1
          return [i & 4 ? 0 : k, i & 2 ? 0 : k, i & 1 ? 0 : k].reverse() as V
        }
        case 'Hue':
          return read('hsv', [360 * x, 1, 1]).v
        case 'Saturation':
          return read('hsv', [0, x, 1]).v
        case 'Clip':
          return grey(x < 0.25 ? 0 : x < 0.75 ? 0.5 : 1)
        case 'Shadow':
          return grey(0.1 * x)
        case 'Highlight':
          return grey(0.9 + 0.1 * x)
        case 'Boundary':
          return colors[Math.min(5, Math.floor(x * 6))]!
      }
    }
    data.set(
      [...v(), p === 'Alpha' ? x : 1].map((z) => 255 * z),
      4 * i,
    )
  }
  for (let y = 1; y < h; y++) data.copyWithin(4 * y * w, 0, 4 * w)
  return { data, width: w, height: h }
}
