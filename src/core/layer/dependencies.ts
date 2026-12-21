import { Chains } from './clipping'
import { linkIndex, type Link } from './links'
import { LayerTree, requireLayer } from './tree'
type Kind = 'children' | 'source' | 'effect' | 'clip' | 'mask' | 'smart' | 'link'
type Edge = { from: string; to: string; kind: Kind }
export class Dependencies {
  private outgoing = new Map<string, Edge[]>()
  private incoming = new Map<string, Edge[]>()
  private nodes = new Set<string>()
  constructor(
    readonly tree: LayerTree,
    links?: Link[],
  ) {
    new Chains(tree)
    linkIndex(links, tree)
    for (const l of tree.layers) this.nodes.add(l.id)
    for (const l of tree.layers) {
      if (l.clip) this.register(l.id, l.clip.base, 'clip')
      if (l.parentId) this.register(l.parentId, l.id, 'children')
      if (l.pasteMask) this.external(l.id, l.pasteMask.id, 'mask')
      if (l.vectorMask) this.external(l.id, l.vectorMask.id, 'mask')
      if (l.smart) this.external(l.id, l.smart.asset.id, 'smart')
      if (l.resourceId) this.external(l.id, l.resourceId, 'source')
      for (const e of l.effects ?? []) this.external(l.id, e.id, 'effect')
    }
    for (const g of links ?? [])
      for (const id of g.ids)
        if (id !== g.reference) {
          this.register(id, g.reference, 'link')
          this.register(g.reference, id, 'link')
        }
  }
  external(layer: string, id: string, kind: 'source' | 'effect' | 'mask' | 'smart') {
    requireLayer(id)
    const key = kind + ':' + id
    this.nodes.add(key)
    this.register(layer, key, kind)
  }
  dependencies(id: string) {
    return [...(this.outgoing.get(id) ?? [])]
  }
  dependents(id: string) {
    return [...(this.incoming.get(id) ?? [])]
  }
  cycles() {
    let count = 0
    const path = new Set<string>(),
      seen = new Set<string>()
    const visit = (id: string) => {
      if (path.has(id)) {
        count++
        return
      }
      if (seen.has(id)) return
      seen.add(id)
      path.add(id)
      for (const e of this.dependencies(id)) if (e.kind !== 'link') visit(e.to)
      path.delete(id)
    }
    for (const id of this.nodes) visit(id)
    return count
  }
  invalidate(id: string) {
    const set = new Set([id])
    for (const key of set)
      for (const e of this.dependents(key)) if (e.kind !== 'link') set.add(e.from)
    return set
  }
  register(from: string, to: string, kind: Kind) {
    requireLayer(this.nodes.has(from) && this.nodes.has(to) && from !== to, 'invalidDependency')
    if (kind === 'clip') {
      const a = this.tree.get(from),
        b = this.tree.get(to)
      requireLayer(
        a.parentId === b.parentId && this.tree.layers.indexOf(b) < this.tree.layers.indexOf(a),
        'invalidDependency',
      )
    }
    if (kind !== 'link') requireLayer(!this.invalidate(from).has(to), 'invalidDependency')
    const list = this.dependencies(from)
    if (list.some((e) => e.to === to && e.kind === kind)) return
    const edge = { from, to, kind }
    this.outgoing.set(from, [...list, edge])
    this.incoming.set(to, [...this.dependents(to), edge])
  }
  remove(from: string, to: string, kind: Kind) {
    this.outgoing.set(
      from,
      this.dependencies(from).filter((e) => e.to !== to || e.kind !== kind),
    )
    this.incoming.set(
      to,
      this.dependents(to).filter((e) => e.from !== from || e.kind !== kind),
    )
  }
}
