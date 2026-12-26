import { clamp, hue, type Color, mapped } from '../math'
import { mix } from '../mix'
import { fromHex, hex } from '../text'
import {
  active,
  angular,
  axes,
  init,
  key,
  make,
  makeColor,
  update,
  type Handle,
  type Harmony,
  type Polar,
  type Rule,
} from './model'
export const degree = (r: Rule) =>
  r === 'tetradic' || r === 'double' ? 60 : r === 'compound' ? 25 : 30
export const mixes = (r: Rule) => r === 'tints' || r === 'tones' || r === 'shades'
export const range = (r: Rule): [number, number] =>
  r === 'analogous'
    ? [3, 7]
    : r === 'custom'
      ? [2, 16]
      : r === 'mono' || mixes(r)
        ? [2, 12]
        : [0, 0]
export function offsets(s: Harmony, n: number) {
  const a = s.angle,
    dir = s.reverse ? -1 : 1
  switch (s.rule) {
    case 'complementary':
      return [0, 180]
    case 'analogous':
      return Array.from(
        { length: n },
        (_, i) => dir * a * (s.symmetric ? i - Math.floor(n / 2) : i),
      )
    case 'triadic':
      return [0, 120, 240]
    case 'tetradic':
    case 'double':
      return [0, a, 180, 180 + a]
    case 'square':
      return [0, 90, 180, 270]
    case 'split':
      return [0, 180 - a * dir, 180 + a * dir]
    case 'compound':
      return [0, -a, a, s.opposite - s.secondary, s.opposite + s.secondary]
    default:
      return Array.from({ length: n }, (_, i) => (s.rule === 'custom' ? (i * 360) / n : 0))
  }
}
export function constrained(s: Harmony, c: Handle, next: Polar): Handle {
  const locked = c.locks
  if (locked.includes('full')) return c
  const v = axes(s, c.color, c.angle)
  const h = locked.includes('position') || locked.includes('hue') ? v.h : hue(next.h)
  const r = locked.includes('position') || locked.includes('chroma') ? v.r : clamp(next.r)
  const l = locked.includes('light') ? v.l : clamp(next.l)
  const a = locked.includes('alpha') ? v.a : clamp(next.a)
  if (h === v.h && r === v.r && l === v.l && a === v.a) return c
  return { ...c, angle: h, color: makeColor(s, { h, r, l, a }) }
}
export function protect(s: Harmony, c: Handle, desired: Color) {
  return c.locks.length ? constrained(s, c, axes(s, desired, c.angle)) : { ...c, color: desired }
}
export function generate(
  source: Harmony,
  rule = source.rule,
  count?: number,
  settings: Partial<Harmony> = {},
): Harmony {
  const changed = source.rule !== rule
  const s = {
    ...source,
    ...(changed
      ? {
          rule,
          link:
            rule === 'double'
              ? ('group' as const)
              : rule === 'custom'
                ? ('independent' as const)
                : ('linked' as const),
          angle: degree(rule),
          reverse: false,
          variation: 0,
          strength: 0,
        }
      : {}),
    ...settings,
  }
  const base = active(s, s.base)
  const original = source.anchor ?? base.color
  const [lower, upper] = range(rule)
  const n = lower
    ? clamp(
        Math.round(
          count ??
            (changed
              ? rule === 'analogous'
                ? 3
                : rule === 'custom'
                  ? source.colors.length
                  : 5
              : source.colors.length),
        ),
        upper,
        lower,
      )
    : 0
  if (rule === 'custom' && changed && count === undefined)
    return update(s, { anchor: undefined, modified: false })
  const list = offsets(s, n)
  let at = rule === 'analogous' && s.symmetric ? Math.floor(n / 2) : 0
  const polar = axes(s, original, base.angle)
  if (rule === 'mono') at = clamp(Math.round(polar.l * (n - 1)), n - 1)
  const secondary = s.colors.filter((c) => c.id !== s.base)
  const locked = secondary.filter((c) => c.locks.length)
  if (locked.length > list.length - 1) return update(source, { modified: true })
  const others = secondary.filter((c, i) => i < list.length - 1 || c.locks.length)
  while (others.length > list.length - 1)
    others.splice(others.map((c) => !c.locks.length).lastIndexOf(true), 1)
  let cursor = 0,
    modified = false
  let colors = list.map((offset, i) => {
    const c =
      i === at ? base : (others[cursor++] ?? { ...make(original, i < at ? i + 1 : i), id: key() })
    const q = n > 1 ? i / (n - 1) : 0
    let desired: Color
    if (mixes(rule)) {
      const target = fromHex(
        rule === 'tints' ? '#fff' : rule === 'shades' ? '#000' : '#808080',
        s.preserveAlpha ? original.a : 1,
      )
      const fraction = s.include ? (n === 2 ? 1 : (i - 1) / (n - 2)) : (i + 1) / n
      desired =
        i === 0 && s.include
          ? original
          : mix(original, target, s.min + (s.max - s.min) * fraction, s.mix, 'shorter', false)
      if (s.include && i > 0 && s.min === 0)
        desired = mix(original, target, s.max * q, s.mix, 'shorter', false)
    } else if (i === at) desired = original
    else if (rule === 'mono') {
      const m = s.scale === 'perceptual' ? { ...s, mode: 'oklch' as const } : s
      const v = axes(m, original)
      const l = i < at ? (v.l * i) / at : v.l + ((1 - v.l) * (i - at)) / (n - 1 - at)
      desired = makeColor(m, {
        ...v,
        l: s.scale === 'saturation' ? v.l : l,
        r:
          s.scale === 'saturation'
            ? q * (m.mode === 'oklch' ? 0.35 : 1)
            : s.scale === 'balanced'
              ? v.r * (1 - Math.abs(q - 0.5) * 0.7)
              : v.r,
      })
    } else if (rule === 'custom' && secondary.includes(c)) desired = c.color
    else
      desired = makeColor(s, {
        ...polar,
        h: polar.h + offset,
        l: polar.l + s.variation * (i % 2 ? 1 : -1),
        r: polar.r + s.strength,
      })
    const next = protect(s, c, desired)
    if (c.locks.length && hex(next.color, true) !== hex(desired, true)) modified = true
    const role =
      i === at ? ('primary' as const) : c.role === 'primary' ? ('secondary' as const) : c.role
    return {
      ...next,
      role: changed && c.role === 'primary' && c.id !== base.id ? ('secondary' as const) : role,
      group: rule === 'double' ? (i % 2) + 1 : c.group,
      angle: next.locks.length || mixes(rule) ? next.angle : hue(polar.h + offset),
    }
  })
  if (mixes(rule) && s.reverse) colors = colors.reverse()
  return update(s, {
    colors,
    modified,
    anchor: mixes(rule) && !s.include ? original : undefined,
    selected: colors.some((c) => c.id === s.selected) ? s.selected : s.base,
  })
}
export function createHarmony(c?: Color, rule: Rule = 'triadic') {
  return generate(init(c), rule)
}
export function patch(s: Harmony, id: string, part: Partial<Handle>) {
  return update(s, { colors: s.colors.map((c) => (c.id === id ? { ...c, ...part } : c)) })
}
export function selectBase(s: Harmony, id: string, rebuild = false) {
  if (!s.colors.some((c) => c.id === id)) return s
  const n = update(s, { base: id, selected: id, anchor: undefined, modified: !rebuild })
  return rebuild ? generate(n) : n
}
export function move(s: Harmony, id: string, change: Partial<Polar>, link = s.link, exact?: Color) {
  const selected = active(s, id),
    v = axes(s, selected.color, selected.angle)
  const next = constrained(s, selected, { ...v, ...change })
  const to = axes(s, next.color, next.angle)
  const delta = angular(v.h, to.h)
  const colors = s.colors.map((c) => {
    if (c.id === id) return exact && !c.locks.length ? { ...next, color: exact } : next
    if (
      link === 'independent' ||
      (link === 'group' && (!selected.group || c.group !== selected.group)) ||
      c.locks.includes('full')
    )
      return c
    const value = axes(s, c.color, c.angle)
    const result = { ...value, h: value.h + delta }
    for (const k of s.sync) {
      const key = k === 'alpha' ? 'a' : k === 'chroma' ? 'r' : 'l'
      if (change[key] !== undefined)
        result[key] = s.absolute ? to[key] : value[key] + to[key] - v[key]
    }
    return constrained(s, c, result)
  })
  return update(s, {
    colors,
    modified: s.modified || link !== 'linked' || s.colors.some((c) => c.locks.length > 0),
    anchor: id === s.base ? undefined : s.anchor,
  })
}
export const setColor = (s: Harmony, id: string, c: Color, link = s.link) =>
  move(s, id, axes(s, c, active(s, id).angle), link, c)
export function rotate(s: Harmony, delta: number, group?: number) {
  return update(s, {
    colors: s.colors.map((c) => {
      if (group !== undefined && c.group !== group) return c
      const v = axes(s, c.color, c.angle)
      return constrained(s, c, { ...v, h: v.h + delta })
    }),
    modified: s.modified || group !== undefined || s.colors.some((c) => c.locks.length > 0),
  })
}
export function reorder(s: Harmony, from: number, to: number) {
  const colors = [...s.colors]
  if (!colors[from] || !colors[to]) return s
  colors.splice(to, 0, colors.splice(from, 1)[0]!)
  return update(s, { colors, rule: 'custom', modified: true })
}
export function add(s: Harmony, c = active(s).color) {
  if (s.colors.length >= 16) return s
  const item = { ...make(c, s.colors.length), id: key() }
  return update(s, {
    colors: [...s.colors, item],
    selected: item.id,
    rule: 'custom',
    anchor: undefined,
  })
}
export function remove(s: Harmony, id: string) {
  if (s.colors.length <= 2 || !s.colors.some((c) => c.id === id) || active(s, id).locks.length)
    return s
  const colors = s.colors.filter((c) => c.id !== id)
  return update(s, {
    colors,
    selected: colors[0]!.id,
    base: s.base === id ? colors[0]!.id : s.base,
    rule: 'custom',
    anchor: undefined,
  })
}
export function ratios(weights: number[]) {
  const v = weights.map((w) => (Number.isFinite(w) ? Math.max(0, w) : 0)),
    sum = v.reduce((a, b) => a + b, 0)
  return v.map((x) => (sum ? (100 * x) / sum : 100 / v.length))
}
export const output = (s: Harmony, c: Handle) => mapped(c.color, s.mapping, 'srgb')
export function distribute(s: Harmony, w: number[]) {
  return update(s, {
    colors: s.colors.map((c, i) => ({ ...c, weight: w.length ? (w[i] ?? 0) : 1 })),
  })
}
