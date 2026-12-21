import type { Dab } from '../brush/path'
import { rgb, type Ink } from '../brush/settings'
import type { RGB } from '../blend/math'
import type { Snapshot } from '../clone/sampler'
import { at, type Mask } from '../selection/mask'
import { linear, clamp } from '../healing/model'
import { FilterField, mix, offset } from './filter'
import { finger, type Settings } from './model'
import type { Effect } from './stroke'

// The read plane is immutable until all destination tiles of a dab have finished.
function frame(d: Dab, n: number) {
  const a = ((d.angle ?? 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  const u = d.size / n,
    v = (u * (d.roundness ?? 100)) / 100
  return { x: d.x, y: d.y, c, s, u, v }
}
function exchange(out: Float32Array, i: number, src: Float32Array, j: number, k: number) {
  const w = src[j + 3]! * k,
    a = out[i + 3]! * (1 - k) + w
  const r = a > 1e-8 ? w / a : 0
  for (let c = 0; c < 3; c++) out[i + c]! += (src[j + c]! - out[i + c]!) * r
  out[i + 3] = a
}
export class Smudge implements Effect {
  readonly serial = true
  private read = new Float32Array(0)
  private write = new Float32Array(0)
  private err = new Float32Array(0)
  private picked = new Float32Array(4)
  private color = new Float32Array(4)
  private ink: Float32Array
  private alpha: number
  private sample
  private rgb: RGB = [0, 0, 0]
  private n = 0
  private last?: ReturnType<typeof frame>
  private current!: ReturnType<typeof frame>
  private dx = 0
  private dy = 0
  private travel = 0
  private rate = 0
  private pickup = 0
  private load = 0
  private low?: FilterField
  get bytes() {
    return this.read.byteLength * 2 + this.err.byteLength + (this.low?.bytes ?? 0)
  }
  constructor(
    private source: Snapshot,
    private s: Settings,
    ink: Ink,
    private opacity = 1,
    private mask = false,
    private selection?: Mask,
  ) {
    this.sample = source.sample(s.outside ? 'clLinear' : 'clNearest')
    const [r, g, b] = rgb(ink.hex)
    const v = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    this.ink = Float32Array.of(
      mask ? v : linear[r]!,
      mask ? v : linear[g]!,
      mask ? v : linear[b]!,
      1,
    )
    if (!this.ink.every(Number.isFinite) || !Number.isFinite(ink.alpha)) throw Error('fbInvalid')
    this.alpha = clamp(ink.alpha / 100)
    if (s.texture)
      this.low = new FilterField(
        source,
        { ...s, tool: 'fbBlur', blur: 'fbGaussian', radius: s.detailRadius, texture: false },
        mask,
        24,
      )
  }
  private readSource(x: number, y: number, d: Float32Array, i: number) {
    const a = this.sample(x, y, this.rgb)
    if (
      !a ||
      (!this.s.outside && this.selection && !at(this.selection, Math.floor(x), Math.floor(y)))
    ) {
      d.fill(0, i, i + 4)
      return
    }
    for (let c = 0; c < 3; c++)
      d[i + c] = this.mask ? this.rgb[c]! : linear[Math.round(this.rgb[c]! * 255)]!
    d[i + 3] = a
  }
  start(d: Dab) {
    const s = this.s
    if (!s.strength) return false
    if (!this.last) {
      this.n = Math.min(512, Math.max(1, Math.ceil(d.size)))
      this.read = new Float32Array(this.n * this.n * 4)
      this.write = new Float32Array(this.read.length)
      this.err = new Float32Array(this.n * this.n)
      const f = frame(d, this.n)
      for (let y = 0, i = 0; y < this.n; y++)
        for (let x = 0; x < this.n; x++, i += 4) {
          const u = (x + 0.5 - this.n / 2) * f.u,
            v = (y + 0.5 - this.n / 2) * f.v
          this.readSource(d.x + u * f.c - v * f.s, d.y + u * f.s + v * f.c, this.read, i)
        }
      this.last = f
      if (!finger(s)) return false
    } else if (d.x === this.last.x && d.y === this.last.y) return false
    this.current = frame(d, this.n)
    this.dx = d.x - this.last.x
    this.dy = d.y - this.last.y
    const dist = Math.hypot(this.dx, this.dy)
    this.travel += dist
    this.rate = dist ? Math.max(0.025, dist / Math.max(0.25, d.size * 0.1)) : 1
    this.load = finger(s)
      ? ((this.alpha * s.load) / 100) *
        Math.exp(-this.travel / (s.fade * (0.5 + s.persistence * 0.01)))
      : 0
    this.pickup =
      1 -
      (1 - s.pickup / 100) **
        (this.rate *
          (0.25 + s.wetness * 0.015) *
          (1.5 - 0.01 * s.persistence) *
          (s.smudge === 'fbDrag' ? 0.25 : s.smudge === 'fbMix' ? 1.5 : 1))
    this.write.set(this.read)
    this.err.fill(Infinity)
    return true
  }
  apply(
    out: Uint8ClampedArray,
    _src: Uint8ClampedArray,
    i: number,
    value: number,
    selection: number,
    x: number,
    y: number,
  ) {
    const s = this.s,
      f = this.current,
      n = this.n
    const u = x - f.x,
      v = y - f.y
    const a = (u * f.c + v * f.s) / f.u + n / 2,
      b = (v * f.c - u * f.s) / f.v + n / 2
    const drag = (s.drag / 100) * (s.smudge === 'fbDrag' ? 1.35 : s.smudge === 'fbBlend' ? 0.65 : 1)
    const prev = this.last!
    const px = Math.floor(a + ((1 - drag) * (this.dx * prev.c + this.dy * prev.s)) / prev.u)
    const py = Math.floor(b + ((1 - drag) * (this.dy * prev.c - this.dx * prev.s)) / prev.v)
    const color = this.color
    if (px >= 0 && py >= 0 && px < n && py < n) {
      const j = (py * n + px) * 4
      for (let c = 0; c < 4; c++) color[c] = this.read[j + c]!
    } else this.readSource(x - drag * this.dx, y - drag * this.dy, color, 0)
    const target = this.picked
    if (s.scope === 'clCurrent' || this.mask) {
      const alpha = this.mask ? 1 : out[i + 3]! / 255
      for (let c = 0; c < 3; c++)
        target[c] = this.mask ? out[i]! / 255 : alpha ? linear[out[i + c]!]! : 0
      target[3] = alpha
    } else this.readSource(x, y, target, 0)
    if (this.load) {
      exchange(color, 0, this.ink, 0, this.load)
    }
    if (this.low && target[3]) {
      const t = this.low.tile(x, y),
        j = offset(t, x, y)
      for (let c = 0; c < 3; c++) {
        const high = target[c]! - t.data[j + c]!
        color[c] = clamp(color[c]! + (high * s.textureStrength * 0.01) / (1 + Math.abs(high) * 4))
      }
    }
    const grain =
      s.smudge === 'fbGrain'
        ? 0.62 + 0.38 * Math.sin((Math.floor(b) + 13) * 71.43 + Math.floor(a) * 0.7)
        : 1
    const mode = s.smudge === 'fbBlend' ? 0.48 : s.smudge === 'fbMix' ? 0.78 : 1
    const k = clamp(
      value * this.opacity * s.strength * 0.01 * (1 - s.mixing * 0.006) * grain * mode,
    )
    const changed = mix(
      out,
      out,
      i,
      color,
      0,
      (1 - (1 - k) ** this.rate) * selection,
      s.preserve,
      this.mask,
    )
    // Collision resolution picks the representative closest to the center of each cell.
    if (a >= 0 && b >= 0 && a < n && b < n && this.pickup) {
      const cell = Math.floor(b) * n + Math.floor(a)
      const error = (a - Math.floor(a) - 0.5) ** 2 + (b - Math.floor(b) - 0.5) ** 2
      if (error < this.err[cell]!) {
        this.err[cell] = error
        const j = cell * 4
        for (let c = 0; c < 4; c++) this.write[j + c] = this.read[j + c]!
        exchange(this.write, j, target, 0, this.pickup * selection)
      }
    }
    return changed
  }
  finish() {
    const temp = this.read
    this.read = this.write
    this.write = temp
    this.last = this.current
  }
  reset() {
    this.last = undefined
    this.travel = 0
    this.read = this.write = this.err = new Float32Array(0)
    this.low?.clear()
  }
  clear() {
    this.reset()
    this.source.clear()
  }
}
