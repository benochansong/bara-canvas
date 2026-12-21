import { create } from 'zustand'
import { z } from 'zod'
import {
  fileSchema,
  profileSchema,
  fresh,
  preset,
  type Profile,
  type Dynamics,
  type Pen,
} from '../engines/brush/profile'
import type { Pressure } from '../engines/brush/pressure'
import { Capabilities, type Sample } from '../engines/brush/input'
import type { Options } from '../engines/brush/dynamics'
import { activeTool, modify, switchTool } from './drawing'
import { useWorkspace } from './workspace'
const key = 'bara.dynamics.1'
const index = z.number().int().nonnegative()
const schema = z
  .strictObject({
    version: z.literal(1),
    list: z.array(profileSchema).min(1).max(32),
    active: index,
    home: index,
  })
  .refine((s) => Math.max(s.active, s.home) < s.list.length)
type Data = z.infer<typeof schema>
function initial(): Data {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { version: 1, list: [fresh()], active: 0, home: 0 }
  }
}
export const useProfiles = create(() => initial())
const get = useProfiles.getState
export const current = () => get().list[get().active]!
export const useTablet = create(() => ({
  page: '' as '' | 'dynamics' | 'tablet' | 'diagnostics',
  warning: false,
}))
export const panel = (page: ReturnType<typeof useTablet.getState>['page']) =>
  useTablet.setState({ page })
export function saveProfiles(patch: Partial<Data>) {
  const r = schema.safeParse({ ...get(), ...patch })
  if (!r.success) return false
  useProfiles.setState(r.data, true)
  try {
    localStorage.setItem(key, JSON.stringify(r.data))
    useTablet.setState({ warning: false })
  } catch {
    useTablet.setState({ warning: true })
  }
  return true
}
export function updateProfile(p: Partial<Profile>) {
  const { list, active } = get()
  return saveProfiles({ list: list.map((v, i) => (i === active ? { ...v, ...p } : v)) })
}
export const pressureChange = (patch: Partial<Pressure>) =>
  updateProfile({ pressure: { ...current().pressure, ...patch } })
export function configure(patch: Partial<Dynamics>, tool = activeTool()) {
  const { tools } = current()
  return updateProfile({ tools: { ...tools, [tool]: { ...tools[tool], ...patch } } })
}
export const append = (v: Profile) =>
  saveProfiles({ list: [...get().list, v], active: get().list.length })
export function importProfile(text: string) {
  try {
    return text.length <= 65536 && append(fileSchema.parse(JSON.parse(text)).profile)
  } catch {
    return false
  }
}
export function remove() {
  const { active, home, list } = get()
  if (list.length === 1) return false
  const i = home > active ? home - 1 : home === active ? 0 : home
  return saveProfiles({ list: list.filter((_, j) => j !== active), home: i, active: i })
}
export function applyPen(k: Pen) {
  const { tool, s, d } = preset(k)
  switchTool(tool)
  modify(s, tool)
  configure(d, tool)
  if (
    ![
      'stamp',
      'healing',
      'spotHealing',
      'rtDodge',
      'rtBurn',
      'rtSponge',
      'fbBlur',
      'fbSharpen',
      'fbSmudge',
    ].includes(useWorkspace.getState().tool) ||
    tool !== 'brush'
  )
    useWorkspace.getState().selectTool('brush')
}
export const capabilities = new Capabilities()
export function snapshot(zoom = 1, straight = false, tool = activeTool()): Options {
  const { pressure, tools } = current(),
    d = tools[tool]
  return { zoom, straight, d, pressure, seed: d.seed || Math.floor(1 + Math.random() * 2147483646) }
}
export const useSignal = create(() => ({
  last: undefined as Sample | undefined,
  total: 0,
  rate: 0,
  trace: [] as number[],
  caps: new Capabilities(),
}))
let n = 0,
  frame = 0,
  time = 0,
  rate = 0,
  total = 0,
  latest: Sample
const buffer = new Float32Array(128)
export function signalInput(p: Sample, caps: Capabilities) {
  latest = p
  buffer[total++ % 128] = p.pressure
  if (!time) time = performance.now()
  n++
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const dt = performance.now() - time
    if (dt >= 500) {
      rate = Math.round((1000 * n) / dt)
      time = 0
      n = 0
    }
    const trace = Array.from(
      { length: Math.min(total, 128) },
      (_, i) => buffer[(Math.max(total - 128, 0) + i) % 128]!,
    )
    useSignal.setState({ last: latest, total, rate, trace, caps })
  })
}
