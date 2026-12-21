import { z } from 'zod'
import {
  ensure,
  nameRule,
  newId,
  preset,
  presets,
  validate,
  type Layout,
  type Preset,
} from './model'
export type Bindings = Partial<Record<string, string>>
export const storageKey = 'bara.workspaces.1'
export const maxFile = 128 * 1024
export const signature = 'BARA Workspace Configuration'
const binding = z
  .string()
  .max(40)
  .regex(
    /^(?:(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9;']|F(?:[1-9]|1[0-2])|\+|-|\[|\]|Delete|Tab|Space)|Ctrl\+Enter)?$/,
  )
export const shortcuts = z
  .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,49}$/), binding)
  .refine(
    (v) =>
      Object.keys(v).length <= 180 &&
      Object.keys(v).every((k) => k !== 'constructor' && k !== 'prototype'),
  )
export interface Collection {
  active: Layout
  custom: Layout[]
  drafts: Layout[]
  bindings: Bindings
}
export function baseline() {
  return { active: preset(), custom: [], drafts: [], bindings: {} } as Collection
}
const envelope = z.strictObject({
  format: z.literal(signature),
  version: z.literal('1.0.0'),
  layout: z.unknown(),
  shortcuts: shortcuts.optional(),
})
export function encodeWorkspace(l: Layout, keys?: Bindings) {
  return JSON.stringify(
    {
      format: signature,
      version: '1.0.0',
      layout: validate(l),
      shortcuts: keys ? shortcuts.parse(keys) : undefined,
    },
    null,
    2,
  )
}
export function decodeWorkspace(text: string) {
  ensure(new TextEncoder().encode(text).length <= maxFile)
  const parsed = envelope.parse(JSON.parse(text))
  return { layout: validate(parsed.layout), keys: parsed.shortcuts }
}
export function readCollection(text: string): Collection {
  ensure(text.length < 2 * 1024 * 1024)
  const c = z
    .strictObject({
      active: z.unknown(),
      custom: z.array(z.unknown()).max(48),
      drafts: z.array(z.unknown()).max(54),
      bindings: shortcuts,
    })
    .parse(JSON.parse(text))
  const custom = c.custom.map(validate),
    drafts = c.drafts.map(validate),
    active = validate(c.active)
  const ids = new Set<string>(presets)
  for (const w of custom) {
    ensure(w.type === 'custom' && !ids.has(w.id))
    ids.add(w.id)
  }
  ensure(
    ids.has(active.id) &&
      drafts.every((w) => ids.has(w.id)) &&
      new Set(drafts.map((w) => w.id)).size === drafts.length,
  )
  return { custom, drafts, active, bindings: c.bindings }
}
export function recover(storage: Pick<Storage, 'getItem'>) {
  let warning = false
  for (const key of [storageKey, storageKey + '.previous']) {
    try {
      const text = storage.getItem(key)
      if (text) return { data: readCollection(text), warning }
    } catch {
      warning = true
    }
  }
  return { data: baseline(), warning }
}
export const findLayout = (c: Collection, id: string) =>
  c.custom.find((l) => l.id === id) ??
  preset(presets.includes(id as Preset) ? (id as Preset) : 'essentials')
function remember(c: Collection) {
  return [...c.drafts.filter((w) => w.id !== c.active.id), c.active]
}
export function switchLayout(c: Collection, id: string, reset = false) {
  const drafts = remember(c)
  const next = (!reset && drafts.find((l) => l.id === id)) || findLayout(c, id)
  return { ...c, drafts: drafts.filter((w) => w.id !== next.id), active: structuredClone(next) }
}
export function customLayout(
  c: Collection,
  name: string,
  action: 'new' | 'rename' | 'save',
  source = c.active,
) {
  name = nameRule.parse(name)
  const old = action === 'new' ? undefined : c.custom.find((l) => l.id === source.id)
  ensure(action === 'new' || old)
  ensure(
    !c.custom.some((l) => l.id !== old?.id && l.name.toLowerCase() === name.toLowerCase()) &&
      (old || c.custom.length < 48),
  )
  const now = Date.now()
  const active = validate({
    ...source,
    id: old?.id ?? newId(),
    type: 'custom',
    name,
    createdAt: old?.createdAt ?? now,
    modifiedAt: now,
  })
  const saved = old && action === 'rename' ? { ...old, name, modifiedAt: now } : active
  return {
    ...c,
    drafts: remember(c).filter((w) => w.id !== active.id),
    active,
    custom: [...c.custom.filter((w) => w.id !== active.id), saved],
  }
}
export function removeWorkspace(c: Collection, id: string) {
  ensure(c.custom.some((w) => w.id === id))
  const next = c.active.id === id ? switchLayout(c, 'essentials', true) : c
  return {
    ...next,
    custom: next.custom.filter((w) => w.id !== id),
    drafts: next.drafts.filter((w) => w.id !== id),
  }
}
