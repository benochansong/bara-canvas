import type { Point } from '../../core/types/geometry'
import type { Settings } from './settings'
export type Sample = Point & {
  pressure: number
  tiltX: number
  tiltY: number
  twist: number
  time: number
  pointerType: string
  button: number
  buttons: number
  pointerId: number
}
export function point(p: Point, e?: PointerEvent): Sample {
  const pressure =
    e?.pointerType === 'pen' && Number.isFinite(e.pressure)
      ? Math.min(1, Math.max(0, e.pressure))
      : 1
  return {
    ...p,
    pressure,
    tiltX: e?.tiltX || 0,
    tiltY: e?.tiltY || 0,
    twist: e?.twist || 0,
    time: e?.timeStamp ?? 0,
    pointerType: e?.pointerType ?? 'mouse',
    button: e?.button ?? 0,
    buttons: e?.buttons ?? 0,
    pointerId: e?.pointerId ?? 0,
  }
}
export const diameter = (s: Settings, p: number) =>
  s.pressure ? Math.max(0.1, s.size * (s.minimum / 100 + (1 - s.minimum / 100) * p)) : s.size
export type Dab = Point & { size: number; pressure?: number }
export class StrokePath {
  private prev?: Sample
  private last?: Dab
  private raw?: Sample
  private remaining = 0
  constructor(
    readonly s: Settings,
    private emit: (dab: Dab) => void,
  ) {}
  private stamp(p: Point, pressure: number) {
    const size = diameter(this.s, pressure)
    this.last = { x: p.x, y: p.y, size, pressure }
    this.emit(this.last)
    this.remaining = Math.max(0.25, (size * this.s.spacing) / 100)
  }
  private segment(b: Sample) {
    const a = this.prev
    if (!a) {
      this.stamp(b, b.pressure)
      this.prev = b
      return
    }
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy)
    if (!len) return
    let d = this.remaining
    while (d <= len + 1e-8) {
      const t = Math.min(1, d / len)
      this.stamp({ x: a.x + dx * t, y: a.y + dy * t }, a.pressure + (b.pressure - a.pressure) * t)
      d += this.remaining
    }
    this.remaining = d - len
    this.prev = b
  }
  add(p: Sample) {
    if (!Number.isFinite(p.x + p.y) || Math.abs(p.x) > 1e6 || Math.abs(p.y) > 1e6) return
    if (this.raw?.x === p.x && this.raw.y === p.y) return
    this.raw = p
    const a = this.prev,
      k = this.s.stabilize ? this.s.smoothing / 100 : 0
    if (!a || !k) {
      this.segment(p)
      return
    }
    const dx = p.x - a.x,
      dy = p.y - a.y
    const drag = Math.min(k * 0.88, (32 * k) / Math.max(0.001, Math.hypot(dx, dy)))
    this.segment({ ...p, x: p.x - drag * dx, y: p.y - drag * dy })
  }
  finish() {
    const b = this.raw
    if (!b) return
    this.segment(b)
    if (this.last && Math.hypot(this.last.x - b.x, this.last.y - b.y) > 1e-6)
      this.stamp(b, b.pressure)
  }
}
