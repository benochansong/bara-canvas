import type { Point } from '../../core/types/geometry'
import { project, type Matrix } from '../transform/matrix'
import type { Dab, Sample } from './path'
import { diameter } from './path'
import { sampler, type Options } from './dynamics'
import { interpolate } from './input'
import type { Drawing } from './drawing'
export function snapped(a: Point, b: Sample, s: Drawing) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  if (s.snap === 'drFree') return b
  if (s.snap === 'drHorizontal') return { ...b, y: a.y }
  if (s.snap === 'drVertical') return { ...b, x: a.x }
  const step = ((s.snap === 'dr45' ? 45 : s.angleStep) * Math.PI) / 180
  const angle = Math.round(Math.atan2(dy, dx) / step) * step,
    len = Math.hypot(dx, dy)
  return { ...b, x: a.x + len * Math.cos(angle), y: a.y + len * Math.sin(angle) }
}
export const cell = (x: number, d: number) => Math.floor(x) + (d % 2) / 2
export function layout(p: Point, d: number) {
  const size = Math.max(1, Math.round(d))
  return { x: cell(p.x, size), y: cell(p.y, size), size }
}
export function line(a: Point, b: Point, emit: (p: Point, t: number) => void) {
  let x = Math.floor(a.x),
    y = Math.floor(a.y)
  const endX = Math.floor(b.x),
    endY = Math.floor(b.y)
  const dx = Math.abs(endX - x),
    dy = Math.abs(endY - y),
    sx = x < endX ? 1 : -1,
    sy = y < endY ? 1 : -1
  const n = Math.max(dx, dy)
  if (n > 500000) throw Error('brMemory')
  let err = dx - dy
  for (let i = 0; i < n; i++) {
    const twice = err * 2
    if (twice > -dy) {
      err -= dy
      x += sx
    }
    if (twice < dx) {
      err += dx
      y += sy
    }
    emit({ x, y }, (i + 1) / n)
  }
}
const adjacent = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
// Hold one pending cell. Corner correction never erases an older stroke.
export class PixelPath {
  private previous?: Sample
  private raw?: Sample
  private sent?: Dab
  private pending?: Dab
  private distance = 0
  private turns = 0
  private make?: ReturnType<typeof sampler>
  private final?: Dab
  constructor(
    private s: Drawing,
    private back: Matrix,
    private emit: (d: Dab) => void,
    opts?: Options,
  ) {
    if (opts) this.make = sampler(s, opts, true, s.perfect)
  }
  private send(d: Dab) {
    if (
      this.sent?.x === d.x &&
      this.sent.y === d.y &&
      this.sent.size === d.size &&
      this.sent.opacity === d.opacity &&
      this.sent.flow === d.flow &&
      this.sent.pressure === d.pressure
    )
      return
    this.emit(d)
    this.sent = d
  }
  private accept(p: Point, q: Sample) {
    const s = this.s,
      dyn = this.make?.(q, p),
      d: Dab = { ...dyn, ...layout(p, dyn?.size ?? diameter(s, q.pressure)), pressure: q.pressure }
    this.final = d
    if (!this.sent) {
      this.send(d)
      return
    }
    if (!s.continuous && ++this.distance < Math.max(1, (d.size * s.spacing) / 100)) return
    this.distance = 0
    const b = this.pending,
      a = this.sent
    if (!s.perfect || !s.trim || d.size !== 1) {
      if (b) this.send(b)
      this.pending = undefined
      this.send(d)
      return
    }
    if (!b) {
      this.pending = d
      return
    }
    if (b.x === d.x && b.y === d.y) {
      this.pending = d
      return
    }
    const redundant =
      b.size === 1 && a.size === 1 && adjacent(a, b) && adjacent(b, d) && a.x !== d.x && a.y !== d.y
    // A single orthogonal turn after a straight run is a deliberate corner.
    if (!redundant || (this.s.sharp && this.turns >= 2)) this.send(b)
    this.turns = redundant ? 0 : this.turns + 1
    this.pending = d
  }
  private segment(b: Sample) {
    const a = this.previous
    if (
      !a ||
      (Math.floor(a.x) === Math.floor(b.x) &&
        Math.floor(a.y) === Math.floor(b.y) &&
        a.pressure !== b.pressure)
    )
      this.accept(b, b)
    else line(a, b, (p, t) => this.accept(p, interpolate(a, b, t)))
    this.previous = b
  }
  add(v: Sample) {
    const p = { ...v, ...project(this.back, v) }
    this.raw = p
    const a = this.previous,
      k = !this.make && this.s.stabilize ? this.s.smoothing * 0.0088 : 0
    if (!a || !k) this.segment(p)
    else this.segment({ ...p, x: p.x + (a.x - p.x) * k, y: p.y + (a.y - p.y) * k })
  }
  finish() {
    const p = this.raw
    if (!p) return
    this.segment(p)
    if (this.pending) this.send(this.pending)
    if (!this.s.continuous && this.final) this.send(this.final)
    this.pending = undefined
  }
}
