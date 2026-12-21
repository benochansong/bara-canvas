import { morph, binary, band, trimap } from './morph'
import { offset, type Plan, type Step, type Seed } from './settings'
import { clean, protect, stats } from './components'
import { feather, gaussian } from './feather'
import { field } from './distance'
import { threshold } from '../styles/masks'
import { readPlane, writePlane } from '../selection/filters'
import type { Mask } from '../selection/mask'
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
const mix = (a: Uint8Array, b: Uint8Array, t: number) =>
  t === 1 ? b : t === 0 ? a : a.map((v, i) => byte(v + (b[i]! - v) * t))
type Locks = { fg: Set<number>; bg: Set<number> }
export const unlocked = (): Locks => ({ fg: new Set(), bg: new Set() })
export function operation(
  input: Uint8Array,
  w: number,
  s: Step,
  p: Plan,
  locks = unlocked(),
): Uint8Array {
  const op = s.op,
    b = p.protect ? 'moClamp' : p.boundary,
    fast = p.quality === 'moFast'
  if (!s.enabled) return input
  if (op === 'moContrast')
    return !s.amount
      ? input
      : input.map((v) => byte(((v - 127.5) * 100) / Math.max(0.01, 100 - s.amount) + 127.5))
  if (op === 'moThreshold')
    return input.map((v) => {
      const m = s.transition
        ? byte(255 * ((v - s.threshold) / s.transition + 0.5))
        : Number(v >= s.threshold) * 255
      return s.invert ? 255 - m : m
    })
  if (op === 'moFeather') return feather(input, w, s, b, fast, p.cut)
  if (op === 'moIslands' || op === 'moHoles')
    return clean(input, w, s, p, op === 'moIslands' ? locks.fg : locks.bg)
  const delta = offset(s)
  if (op === 'moShift' ? !delta : !s.r && !(op === 'moBand' && s.ry)) return input
  const a = p.soft ? input : binary(input, p.cut)
  const r = Math.round(s.r),
    ry = Math.round(s.ry)
  const extremum = (src: Uint8Array, grow: boolean, k = r) => morph(src, w, k, grow, s.shape, b, ry)
  if (op === 'moShift') {
    if (!p.soft) {
      const d = field(a, w, b, p.cut)
      return a.map((_, i) => byte(threshold(d[i]! - delta) * 255))
    }
    const k = Math.floor(Math.abs(delta)),
      t = Math.abs(delta) - k,
      lo = morph(a, w, k, delta > 0, 'moDisk', b)
    return t ? mix(lo, morph(a, w, k + 1, delta > 0, 'moDisk', b), t) : lo
  }
  if (op === 'moBand') return band(a, w, r, ry, 'moDisk', b)
  if (op === 'moGradient')
    return band(a, w, s.side === 'moOutside' ? 0 : r, s.side === 'moInside' ? 0 : r, s.shape, b, ry)
  if (op === 'moBorder') {
    const source = s.internal
      ? a
      : clean(a, w, { ...s, all: true, protectHoles: false }, p, new Set())
    const inner = s.side === 'moCenter' ? Math.floor(r / 2) : s.side === 'moInside' ? r : 0
    const edge = band(source, w, inner, r - inner, s.shape, b, ry)
    return gaussian(edge, w, Math.hypot(s.blur, s.aa ? 0.5 : 0), b, fast)
  }
  let v = a
  for (let n = 0; n < s.times; n++) {
    if (op === 'moSmooth') {
      const f = (u: Uint8Array, more: boolean) =>
        s.corners ? morph(u, w, r, more, 'moSquare', b) : extremum(u, more)
      const opened = f(f(v, false), true)
      v = mix(v, f(f(opened, true), false), s.amount / 100)
    } else if (op === 'moOpen' || op === 'moClose') {
      const close = op === 'moClose'
      v = extremum(extremum(v, close), !close)
    } else v = extremum(v, op === 'moExpand' || op === 'moDilate')
  }
  if ((op === 'moClose' || op === 'moSmooth') && (s.protectHoles || locks.bg.size) && v !== a)
    clean(a, w, s, p, locks.bg, v)
  return v
}
// A single expanded crop includes all intermediate dependencies, including later erosions.
export function workBox(m: Mask, p: Plan, extra = 0) {
  let pad = extra + 2
  if (p.boundary === 'moFull' && !p.protect) pad = Infinity
  for (const s of p.steps)
    if (s.enabled) {
      switch (s.op) {
        case 'moThreshold':
          if (s.invert || s.threshold <= s.transition / 2) pad = Infinity
          break
        case 'moIslands':
        case 'moHoles':
        case 'moContrast':
          break
        case 'moShift':
          pad += Math.ceil(Math.abs(offset(s)))
          break
        case 'moFeather':
          pad += Math.ceil(s.r * 4) + 2
          break
        default:
          pad += Math.ceil(
            Math.max(s.r, s.shape === 'moEllipse' || s.op === 'moBand' ? s.ry : 0) *
              s.times *
              (s.op === 'moSmooth' ? 4 : s.op === 'moOpen' || s.op === 'moClose' ? 2 : 1) +
              s.blur * 4 +
              2,
          )
      }
    }
  const x = Math.max(0, m.box.x - pad),
    y = Math.max(0, m.box.y - pad)
  return {
    x,
    y,
    width: Math.min(m.width, m.box.x + m.box.width + pad) - x,
    height: Math.min(m.height, m.box.y + m.box.height + pad) - y,
  }
}
export function process(
  m: Mask,
  p: Plan,
  seeds: Seed[] = [],
  map = 0,
  progress: (v: number) => void = () => {},
  dense = false,
) {
  const { x, y, width: w, height: h } = workBox(m, p, dense ? Infinity : map)
  if (w * h > 8192 ** 2) throw Error('tooLarge')
  const source = readPlane(m, x, y, w, h),
    locks = unlocked()
  for (const seed of seeds) {
    const u = Math.floor(seed.x) - x,
      v = Math.floor(seed.y) - y
    if (u < 0 || v < 0 || u >= w || v >= h) continue
    if (seed.back ? p.background : p.seeds) (seed.back ? locks.bg : locks.fg).add(v * w + u)
  }
  let a: Uint8Array = source
  progress(0.04)
  const before = stats(a, w, p)
  progress(0.16)
  for (const [j, s] of p.steps.entries()) {
    const next = operation(a, w, s, p, locks)
    if (a !== next) {
      if (
        p.thin &&
        ['moOpen', 'moContract', 'moErode', 'moSmooth', 'moShift', 'moClose'].includes(s.op)
      )
        protect(a, next, w, p)
      for (const i of locks.fg) next[i] = Math.max(source[i]!, next[i]!)
      for (const i of locks.bg) next[i] = Math.min(source[i]!, next[i]!)
    }
    a = next
    progress(0.16 + (0.56 * (j + 1)) / p.steps.length)
  }
  let added = 0,
    removed = 0
  for (let i = 0; i < a.length; i++)
    if (a[i]! > source[i]!) added++
    else if (a[i]! < source[i]!) removed++
  const mask = added || removed ? writePlane(m, x, y, w, h, a) : m
  progress(0.8)
  const after = mask === m ? before : stats(a, w, p)
  const guide = map
    ? writePlane(m, x, y, w, h, trimap(a, w, map, map, p.cut, p.protect ? 'moClamp' : p.boundary))
    : undefined
  progress(1)
  return { mask, guide, added, removed, before, after, planeBytes: source.byteLength }
}
