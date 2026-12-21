import { create } from 'zustand'
import { z } from 'zod'
import { initial, tracking, cursors, views, type Tracking } from '../engines/magnetic/settings'
import type { Stats } from '../engines/magnetic/engine'
const style = z.object({
  cursor: z.enum(cursors),
  view: z.enum(views),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  opacity: z.number().min(0).max(100),
  region: z.boolean(),
  target: z.boolean(),
  diagnostics: z.boolean(),
})
const custom = z.object({ name: z.string().trim().min(1).max(80), value: tracking })
const storage = z.object({ options: tracking, style, custom: z.array(custom).max(64) })
type Stored = z.infer<typeof storage>
const key = 'bara.magnetic.1'
function restore(): Stored {
  try {
    return storage.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return {
      options: initial,
      style: {
        cursor: 'mgFull',
        view: 'mgOverlay',
        color: '#42e8ff',
        opacity: 75,
        region: false,
        target: true,
        diagnostics: false,
      },
      custom: [],
    }
  }
}
export type Action =
  | 'back'
  | 'close'
  | 'edit'
  | 'remove'
  | 'manual'
  | 'auto'
  | 'lock'
  | 'fix'
  | 'redo'
  | 'line'
  | 'free'
  | 'undo'
  | 'forward'
  | 'cancel'
  | 'open'
  | 'apply'
  | 'restore'
  | 'toggle'
export type Status =
  | 'idle'
  | 'tracking'
  | 'moving'
  | 'drawing'
  | 'closing'
  | 'editing'
  | 'panning'
  | 'placing'
  | 'correcting'
type State = Stored & {
  action?: (a: Action) => void
  selected: number
  segment: boolean
  replace: boolean
  show: boolean
  weak: boolean
  stats?: Stats
  score: number
  status: Status
  working: boolean
  panel?: 'mgSettings' | 'mgPresets'
}
export const reset = {
  selected: -1,
  segment: false,
  replace: false,
  weak: false,
  score: 0,
  working: false,
  status: 'idle' as const,
}
export const useMagnetic = create<State>(() => ({ ...restore(), ...reset, show: false }))
export const mg = useMagnetic.getState,
  show = useMagnetic.setState
export function configureMagnet(
  patch: Partial<Tracking>,
  display: Partial<Stored['style']> = {},
  custom = mg().custom,
) {
  const value = storage.parse({
    options: { ...mg().options, ...patch },
    style: { ...mg().style, ...display },
    custom,
  })
  const next = {
    options: Object.keys(patch).length ? value.options : mg().options,
    style: Object.keys(display).length ? value.style : mg().style,
    custom: value.custom,
  }
  show(next)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* Keep in session. */
  }
}
