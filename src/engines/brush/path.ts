import type { Settings } from './settings'
import { interpolate, type Sample } from './input'
import { sampler, type Options, type Dab } from './dynamics'
export { point, type Sample } from './input'
export type { Dab } from './dynamics'
export const diameter = (s: Settings, p: number) =>
  s.pressure ? Math.max(0.1, s.size * (s.minimum / 100 + (1 - s.minimum / 100) * p)) : s.size
export class StrokePath {
  private prev?: Sample
  private last?: Dab
  private raw?: Sample
  private remaining = 0
  private make
  constructor(
    readonly s: Settings,
    private emit: (d: Dab) => void,
    o?: Options,
  ) {
    this.make = o ? sampler(s, o) : undefined
  }
  private stamp(q: Sample) {
    const d = this.make?.(q) ?? {
      x: q.x,
      y: q.y,
      size: diameter(this.s, q.pressure),
      pressure: q.pressure,
    }
    this.last = d
    this.emit(d)
    const spacing = d.spacing ?? this.s.spacing
    this.remaining = Math.max(0.25, (d.size * spacing) / 100)
    if (this.make && spacing <= 50)
      this.remaining = Math.min(
        this.remaining,
        Math.max(0.25, (d.size * (d.roundness ?? 100)) / 200),
      )
  }
  private segment(b: Sample) {
    const a = this.prev
    this.prev = b
    if (!a) {
      this.stamp(b)
      return
    }
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    if (!len) {
      if (this.make && a.pressure !== b.pressure) this.stamp(b)
      return
    }
    let d = this.remaining
    while (d <= len + 1e-8) {
      this.stamp(interpolate(a, b, Math.min(1, d / len)))
      d += this.remaining
    }
    this.remaining = d - len
  }
  add(p: Sample) {
    if (!Number.isFinite(p.x + p.y) || Math.abs(p.x) > 1e6 || Math.abs(p.y) > 1e6) return
    this.raw = p
    const a = this.prev,
      k = !this.make && this.s.stabilize ? this.s.smoothing / 100 : 0
    if (!a || !k) {
      this.segment(p)
      return
    }
    const dx = p.x - a.x,
      dy = p.y - a.y,
      drag = Math.min(k * 0.88, (32 * k) / Math.max(0.001, Math.hypot(dx, dy)))
    this.segment({ ...p, x: p.x - drag * dx, y: p.y - drag * dy })
  }
  finish() {
    const b = this.raw
    if (!b) return
    this.segment(b)
    if (this.last && Math.hypot(this.last.x - b.x, this.last.y - b.y) > 1e-6) this.stamp(b)
  }
}
