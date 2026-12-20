import { MAX_NODES, type Layer } from './model'

export function requireLayer(ok: unknown, error = 'layerError'): asserts ok {
  if (!ok) throw new Error(error)
}
export const MAX_DEPTH = 16

// The persisted array is canonical postorder. These indexes are derived, never serialized.
export class LayerTree {
  readonly byId = new Map<string, Layer>()
  readonly children = new Map<string | null, Layer[]>()
  constructor(readonly layers: Layer[]) {
    requireLayer(layers.length && layers.length <= MAX_NODES, 'tooLarge')
    for (const l of layers) {
      requireLayer(!this.byId.has(l.id))
      this.byId.set(l.id, l)
      const siblings = this.children.get(l.parentId) ?? []
      siblings.push(l)
      this.children.set(l.parentId, siblings)
    }
    let i = 0
    const walk = (id: string | null, depth: number) => {
      requireLayer(depth <= MAX_DEPTH)
      for (const l of this.list(id)) {
        if (l.type === 'group') walk(l.id, depth + 1)
        requireLayer(layers[i++] === l)
      }
    }
    walk(null, 0)
    requireLayer(i === layers.length)
  }
  list(id: string | null) {
    return this.children.get(id) ?? []
  }
  get(id: string) {
    const l = this.byId.get(id)
    requireLayer(l)
    return l
  }
  ancestors(l: Layer) {
    const result: Layer[] = []
    while (l.parentId) {
      l = this.get(l.parentId)
      result.push(l)
    }
    return result
  }
  branch(l: Layer): Layer[] {
    return [...this.list(l.id).flatMap((x) => this.branch(x)), l]
  }
  roots(ids: string[]) {
    const set = new Set(ids)
    for (const id of set) this.get(id)
    return this.layers.filter((l) => set.has(l.id) && !this.ancestors(l).some((p) => set.has(p.id)))
  }
  visible(l: Layer) {
    return l.visible && this.ancestors(l).every((p) => p.visible)
  }
  allowed(
    l: Layer,
    kind:
      | 'lock'
      | 'edit'
      | 'position'
      | 'pixels'
      | 'alpha'
      | 'merge'
      | 'transform'
      | 'effects' = 'edit',
  ) {
    return [l, ...this.ancestors(l)].every((p) => {
      if (p.locked && !(kind === 'lock' && p === l)) return false
      if ((kind === 'effects' || kind === 'merge') && p.effectLock) return false
      if ((kind === 'transform' || kind === 'merge') && p.transformLock) return false
      if ((kind === 'position' || kind === 'merge') && p.positionLock) return false
      if ((kind === 'pixels' || kind === 'alpha' || kind === 'merge') && p.pixelLock) return false
      return !((kind === 'alpha' || kind === 'merge') && p.alphaLock)
    })
  }
}
export function rangeSelection(
  ids: string[],
  order: string[],
  anchor: string,
  id: string,
  add = false,
  range = false,
) {
  const a = order.indexOf(anchor),
    b = order.indexOf(id)
  if (b < 0) return ids
  if (range && a >= 0)
    return Array.from(
      new Set([...(add ? ids : []), ...order.slice(Math.min(a, b), Math.max(a, b) + 1)]),
    )
  if (!add) return [id]
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}
export function soloLayers(tree: LayerTree, id: string) {
  const target = tree.get(id)
  const path = new Set([...tree.ancestors(target), target])
  const children = new Set(tree.branch(target))
  return tree.layers.map((l) => ({ ...l, visible: path.has(l) || (children.has(l) && l.visible) }))
}
