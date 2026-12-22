import type { Layer } from '../../core/layer/model'
import { check } from '../file/project/limits'
import type { Binding } from './model'
export function masks(l: Layer) {
  const s = l.filterStack
  return [l.pasteMask, s?.mask, ...(s?.filters.map((f) => f.mask) ?? [])]
}
export function safe(layers: Layer[], owner: Layer, b: Binding) {
  if (b.mode === 'static') return true
  if (b.value.spatial !== 'none' && !b.value.spatial.startsWith('alpha:')) return false
  if (b.source === 'below') return !owner.parentId
  if (b.source.startsWith('alpha:')) return true
  const [kind, id] = b.source.split(':')
  const index = layers.findIndex((l) => l.id === id)
  return (
    (kind === 'layer' || kind === 'raw') &&
    index >= 0 &&
    index < layers.indexOf(owner) &&
    !layers[index]!.parentId &&
    layers[index]!.type !== 'adjustment' &&
    !layers[index]!.retouch &&
    !layers[index]!.localFilter
  )
}
// A strict ordering proves acyclicity without recursive rendering. Missing sources retain the snapshot.
export function checkGraph(layers: Layer[]) {
  for (const l of layers)
    for (const m of masks(l)) {
      const b = m?.luminosity
      if (!b || b.mode !== 'dynamic') continue
      if (/^(raw|layer):/.test(b.source) && !layers.some((x) => x.id === b.source.split(':')[1]))
        continue
      check(safe(layers, l, b), 'protectedLayer')
    }
}
