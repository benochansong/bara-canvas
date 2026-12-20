import type { Layer } from '../layer/model'
import type { Timeline } from './timeline'
import { resources, imageIds } from '../../services/resources'
export type Limits = { steps: number; bytes: number }
export const MiB = 1024 ** 2
export const defaults: Limits = { steps: 100, bytes: 256 * MiB }
export function usage(t: Timeline) {
  const live = imageIds(t.doc)
  const binaries = new Set<Blob>()
  let held = 0
  function include(layers: Layer[]) {
    for (const l of layers)
      if (l.smart) {
        const a = l.smart.asset
        for (const b of [a.content, a.source])
          if (b && !binaries.has(b)) {
            binaries.add(b)
            held += b.size
          }
      }
  }
  include(t.doc.layers)
  held = 0
  const refs = new Map<string, number>()
  const add = (id: string) => refs.set(id, (refs.get(id) ?? 0) + 1)
  for (const id of live) add(id)
  let snapshots = 0,
    metadata = 0
  for (const s of t.snapshots) {
    snapshots += s.cost
    include(s.doc.layers)
    for (const id of imageIds(s.doc)) add(id)
  }
  for (const step of [...t.past, ...t.future]) {
    metadata += step.cost
    include(step.command.before.layers)
    include(step.command.after.layers)
    for (const id of step.command.resources) add(id)
  }
  let retained = held,
    shared = 0
  for (const [id, count] of refs) {
    if (!live.has(id)) retained += resources.sizeOf(id)
    if (count > 1 || resources.shared(id)) shared++
  }
  return {
    metadata,
    snapshots,
    retained,
    shared,
    ids: refs.size,
    bytes: retained + metadata + snapshots,
  }
}
export function trimHistory<T extends Timeline>(t: T, limits = t.limits, protectLatest = false): T {
  const next = { ...t, limits, past: t.past.slice(), future: t.future.slice(), overBudget: false }
  const remove = () => {
    if (next.past.length) {
      next.baseId = next.past.shift()!.afterId
    } else next.future.shift()
    next.cleanups++
  }
  while (next.past.length + next.future.length > limits.steps) remove()
  let bytes = usage(next).bytes
  if (bytes > limits.bytes && protectLatest && next.past.length) {
    const recent = usage({ ...next, past: next.past.slice(-1), future: [] }).bytes
    if (recent > limits.bytes) return { ...next, overBudget: true }
  }
  while (bytes > limits.bytes && (next.past.length || next.future.length)) {
    if (!next.past.length && !next.future.length) break
    if (usage({ ...next, past: [], future: [] }).bytes > limits.bytes) break
    remove()
    bytes = usage(next).bytes
  }
  return { ...next, overBudget: bytes > limits.bytes }
}
