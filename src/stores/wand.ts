import { create } from 'zustand'
import { z } from 'zod'
import type { Point } from '../core/types/geometry'
import type { Mask } from '../engines/selection/mask'
import type { Sample } from '../engines/color/space'
import { defaults, schema, type Kind, type Settings } from '../engines/wand/settings'
const storage = z.object({
  options: schema,
  custom: z.array(z.object({ name: z.string().trim().min(1).max(80), value: schema })).max(64),
})
const key = 'bara.wand.1'
function read(): z.infer<typeof storage> {
  try {
    return storage.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { options: defaults, custom: [] }
  }
}
export type Input = { kind: Kind; point: Point; mode: Settings['mode']; drag?: boolean }
type State = z.infer<typeof storage> & {
  panel?: 'cwSettings' | 'cwPresets'
  draft?: Input
  last?: Input
  sample?: Sample
  hover?: Sample
  cursor?: Point
  mask?: Mask
  inspector: boolean
  progress?: number
  precision: boolean
}
export const useWand = create<State>(() => ({ ...read(), inspector: true, precision: false }))
export const wand = useWand.getState,
  update = useWand.setState
export function configure(patch: Partial<Settings>, custom = wand().custom) {
  const next = storage.parse({ options: { ...wand().options, ...patch }, custom })
  update(next)
  try {
    localStorage.setItem(key, JSON.stringify(next))
  } catch {
    /* Session only. */
  }
}
