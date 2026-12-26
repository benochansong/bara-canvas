import { create } from 'zustand'
import {
  advance,
  Database,
  empty,
  start,
  type Data,
  type Timeline,
} from '../core/chroma/palette/storage'
import { palette, swatch, type Palette } from '../core/chroma/palette/model'
import { library } from './chroma'
const db = new Database()
const initial = () => {
  const d = library()
  return empty(
    d.groups.map((g) => ({
      ...palette(
        g.name,
        'user',
        d.swatches.filter((s) => s.group === g.id).map((s) => swatch(s.color, s.name)),
      ),
      source: 'Chroma 051',
    })),
  )
}
export const usePalettes = create(() => ({
  history: start(empty()),
  ready: false,
  saving: false,
  error: '',
  active: '',
}))
const set = usePalettes.setState,
  get = usePalettes.getState
let pending: Promise<void> | undefined
let tail = Promise.resolve()
export function initialize() {
  if (!pending)
    pending = db
      .load(initial())
      .then((data) => {
        set({ history: start(data), ready: true, error: db.recovered ? 'recovered' : '' })
      })
      .catch(() => {
        set({ error: 'read' })
        pending = undefined
      })
  return pending
}
export function transact(
  fn: ((d: Data) => Data) | 'undo' | 'redo',
  kind: 'edit' | 'prefs' | 'purge' = 'edit',
) {
  const work = tail.then(async () => {
    await initialize()
    if (!get().ready) throw Error('read')
    const t = get().history
    const value = typeof fn === 'function' ? fn(t.now) : fn
    const history: Timeline =
      typeof value === 'string' || kind === 'edit'
        ? advance(t, value)
        : kind === 'purge'
          ? start(value)
          : { ...t, now: value }
    if (t === history) return
    set({ saving: true })
    await db.save(t.now, history.now)
    set({ history, error: '', saving: false })
  })
  tail = work.catch((e) =>
    set({
      saving: false,
      error:
        e?.name === 'QuotaExceededError'
          ? 'quota'
          : e?.message === 'conflict'
            ? 'conflict'
            : get().ready
              ? 'save'
              : 'read',
    }),
  )
  return work
}
export function storePalette(p: Palette, original?: Palette) {
  return transact((d) => {
    if (original && !d.user.includes(original)) throw Error('conflict')
    return { ...d, user: original ? d.user.map((x) => (x === original ? p : x)) : [p, ...d.user] }
  }).then(() => set({ active: p.id }))
}
export const focusPalette = (active: string) => set({ active })
