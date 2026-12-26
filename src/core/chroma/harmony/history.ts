import { harmonySchema, type Harmony } from './model'
export type Timeline = { past: Harmony[]; now: Harmony; future: Harmony[]; start?: Harmony }
export type Step = Harmony | 'begin' | 'end' | 'cancel' | 'undo' | 'redo'
export const timeline = (now: Harmony): Timeline => ({ now, past: [], future: [] })
export function edit(t: Timeline, v: Step): Timeline {
  const { past, now, future, start } = t
  if (v === 'begin') return start ? t : { ...t, start: now }
  if (v === 'cancel') return start ? { past, now: start, future } : t
  if (v === 'undo')
    return start
      ? edit(t, 'cancel')
      : past.length
        ? { past: past.slice(0, -1), now: past.at(-1)!, future: [now, ...future] }
        : t
  if (v === 'redo')
    return !start && future.length
      ? { past: [...past, now], now: future[0]!, future: future.slice(1) }
      : t
  if (v === 'end') return start ? edit({ now: start, past, future }, now) : t
  if (v === now || !harmonySchema.safeParse(v).success) return t
  return start ? { ...t, now: v } : { past: [...past.slice(-79), now], now: v, future: [] }
}
