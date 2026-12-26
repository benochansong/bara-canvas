import { noise } from '../../../engines/blend/math'
import { clamp, type Color } from '../math'
import { local, parameter } from './geometry'
import { lookup, spread } from './curve'
import { meshSampler } from './mesh'
import { noiseField, freeform } from './field'
import type { Size } from '../../types/geometry'
import type { Definition } from './model'
const clear: Color = { v: [0, 0, 0], a: 0 }
export function shader(g: Definition, s: Size) {
  const inverse = local(g, s),
    t = parameter(g, s),
    get = g.type === 'Freeform' || g.type === 'Mesh' ? () => clear : lookup(g)
  const sample = (n: number) => {
    const k = spread(n, g)
    return k === null ? clear : get(k)
  }
  const field =
    g.type === 'Freeform'
      ? freeform(g)
      : g.type === 'Mesh'
        ? meshSampler(g.mesh, s)
        : g.type === 'Noise'
          ? noiseField(g, sample)
          : null
  return (x: number, y: number) => {
    const p = inverse(x, y)
    if (!field) return sample(t(p))
    const c = field({ x: p.x / s.width, y: p.y / s.height })
    return g.transparency ? c : { ...c, a: 1 }
  }
}
const four = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export function jitter(g: Definition, x: number, y: number, k: number) {
  const o = g.dither,
    s = o.seed + (o.color ? 7919 * k : 0)
  x = Math.floor(x / o.size)
  y = Math.floor(y / o.size)
  if (o.method === 'None' || o.method === 'Error Diffusion') return 0
  const tx = x + (o.color ? k : 0)
  const n =
    o.method === 'Ordered'
      ? (tx + y) & 1
        ? 0.25
        : 0.75
      : o.method === 'Bayer'
        ? (four[(y & 3) * 4 + (tx & 3)]! + 0.5) / 16
        : noise(x, y, s)
  const z =
    o.method === 'Blue Noise'
      ? n -
        (noise(x - 1, y, s) + noise(x + 1, y, s) + noise(x, y - 1, s) + noise(x, y + 1, s)) * 0.25
      : n - 0.5
  return z * o.strength
}
export function renderer(g: Definition, s: Size, aa = true) {
  if (
    ![s.width, s.height].every((n) => Number.isInteger(n) && n > 0 && n <= 16384) ||
    s.width * s.height > 100000000
  )
    throw Error('size')
  const get = shader(g, s),
    w = s.width,
    diffuse = g.dither.method === 'Error Diffusion'
  let top = new Float32Array((w + 2) * 3),
    bottom = new Float32Array(top.length),
    row = 0
  const mesh = aa && g.type === 'Mesh'
  function render(start: number, height: number, buffer?: ArrayBuffer) {
    if (start < 0 || height <= 0 || start + height > s.height || (diffuse && row !== start))
      throw Error('stripe')
    const data =
      buffer && buffer.byteLength === w * height * 4
        ? new Uint8ClampedArray(buffer)
        : new Uint8ClampedArray(w * height * 4)
    let i = 0
    for (let y = start; y < start + height; y++) {
      for (let x = 0; x < w; x++) {
        let c = get(x + 0.5, y + 0.5)
        if (mesh) {
          const q = [
            get(x + 0.25, y + 0.25),
            get(x + 0.75, y + 0.25),
            get(x + 0.25, y + 0.75),
            get(x + 0.75, y + 0.75),
          ]
          const sum = q[0]!.a + q[1]!.a + q[2]!.a + q[3]!.a
          const f = (k: 0 | 1 | 2) => (sum ? q.reduce((v, p) => v + p.v[k] * p.a, 0) / sum : 0)
          c = { v: [f(0), f(1), f(2)], a: sum / 4 }
        }
        for (let k = 0; k < 3; k++) {
          const j = (x + 1) * 3 + k
          const v = clamp(c.v[k]!) * 255 + (diffuse ? top[j]! : jitter(g, x, y, k))
          const n = Math.round(clamp(v, 255))
          data[i++] = n
          if (diffuse) {
            const e = ((v - n) * Math.min(1, g.dither.strength)) / 16
            top[j + 3] = top[j + 3]! + 7 * e
            bottom[j - 3] = bottom[j - 3]! + 3 * e
            bottom[j] = bottom[j]! + 5 * e
            bottom[j + 3] = bottom[j + 3]! + e
          }
        }
        data[i++] = Math.round(c.a * 255)
      }
      if (diffuse) {
        const temp = top
        top = bottom
        bottom = temp
        bottom.fill(0)
        row++
      }
    }
    return data
  }
  return render
}
