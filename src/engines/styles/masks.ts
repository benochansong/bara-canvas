import { unit } from '../blend/math'
export type Mask = Float32Array
export function alpha(data: Uint8ClampedArray) {
  const a = new Float32Array(data.length / 4)
  for (let j = 0; j < a.length; j++) a[j] = data[j * 4 + 3]! / 255
  return a
}
export const invert = (a: Mask) => a.map((v) => 1 - v)
export function combine(a: Mask, b: Mask, mode: 'intersection' | 'subtract' | 'union') {
  return a.map((v, i) =>
    mode === 'intersection'
      ? v * b[i]!
      : mode === 'subtract'
        ? v * (1 - b[i]!)
        : v + (1 - v) * b[i]!,
  )
}
// Squared Euclidean transform via the lower envelope of parabolas on each axis.
export function envelope(n: number) {
  const v = new Int32Array(n),
    z = new Float64Array(n + 1),
    scan = new Float64Array(n)
  function evaluate(length: number, emit: (q: number, p: number, cost: number) => void) {
    let k = 0
    v[0] = 0
    z[0] = -Infinity
    z[1] = Infinity
    for (let q = 1; q < length; q++) {
      let t: number
      while (true) {
        const p = v[k]!
        t = (scan[q]! - scan[p]! + q * q - p * p) / (2 * (q - p))
        if (t > z[k]!) break
        k--
      }
      k++
      v[k] = q
      z[k] = t
      z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < length; q++) {
      while (z[k + 1]! < q) k++
      const p = v[k]!
      emit(q, p, scan[p]! + (q - p) ** 2)
    }
  }
  return { scan, evaluate }
}
function transform(f: Mask, w: number) {
  const h = f.length / w,
    { scan, evaluate } = envelope(Math.max(w, h))
  function line(offset: number, stride: number, length: number) {
    for (let q = 0; q < length; q++) scan[q] = f[offset + q * stride]!
    evaluate(length, (q, _p, d) => {
      f[offset + q * stride] = d
    })
  }
  for (let y = 0; y < h; y++) line(y * w, 1, w)
  for (let x = 0; x < w; x++) line(x, w, h)
  return f
}
export function signed(a: Mask, w: number, radius = 100000) {
  const outside = transform(
    a.map((v) => (v === 0 ? 1e12 : (1 - v) ** 2)),
    w,
  )
  const inside = transform(
    a.map((v) => (v === 1 ? 1e12 : v * v)),
    w,
  )
  for (let i = 0; i < a.length; i++) {
    const u = a[i]!,
      d = u === 0 ? Math.sqrt(outside[i]!) - 0.5 : u === 1 ? 0.5 - Math.sqrt(inside[i]!) : 0.5 - u
    outside[i] = Math.min(radius, Math.max(-radius, d))
  }
  return outside
}
export const threshold = (d: number, aa = true) => (aa ? unit(0.5 - d) : Number(d <= 0))
export function morph(a: Mask, d: Mask, pixels: number) {
  if (!pixels) return a
  return d.map((v, i) =>
    pixels > 0 ? Math.max(a[i]!, threshold(v - pixels)) : Math.min(a[i]!, threshold(v - pixels)),
  )
}
export function blur(a: Mask, w: number, r: number) {
  if (r <= 0) return a
  const h = a.length / w,
    side = Math.ceil(r),
    tmp = new Float32Array(a.length),
    out = new Float32Array(a.length)
  // Small kernels use sigma = radius / 3. Three box passes bound large-radius work.
  if (side <= 12) {
    const kernel = Array.from({ length: side * 2 + 1 }, (_, j) =>
        Math.exp(-0.5 * ((j - side) / (r / 3)) ** 2),
      ),
      sum = kernel.reduce((total, v) => total + v, 0)
    for (let i = 0; i < a.length; i++) {
      const x = i % w
      let v = 0
      for (let j = -side; j <= side; j++)
        v += kernel[j + side]! * a[i + Math.max(-x, Math.min(w - 1 - x, j))]!
      tmp[i] = v / sum
    }
    for (let i = 0; i < a.length; i++) {
      const y = Math.floor(i / w)
      let v = 0
      for (let j = -side; j <= side; j++)
        v += kernel[j + side]! * tmp[i + w * Math.max(-y, Math.min(h - 1 - y, j))]!
      out[i] = v / sum
    }
  } else {
    const k = Math.max(1, Math.round(r / 3 - 0.5))
    function pass(
      input: Mask,
      dest: Mask,
      len: number,
      lines: number,
      stride: number,
      pitch: number,
    ) {
      for (let line = 0; line < lines; line++) {
        const base = line * pitch
        let sum = (k + 1) * input[base]!
        for (let j = 1; j <= k; j++) sum += input[base + Math.min(j, len - 1) * stride]!
        for (let j = 0; j < len; j++) {
          dest[base + j * stride] = sum / (2 * k + 1)
          sum +=
            input[base + Math.min(len - 1, j + k + 1) * stride]! -
            input[base + Math.max(0, j - k) * stride]!
        }
      }
    }
    for (let i = 0; i < 3; i++) {
      pass(i ? out : a, tmp, w, h, 1, w)
      pass(tmp, out, h, w, w, 1)
    }
  }
  return out
}
export function sample(a: Mask, w: number, x: number, y: number) {
  x = Math.min(w - 1, Math.max(0, x))
  y = Math.min(a.length / w - 1, Math.max(0, y))
  const i = Math.floor(x),
    j = Math.floor(y),
    p = i + j * w,
    q = Math.min(a.length - w, j * w + w) + i
  const e = i < w - 1 ? 1 : 0,
    u = x - i,
    v = y - j
  return (a[p]! * (1 - u) + a[p + e]! * u) * (1 - v) + (a[q]! * (1 - u) + a[q + e]! * u) * v
}
export type Point = { x: number; y: number; smooth?: boolean }
export const curves = {
  Linear: [0, 1],
  Cone: [0, 1, 0],
  'Cone Inverted': [1, 0, 1],
  Gaussian: [0, 0.16, 0.67, 1, 0.67, 0.16, 0],
  'Half Round': [0, 0.66, 0.87, 0.97, 1],
  Ring: [0, 0, 0.12, 1, 0.08, 0],
  'Double Ring': [0, 1, 0.1, 0.05, 1, 0.1, 0],
  'Rolling Slope': [0, 0.35, 0.3, 0.8, 0.76, 1],
  'Steep Slope': [0, 0.04, 0.92, 1],
  Valley: [1, 0.14, 0.02, 0.14, 1],
  'Rounded Steps': [0, 0.27, 0.3, 0.75, 0.78, 1],
  'Metallic Reflection': [0, 0.55, 0.12, 0.9, 0.25, 0.45, 1],
}
export function points(name: keyof typeof curves): Point[] {
  const v = curves[name]
  return v.map((y, i) => ({ x: (100 * i) / (v.length - 1), y: y * 100, smooth: name !== 'Linear' }))
}
export function lut(points: Point[]) {
  let j = 0
  const table = Float32Array.from({ length: 1025 }, (_, i) => {
    const x = (100 * i) / 1024
    while (j < points.length - 2 && points[j + 1]!.x < x) j++
    const a = points[j]!,
      b = points[j + 1]!,
      u = unit((x - a.x) / (b.x - a.x)),
      t = a.smooth ? u * u * (3 - 2 * u) : u
    return unit((a.y + (b.y - a.y) * t) / 100)
  })
  return (n: number) => table[Math.round(unit(n) * 1024)]!
}
