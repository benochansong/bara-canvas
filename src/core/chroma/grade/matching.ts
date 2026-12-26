import { clamp, read, coords, type V } from '../math'
import { luma } from '../transfer'
import { blend, remap } from './curves'
import type { Stats, Match } from './model'
const zero = (): V => [0, 0, 0]
const accumulate = (sum: V, v: V, a: number) => {
  for (let k = 0; k < 3; k++) sum[k] = sum[k]! + v[k]! * a
}
export function analyze(data: Uint8ClampedArray): Stats {
  const step = Math.max(1, Math.ceil(data.length / 4 / 65536))
  const mean = zero(),
    squares = zero(),
    lab = zero(),
    labSquares = zero(),
    hist = new Array<number>(256).fill(0),
    tones = [zero(), zero(), zero()],
    mass = zero(),
    bins = new Map<number, { count: number; v: V }>()
  let count = 0,
    chroma = 0
  for (let i = 0; i < data.length; i += 4 * step) {
    const w = data[i + 3]! / 255
    if (!w) continue
    const v: V = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255],
      p = coords({ v, a: 1 }, 'lab'),
      l = luma(...v),
      k = Math.min(2, Math.floor(l * 3))
    count += w
    accumulate(mean, v, w)
    accumulate(lab, p, w)
    accumulate(
      squares,
      remap(v, (n) => n * n),
      w,
    )
    accumulate(
      labSquares,
      remap(p, (n) => n * n),
      w,
    )
    accumulate(tones[k]!, v, w)
    mass[k] = mass[k]! + w
    hist[Math.round(l * 255)]! += w
    chroma += Math.hypot(p[1], p[2]) * w
    const key = (data[i]! >> 5) * 64 + (data[i + 1]! >> 5) * 8 + (data[i + 2]! >> 5)
    const bin = bins.get(key) ?? { count: 0, v: zero() }
    accumulate(bin.v, v, w)
    bin.count += w
    bins.set(key, bin)
  }
  if (!count) count = 1
  const avg = remap(mean, (n) => n / count),
    labMean = remap(lab, (n) => n / count)
  const dev = (v: V, m: V) => remap(v, (n, i) => Math.sqrt(Math.max(0, n / count - m[i]! ** 2)))
  const palette = [...bins.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((b) => remap(b.v, (n) => n / b.count))
  return {
    mean: avg,
    dev: dev(squares, avg),
    lab: labMean,
    labDev: dev(labSquares, labMean),
    luma: luma(...avg),
    chroma: chroma / count,
    hist: hist.map((n) => clamp(n / count)),
    tones: tones.map((v, i) => (mass[i] ? remap(v, (n) => n / mass[i]!) : avg)),
    palette: palette.length ? palette : [avg],
  }
}
export const settings = (from: Stats, to: Stats): Match => ({
  from,
  to,
  method: 'Lab',
  amount: 1,
  light: 1,
  color: 1,
  contrast: 1,
  protectDark: false,
  protectLight: false,
  neutral: false,
})
export function transfer(o: Match) {
  const { from: a, to: b } = o
  if (JSON.stringify(a) === JSON.stringify(b)) return (v: V) => v
  let x = 0,
    y = b.hist[0]!,
    j = 0
  const hist = a.hist.map((n) => {
    x += n
    while (j < 255 && y < x - 1e-8) y += b.hist[++j]!
    return j / 255
  })
  const fit = (v: V, m: V, d: V, p: V, s: V) =>
    remap(
      v,
      (n, i) =>
        p[i]! +
        (n - m[i]!) * (d[i]! < 1e-6 ? 1 : 1 + o.contrast * (Math.min(8, s[i]! / d[i]!) - 1)),
    )
  return (v: V) => {
    const l = luma(...v)
    let t: V
    switch (o.method) {
      case 'Lab':
        t = read('lab', fit(coords({ v, a: 1 }, 'lab'), a.lab, a.labDev, b.lab, b.labDev)).v
        break
      case 'Histogram':
      case 'Luminance': {
        const diff =
          o.method === 'Histogram' ? hist[Math.round(clamp(l) * 255)]! - l : b.luma - a.luma
        t = remap(v, (n) => n + diff)
        break
      }
      case 'Tonal': {
        const f = clamp(l * 3 - 0.5, 2),
          i = Math.min(1, Math.floor(f))
        const delta = (j: number) => remap(b.tones[j]!, (n, k) => n - a.tones[j]![k]!)
        const d = blend(delta(i), delta(i + 1), f - i)
        t = remap(v, (n, k) => n + d[k]!)
        break
      }
      case 'Palette': {
        let k = 0,
          dist = Infinity
        for (const [i, p] of a.palette.entries()) {
          const d = Math.hypot(p[0] - v[0], p[1] - v[1], p[2] - v[2])
          if (d < dist) {
            k = i
            dist = d
          }
        }
        t = remap(v, (n, i) => n + b.palette[k % b.palette.length]![i]! - a.palette[k]![i]!)
        break
      }
      default:
        t = fit(v, a.mean, a.dev, b.mean, b.dev)
    }
    const dl = luma(...t) - l,
      strength =
        o.amount * (o.protectDark ? clamp(l * 4) : 1) * (o.protectLight ? clamp((1 - l) * 4) : 1)
    const color = o.color * (o.neutral ? clamp(10 * (Math.max(...v) - Math.min(...v))) : 1)
    return remap(v, (n, i) => n + strength * (dl * o.light + (t[i]! - n - dl) * color))
  }
}
