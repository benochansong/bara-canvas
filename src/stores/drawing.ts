import { create } from 'zustand'
import { z } from 'zod'
import {
  tools,
  drawing,
  base,
  preset,
  eraseTool,
  pixel,
  type Tool,
  type Drawing,
  type Preset,
} from '../engines/brush/drawing'
import { state, adjust } from './brush'
const key = 'bara.drawing.1'
const tool = z.enum(tools)
const prefs = z.object({
  tool,
  pen: z.enum(['brush', 'pencil']),
  rubber: z.enum(['eraser', 'backgroundEraser', 'magicEraser']),
  profiles: z.object({
    brush: drawing,
    pencil: drawing,
    eraser: drawing,
    backgroundEraser: drawing,
    magicEraser: drawing,
  }),
  recent: z.array(tool).max(5),
  saved: z
    .array(z.object({ name: z.string().trim().min(1).max(48), tool, settings: drawing }))
    .max(32),
})
function initial(): z.infer<typeof prefs> {
  try {
    return prefs.parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return prefs.parse({
      tool: 'brush',
      pen: 'brush',
      rubber: 'eraser',
      recent: [],
      saved: [],
      profiles: Object.fromEntries(tools.map((k) => [k, base(k)])),
    })
  }
}
export const useDrawing = create(() => ({
  ...initial(),
  preview: false,
  tip: undefined as Tool | undefined,
  selected: '',
}))
export const draw = useDrawing.getState,
  change = useDrawing.setState
useDrawing.subscribe((s) => {
  try {
    localStorage.setItem(key, JSON.stringify(prefs.parse(s)))
  } catch {
    /* private storage */
  }
})
export const activeTool = () => draw().tip ?? draw().tool
export function profile(k = activeTool()): Drawing {
  const v = draw().profiles[k]
  return k === 'brush' ? { ...v, ...state().settings } : v
}
export function modify(values: Partial<Drawing>, k = activeTool()) {
  if (k === 'brush') adjust(values)
  const profiles = { ...draw().profiles },
    v = drawing.parse({ ...profiles[k], ...values })
  if (pixel(k, v)) v.size = Math.max(1, Math.round(v.size))
  if (k !== 'magicEraser') v.tolerance = Math.min(100, v.tolerance)
  profiles[k] = v
  change({ profiles, selected: '' })
}
export function switchTool(k: Tool) {
  const s = draw()
  change({
    tool: k,
    tip: undefined,
    preview: false,
    selected: '',
    ...(eraseTool(k) ? { rubber: k as typeof s.rubber } : { pen: k as typeof s.pen }),
    recent: [k, ...s.recent.filter((v) => v !== k)],
  })
}
export function select(k: Preset | number) {
  const item = typeof k === 'number' ? draw().saved[k]! : preset(k)
  switchTool(item.tool)
  modify(item.settings)
  change({ selected: String(k) })
}
export function save(name: string, i?: number) {
  if (!name.trim()) return
  const saved = draw().saved.slice()
  const label = name.trim().slice(0, 48)
  if (i !== undefined) saved[i] = { ...saved[i]!, name: label }
  else saved.unshift({ name: label, tool: draw().tool, settings: profile() })
  change({ saved: saved.slice(0, 32), selected: String(i ?? 0) })
}
