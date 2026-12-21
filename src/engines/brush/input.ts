import type { Point } from '../../core/types/geometry'
import { bound, lookup, normalize, type Pressure } from './pressure'
import type { Dynamics } from './profile'
export const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180
export const wrap = (v: number) => ((v % 360) + 360) % 360
const deg = 180 / Math.PI
const finite = (v?: number) => (Number.isFinite(v) ? v : undefined)
export const eraser = (e: PointerEvent) =>
  e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0)
export function point(p: Point, e?: PointerEvent) {
  const pen = e?.pointerType === 'pen',
    raw = finite(e?.pressure)
  const pressure = pen && raw !== undefined ? bound(raw) : 1
  return {
    x: p.x,
    y: p.y,
    clientX: finite(e?.clientX) ?? p.x,
    clientY: finite(e?.clientY) ?? p.y,
    pressure,
    raw,
    normalized: pressure,
    calibrated: pressure,
    tiltX: finite(e?.tiltX),
    tiltY: finite(e?.tiltY),
    twist: finite(e?.twist),
    tangential: finite(e?.tangentialPressure),
    altitude: finite(e?.altitudeAngle),
    azimuth: finite(e?.azimuthAngle),
    width: finite(e?.width),
    height: finite(e?.height),
    time: finite(e?.timeStamp) ?? 0,
    pointerType: e
      ? ['pen', 'mouse', 'touch'].includes(e.pointerType)
        ? e.pointerType
        : 'unknown'
      : 'mouse',
    pointerId: e?.pointerId ?? 0,
    button: e?.button ?? 0,
    buttons: e?.buttons ?? 0,
    primary: e?.isPrimary ?? true,
    eraser: e ? eraser(e) : false,
    contact: !e || !!e.buttons || e.type === 'pointerdown',
    velocity: 0,
    direction: undefined as number | undefined,
    initial: undefined as number | undefined,
    tilt: undefined as number | undefined,
    bearing: undefined as number | undefined,
    rotation: undefined as number | undefined,
    coalesced: typeof e?.getCoalescedEvents === 'function',
    count: 0,
  }
}
export type Sample = ReturnType<typeof point>
export function batch(e: PointerEvent) {
  let events: PointerEvent[] = []
  try {
    events = e.getCoalescedEvents?.() ?? []
  } catch {
    /* ordinary event */
  }
  const result = events.filter((v) => v.pointerId === e.pointerId)
  if (!result.length || e.type === 'pointerup') result.push(e)
  else if (!result.some((v) => same(v, e))) result.push(e)
  return result
    .sort((a, b) => a.timeStamp - b.timeStamp)
    .filter((v, i, a) => !i || !same(v, a[i - 1]!))
}
function same(a: PointerEvent, b: PointerEvent) {
  return (
    a.timeStamp === b.timeStamp &&
    a.clientX === b.clientX &&
    a.clientY === b.clientY &&
    a.pressure === b.pressure &&
    a.tiltX === b.tiltX &&
    a.tiltY === b.tiltY &&
    a.twist === b.twist &&
    a.buttons === b.buttons
  )
}
export function orientation(p: Sample) {
  if (
    p.altitude !== undefined &&
    p.azimuth !== undefined &&
    (p.altitude < Math.PI / 2 - 1e-6 || (!p.tiltX && !p.tiltY))
  ) {
    return { tilt: bound(1 - (p.altitude * 2) / Math.PI), bearing: wrap(p.azimuth * deg) }
  }
  if (p.tiltX === undefined && p.tiltY === undefined) return
  const x = Math.tan(bound(p.tiltX ?? 0, -90, 90) / deg),
    y = Math.tan(bound(p.tiltY ?? 0, -90, 90) / deg)
  return {
    tilt: (Math.atan(Math.hypot(x, y)) * 2) / Math.PI,
    bearing: wrap(Math.atan2(y, x) * deg),
  }
}
export type Status = 'unknown' | 'observed' | 'unavailable'
export class Capabilities {
  pressure: Status = 'unknown'
  tilt: Status = 'unknown'
  rotation: Status = 'unknown'
  eraser: Status = 'unknown'
  touch: Status = 'unknown'
  coalesced: Status = 'unknown'
  observe(p: Sample) {
    if (p.pointerType === 'touch') this.touch = 'observed'
    if (p.coalesced) this.coalesced = 'observed'
    else if (this.coalesced !== 'observed') this.coalesced = 'unavailable'
    if (p.pointerType !== 'pen') return
    if (p.eraser) this.eraser = 'observed'
    for (const k of ['pressure', 'tilt', 'rotation'] as const) {
      const value = k === 'pressure' ? p.raw : k === 'tilt' ? orientation(p)?.tilt : p.twist
      if (this[k] === 'observed') continue
      this[k] =
        value === undefined
          ? 'unavailable'
          : value !== 0 && (k !== 'pressure' || value !== 0.5)
            ? 'observed'
            : 'unknown'
    }
  }
}
export class Tracker {
  private prior?: Sample
  private origin?: Sample
  private curve
  constructor(
    private p: Pressure,
    private d: Dynamics,
    readonly caps = new Capabilities(),
  ) {
    this.curve = lookup(p)
  }
  next(src: Sample) {
    const q = { ...src },
      a = this.prior,
      p = this.p,
      d = this.d
    this.caps.observe(q)
    const pen = q.pointerType === 'pen'
    if (pen && p.enabled && q.raw !== undefined) {
      q.normalized = normalize(q.raw, p.low, p.high)
      q.calibrated =
        a && p.noise
          ? a.calibrated + (q.normalized - a.calibrated) * (1 - p.noise / 100)
          : q.normalized
      q.pressure = this.curve(q.calibrated)
    } else q.pressure = q.normalized = q.calibrated = 1
    const smooth = (prev: number | undefined, n: number) =>
      prev === undefined ? wrap(n) : wrap(prev + turn(prev, n) * (1 - 0.0098 * d.angleSmooth))
    if (a) {
      const dt = q.time - a.time
      const speed =
        dt > 0
          ? bound(
              (1000 * Math.hypot(q.clientX - a.clientX, q.clientY - a.clientY)) / Math.max(1, dt),
              0,
              12000,
            )
          : a.velocity
      q.velocity = a.velocity + (speed - a.velocity) * (1 - Math.exp(-bound(dt, 0, 80) / 16))
      const o = this.origin ?? a,
        dx = q.x - o.x,
        dy = q.y - o.y
      q.direction = a.direction
      if (
        Math.hypot(q.clientX - o.clientX, q.clientY - o.clientY) >= 0.35 &&
        Math.hypot(dx, dy) > 1e-6
      ) {
        q.direction = smooth(a.direction, Math.atan2(dy, dx) * deg)
        this.origin = q
      }
      q.initial = a.initial ?? q.direction
    } else this.origin = q
    if (pen && d.tilt) {
      const angle = orientation(q)
      if (angle && this.caps.tilt === 'observed') {
        q.tilt = angle.tilt
        q.bearing = q.tilt < 0.025 ? a?.bearing : smooth(a?.bearing, angle.bearing)
      }
    }
    if (pen && d.rotation && q.twist !== undefined && this.caps.rotation === 'observed')
      q.rotation = smooth(a?.rotation, q.twist)
    this.prior = q
    return q
  }
}
export function interpolate(a: Sample, b: Sample, t: number): Sample {
  const mix = (x: number, y: number) => x + (y - x) * t
  const rotate = (x?: number, y?: number) =>
    x === undefined ? y : y === undefined ? x : wrap(x + turn(x, y) * t)
  return {
    ...b,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    pressure: mix(a.pressure, b.pressure),
    velocity: mix(a.velocity, b.velocity),
    tilt: a.tilt === undefined || b.tilt === undefined ? b.tilt : mix(a.tilt, b.tilt),
    direction: rotate(a.direction, b.direction),
    bearing: rotate(a.bearing, b.bearing),
    rotation: rotate(a.rotation, b.rotation),
  }
}
