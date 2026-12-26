import { clamp, inside, hue, mapped } from '../math'
import { hex } from '../text'
import { active, angular, axes, makeColor, update, type Harmony } from './model'
import { constrained, output } from './rules'
import { ratio, screen } from './analysis'
export const moods = [
  'vibrant',
  'soft',
  'pastel',
  'dark',
  'light',
  'muted',
  'high contrast',
  'warm',
  'cool',
  'cinematic',
] as const
export type Mood = (typeof moods)[number]
export const initial = {
  seed: 52,
  mood: 'vibrant' as Mood,
  spread: 20,
  minL: 0,
  maxL: 1,
  minC: 0,
  maxC: 1,
  contrast: 1,
  lock: true,
}
export function candidates(s: Harmony, o: typeof initial) {
  let seed = o.seed >>> 0
  const random = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const result: Harmony[] = [],
    seen = new Set<string>()
  if (o.minL > o.maxL || o.minC > o.maxC) return result
  const m = o.mood
  const base = active(s, s.base).angle
  const center = m === 'warm' ? 35 : m === 'cool' ? 210 : base
  const limit = s.mode === 'oklch' ? 0.42 : 1
  for (let attempt = 0; attempt < 72 && result.length < 6; attempt++) {
    const rot = clamp(angular(base, center) + (random() - 0.5) * o.spread, o.spread, -o.spread)
    const colors = s.colors.map((c, i) => {
      if ((c.id === s.base && o.lock) || c.locks.includes('full')) return c
      const v = axes(s, c.color, c.angle)
      const h = hue(v.h + rot)
      const low = m === 'dark' || ((m === 'high contrast' || m === 'cinematic') && i % 2 === 1)
      const light = ['light', 'pastel', 'high contrast'].includes(m)
      const l = low
        ? 0.08 + 0.32 * random()
        : light
          ? 0.72 + 0.28 * random()
          : 0.32 + 0.65 * random()
      const sat = ['pastel', 'soft', 'muted'].includes(m)
        ? 0.06 + random() * (m === 'muted' ? 0.19 : 0.36)
        : m === 'vibrant'
          ? 0.7 + 0.3 * random()
          : 0.28 + 0.58 * random()
      const desired = makeColor(s, {
        ...v,
        h,
        l: clamp(l, o.maxL, o.minL),
        r: clamp(sat * (limit === 1 ? 1 : 0.27), o.maxC * limit, o.minC * limit),
      })
      return constrained(s, c, axes(s, mapped(desired, 'reduce', s.space), h))
    })
    if (
      colors.some((c) => {
        const v = axes(s, c.color, c.angle)
        return (
          !inside(c.color, s.space) ||
          v.l < o.minL - 1e-6 ||
          v.l > o.maxL + 1e-6 ||
          v.r < o.minC * limit - 1e-6 ||
          v.r > o.maxC * limit + 1e-6
        )
      })
    )
      continue
    const codes = colors.map((c) => hex(output(s, c), true))
    if (
      new Set(codes).size !== codes.length ||
      seen.has(codes.join()) ||
      colors.every((c, i) => c === s.colors[i])
    )
      continue
    const first = screen(
      s,
      colors.find((c) => c.id === s.base)!,
    )
    if (colors.some((c) => c.id !== s.base && ratio(screen(s, c), first) < o.contrast)) continue
    seen.add(codes.join())
    result.push(update(s, { colors, modified: true, anchor: undefined }))
  }
  return result
}
