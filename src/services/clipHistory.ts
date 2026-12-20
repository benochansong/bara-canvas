import { create } from 'zustand'
import { type Fragment } from '../engines/clipboard/transfer'
import { resources, imageIds } from './resources'
import { uniqueAssets } from '../engines/smart/model'
import { MiB } from '../engines/file/project/limits'
export type Entry = {
  id: string
  version: 1
  time: number
  used: number
  favorite: boolean
  preview: Blob
  part: Fragment
  bytes: number
} & ({ kind: 'layers' } | { kind: 'clipPixels' } | { kind: 'smartObject' } | { kind: 'group' })
type History = { entries: Entry[]; limit: number; budget: number }
export const useClipboard = create<History>(() => ({ entries: [], limit: 20, budget: 256 }))
const pins = new Map<string, () => void>()
export function memory(entries: Entry[]) {
  const ids = new Set<string>(),
    blobs = new Set<Blob>()
  let total = 0
  for (const { part, preview } of entries) {
    for (const id of imageIds(part.doc)) ids.add(id)
    for (const a of uniqueAssets(part.doc.layers)) {
      blobs.add(a.content)
      if (a.source) blobs.add(a.source)
    }
    total += preview.size + part.doc.layers.length * 512
  }
  for (const id of ids) total += resources.sizeOf(id)
  for (const b of blobs) total += b.size
  return total
}
export function updateHistory(change: Partial<History>) {
  const s = { ...useClipboard.getState(), ...change }
  s.limit = Math.max(5, Math.min(100, Math.round(s.limit) || 20))
  s.budget = Math.max(16, Math.min(512, Math.round(s.budget) || 256))
  const kept = s.entries.slice()
  while (kept.length > 1 && (kept.length > s.limit || memory(kept) > s.budget * MiB)) {
    const victim = kept
      .slice(1)
      .sort((a, b) => Number(a.favorite) - Number(b.favorite) || a.used - b.used)[0]!
    kept.splice(kept.indexOf(victim), 1)
  }
  for (const [id, free] of pins)
    if (!kept.some((v) => v.id === id)) {
      free()
      pins.delete(id)
    }
  useClipboard.setState({ ...s, entries: kept })
}
export function rememberClip(part: Fragment, preview: Blob, pixels = false) {
  const last = part.doc.layers.at(-1)!,
    time = Date.now()
  const entry: Entry = {
    version: 1,
    id: crypto.randomUUID(),
    time,
    used: time,
    part,
    preview,
    bytes: 0,
    favorite: false,
    kind: pixels
      ? 'clipPixels'
      : last.smart
        ? 'smartObject'
        : last.type === 'group'
          ? 'group'
          : 'layers',
  }
  entry.bytes = memory([entry])
  pins.set(entry.id, resources.pin(part.doc))
  updateHistory({ entries: [entry, ...useClipboard.getState().entries] })
  return entry
}
export const marker = (id: string) => 'BARA-CANVAS/1/' + id
export function match(text: string) {
  return useClipboard.getState().entries.find((e) => text === marker(e.id))
}
export async function writeSystem(entry: Entry, png: Blob) {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': png,
        'text/plain': new Blob([marker(entry.id)], { type: 'text/plain' }),
      }),
    ])
    return true
  } catch {
    return false
  }
}
export type Incoming = { entry: Entry; file?: never } | { entry?: never; file: File }
export function incoming(data: DataTransfer): Incoming | undefined {
  const entry = match(data.getData('text/plain'))
  if (entry) return { entry }
  const file = Array.from(data.files).find((f) => /^image\/(png|jpeg|webp|bmp)$/.test(f.type))
  if (file) return { file }
}
export async function readSystem(): Promise<Incoming | undefined> {
  try {
    const items = await navigator.clipboard.read()
    for (const item of items)
      if (item.types.includes('text/plain')) {
        const text = await item.getType('text/plain')
        const entry = text.size < 120 && match(await text.text())
        if (entry) return { entry }
      }
    for (const item of items) {
      const type = item.types.find((t) => /^image\/(png|jpeg|webp|bmp)$/.test(t))
      if (type)
        return {
          file: new File([await item.getType(type)], 'Clipboard.' + type.split('/')[1], { type }),
        }
    }
  } catch {
    /* The user can pick an internal history entry. */
  }
}
