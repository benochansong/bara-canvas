import { bound, formula, lookup, type Pressure } from './pressure'
import { wrap, type Sample } from './input'
import type { Channel, Dynamics } from './profile'
import type { Settings } from './settings'
import type { Point } from '../../core/types/geometry'
export type Options = {
  pressure: Pressure
  d: Dynamics
  seed: number
  zoom: number
  straight?: boolean
  timing?: { evaluated: number }
}
export type Dab = Point & {
  size: number
  pressure?: number
  opacity?: number
  flow?: number
  angle?: number
  roundness?: number
  spacing?: number
  distance?: number
  index?: number
  stamp?: number
  flip?: boolean
  direction?: number
  tilt?: number
  velocity?: number
}
export function random(seed: number, i: number, channel: number) {
  let x = seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export function taper(d: Dynamics, dab: Dab, factor: number, cells = false) {
  const loss = ((1 - bound(factor)) * d.taper) / 100
  const size = dab.size * (1 - loss * (1 - d.taperSize / 100))
  dab.size = cells ? Math.max(1, Math.round(size)) : Math.max(0.1, size)
  dab.opacity = (dab.opacity ?? 1) * (1 - loss * (1 - d.taperOpacity / 100))
  dab.flow = (dab.flow ?? 1) * (1 - loss * (1 - d.taperFlow / 100))
}
export function sampler(s: Settings, o: Options, cells = false, perfect = false) {
  const { d, pressure, seed } = o,
    curve = lookup(pressure)
  let index = 0,
    distance = 0,
    prev: Point | undefined
  return (q: Sample, at: Point = q): Dab => {
    const start = o.timing ? performance.now() : 0
    if (prev) distance += Math.hypot(at.x - prev.x, at.y - prev.y)
    prev = at
    const i = index++,
      v = d.unit === 'dabs' ? i : distance
    const available = q.pointerType === 'pen' && pressure.enabled && q.raw !== undefined
    const amount = (key: Channel, id: number, fallback = 1) => {
      const c = d.controls[key]
      if (!c.enabled) return fallback
      let n: number | undefined
      switch (c.source) {
        case 'pressure':
          n = available ? q.pressure : undefined
          break
        case 'tilt':
          n = key === 'angle' ? (q.bearing === undefined ? undefined : q.bearing / 360) : q.tilt
          break
        case 'rotation':
          n = q.rotation === undefined ? undefined : q.rotation / 360
          break
        case 'direction':
          n = q.direction === undefined ? undefined : q.direction / 360
          break
        case 'initial':
          n = q.initial === undefined ? undefined : q.initial / 360
          break
        case 'velocity':
          n = bound(q.velocity / d.speed)
          break
        case 'fade':
          n =
            d.unit === 'pressure'
              ? available
                ? q.pressure
                : undefined
              : bound(1 - v / Math.max(1, d.fade))
          break
      }
      let value = key === 'angle' ? 0 : 1
      if (n !== undefined) {
        const x = c.invert ? 1 - n : n
        const f = c.curve === 'custom' ? curve(x) : formula(c.curve, x)
        const adjusted = (c.min + f * (c.max - c.min)) / 100
        value += ((adjusted - value) * c.strength) / 100
      }
      if (c.jitter && !perfect) {
        const r = random(seed, i, id)
        if (key === 'angle') value += ((r - 0.5) * c.jitter) / 100
        else value *= 1 - (r * c.jitter) / 100
      }
      return value
    }
    const size = amount(
      'size',
      0,
      s.pressure && available ? (s.minimum + (100 - s.minimum) * q.pressure) / 100 : 1,
    )
    const dab: Dab = {
      x: at.x,
      y: at.y,
      size: bound(s.size * size, 0.1, 5000),
      index: i,
      direction: q.direction,
      tilt: q.tilt,
      velocity: q.velocity,
      distance,
      pressure: q.pressure,
      opacity: amount('opacity', 1),
      flow: amount('flow', 2),
      angle: cells ? 0 : wrap(s.angle + d.angleOffset + d.range * amount('angle', 3, 0)),
      roundness: cells ? 100 : bound(s.roundness * amount('roundness', 4), 1, 100),
      spacing: cells ? s.spacing : bound(s.spacing * amount('spacing', 5), 1, 1000),
    }
    if (d.start || (d.end && d.unit === 'pressure'))
      taper(
        d,
        dab,
        d.unit === 'pressure' ? (available ? q.pressure : 1) : v / Math.max(1, d.start),
        cells,
      )
    if (o.timing) o.timing.evaluated += performance.now() - start
    return dab
  }
}
export class Stabilizer {
  center?: Sample
  raw?: Sample
  constructor(
    readonly s: Settings,
    readonly opts: Options,
  ) {}
  get radius() {
    const d = this.opts.d
    return (d.radius * d.lazyStrength) / 100 / this.opts.zoom
  }
  add(p: Sample, chase = false) {
    this.raw = p
    const a = this.center,
      d = this.opts.d,
      mode = this.opts.straight ? 'off' : d.mode
    if (!a || mode === 'off') return (this.center = p)
    const dx = p.x - a.x,
      dy = p.y - a.y,
      dist = Math.hypot(dx, dy)
    const k = (d.smoothing ?? (this.s.stabilize ? this.s.smoothing : 0)) / 100
    let drag = Math.min(k * 0.88, (32 * k) / Math.max(0.001, dist))
    if (mode === 'lazy') drag = dist ? Math.min(1, this.radius / dist) : 0
    if (mode === 'advanced')
      drag = Math.min(
        (0.96 * k) / (1 + p.velocity / 850),
        (40 * k) / Math.max(0.001, dist * this.opts.zoom),
      )
    if (chase) drag = Math.min(0.83, drag)
    return (this.center = { ...p, x: p.x - dx * drag, y: p.y - dy * drag })
  }
  chase() {
    const p = this.raw,
      a = this.center
    if (!p || !a || Math.hypot(p.x - a.x, p.y - a.y) * this.opts.zoom < 0.1) return
    return this.add(p, true)
  }
}
