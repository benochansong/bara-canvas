import { create } from 'zustand'
import { z } from 'zod'
import { schema, defaults, type Options, type Stroke } from '../engines/quick/settings'
import type { Result } from '../engines/quick/engine'
import type { Point } from '../core/types/geometry'
const storage = z.object({
  options: schema,
  custom: z.array(z.object({ name: z.string().trim().min(1).max(80), value: schema })).max(64),
})
const key = 'bara.quick.1'
function load(): z.infer<typeof storage> {
  try {
    return storage.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { options: defaults, custom: [] }
  }
}
type State = z.infer<typeof storage> & {
  panel?: 'qsSettings' | 'qsPresets'
  progress?: number
  result?: Result
  draft?: Stroke[]
  precision: boolean
  point?: Point
  drawing: boolean
  ready: boolean
}
export const useQuick = create<State>(() => ({
  ...load(),
  precision: false,
  drawing: false,
  ready: false,
}))
export const quick = useQuick.getState,
  update = useQuick.setState
export function configure(patch: Partial<Options>, custom = quick().custom) {
  const next = storage.parse({ options: { ...quick().options, ...patch }, custom })
  update(next)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* Session only. */
  }
}
