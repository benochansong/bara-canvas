import { z } from 'zod'
import type { Layer } from './model'
import { LayerTree, requireLayer } from './tree'
export const clipSchema = z.strictObject({
  base: z.uuid(),
  revision: z.int().positive(),
  version: z.literal(1),
})
export type ClipRef = z.infer<typeof clipSchema>
export type ClipMode =
  | 'originalContent'
  | 'clippedResult'
  | 'fullChain'
  | 'alphaPreview'
  | 'baseBounds'
  | 'withBase'
  | 'cxCompare'
  | 'cxOverlay'
  | 'cxOutside'
  | 'cxVectorView'
export const clippable = (l: Layer) => l.composition !== 'passThrough' || l.type === 'group'
const providesShape = (l: Layer) => clippable(l) && l.type !== 'adjustment'
export function baseBelow(tree: LayerTree, l: Layer) {
  const siblings = tree.list(l.parentId)
  const lower = siblings[siblings.indexOf(l) - 1]
  return lower?.clip ? tree.get(lower.clip.base) : lower
}
export class Chains {
  readonly byBase = new Map<string, Layer[]>()
  constructor(readonly tree: LayerTree) {
    for (const list of tree.children.values()) {
      let base: Layer | undefined
      for (const l of list) {
        if (!l.clip) {
          base = l
          continue
        }
        requireLayer(
          base && l.clip.base === base.id && clippable(l) && providesShape(base),
          'badClip',
        )
        const items = this.byBase.get(base.id) ?? []
        items.push(l)
        this.byBase.set(base.id, items)
      }
    }
  }
  chain(l: Layer) {
    const base = l.clip ? this.tree.get(l.clip.base) : l
    return [base, ...(this.byBase.get(base.id) ?? [])]
  }
}
// Documents replace layer records on edit. Cache only the immutable partition,
// never the backdrop or the colours used by Pass Through.
type Span = { base: Layer; items: Layer[]; start: number }
const layouts = new WeakMap<Layer[], { snapshot: Layer[]; children: Map<string | null, Layer[]> }>()
const spans = new WeakMap<Layer[], Span[]>()
export function siblingIndex(layers: Layer[]) {
  const hit = layouts.get(layers)
  if (hit && hit.snapshot.length === layers.length && layers.every((l, i) => hit.snapshot[i] === l))
    return hit.children
  const children = new Map<string | null, Layer[]>()
  for (const l of layers) {
    const list = children.get(l.parentId) ?? []
    list.push(l)
    children.set(l.parentId, list)
  }
  layouts.set(layers, { snapshot: layers.slice(), children })
  return children
}
export function resolveStacks(list: Layer[]) {
  const hit = spans.get(list)
  if (hit) return hit
  const result: Span[] = []
  for (const [start, l] of list.entries()) {
    if (!l.clip) result.push({ base: l, items: [], start })
    else {
      const span = result.at(-1)
      requireLayer(span && span.base.id === l.clip.base, 'badClip')
      span.items.push(l)
    }
  }
  spans.set(list, result)
  return result
}
export function setClip(l: Layer, base?: string): Layer {
  if (l.clip?.base === base) return l
  return {
    ...l,
    clip: base ? { base, version: 1, revision: (l.clip?.revision ?? 0) + 1 } : undefined,
    modifiedAt: Date.now(),
    thumbnailRevision: l.thumbnailRevision + 1,
  }
}
// Never adopt an unrelated lower sibling after deleting a base. Only an explicitly moved clip may retarget.
export function reconcileClips(layers: Layer[], moving?: Set<string>) {
  if (!layers.some((l) => l.clip)) return layers
  const tree = new LayerTree(layers),
    bases = new Map<string | null, Layer>()
  return layers.map((l) => {
    const base = bases.get(l.parentId)
    let next = l
    if (l.clip && base?.id !== l.clip.base) {
      requireLayer(tree.allowed(l), 'protectedLayer')
      next = setClip(l, moving?.has(l.id) && base && providesShape(base) ? base.id : undefined)
    }
    if (!next.clip) bases.set(next.parentId, next)
    return next
  })
}
export type ClipEdit = 'createClip' | 'releaseClip' | 'releaseChain'
export function editClips(tree: LayerTree, ids: string[], op: ClipEdit) {
  const chains = new Chains(tree),
    targets = tree.roots(ids)
  requireLayer(targets.length, 'badClip')
  const selected = new Set(
    op === 'releaseChain' ? targets.flatMap((l) => chains.chain(l).slice(1)) : targets,
  )
  const bases = new Map<string | null, Layer>()
  const layers = tree.layers.map((l) => {
    let base = bases.get(l.parentId)
    const creating = op === 'createClip',
      selectedHere = selected.has(l)
    let next = l
    if (selectedHere && creating) {
      requireLayer(base && providesShape(base) && clippable(l), 'badClip')
      next = setClip(l, base.id)
    } else if (selectedHere && !creating) next = setClip(l)
    else if (l.clip && base?.id !== l.clip.base) {
      requireLayer(base && providesShape(base), 'badClip')
      next = setClip(l, base.id)
    }
    if (next !== l) requireLayer(tree.allowed(l), 'protectedLayer')
    if (!next.clip) {
      base = next
      bases.set(l.parentId, base)
    }
    return next
  })
  new Chains(new LayerTree(layers))
  return layers.every((l, i) => l === tree.layers[i]) ? tree.layers : layers
}
export function clipImpact(before: Layer[], after: Layer[]) {
  const next = new Map(after.map((l) => [l.id, l]))
  let released = 0,
    changed = 0
  for (const l of before) {
    const n = next.get(l.id)
    if (!l.clip || !n) continue
    if (!n.clip) released++
    else if (n.clip.base !== l.clip.base) changed++
  }
  return { released, changed }
}

// Build a self-contained branch for preview and selected export.
export function clipSelection(tree: LayerTree, ids: string[], mode: ClipMode) {
  const chains = new Chains(tree),
    roots = tree.roots(ids)
  if (
    mode === 'cxOverlay' ||
    mode === 'cxCompare' ||
    mode === 'cxOutside' ||
    mode === 'cxVectorView'
  ) {
    const id = mode === 'cxVectorView' ? roots[0]?.id : roots[0] && chains.chain(roots[0])[0]?.id
    return {
      layers: tree.layers.map((l) => (l.id === id ? { ...l, clipView: mode } : l)),
      selected: new Set(roots),
    }
  }
  const selected = new Set(roots.flatMap((l) => tree.branch(l)))
  if (mode === 'alphaPreview' && roots.length === 1) {
    const base = chains.chain(roots[0]!)[0]!
    const path = new Set(tree.ancestors(base)),
      branch = new Set(tree.branch(base))
    const layers = tree.layers
      .filter((l) => branch.has(l) || path.has(l))
      .map((l): Layer => {
        if (l === base) return { ...l, visible: true, clipView: 'alphaPreview' }
        if (path.has(l))
          return {
            ...l,
            visible: true,
            opacity: 1,
            fillOpacity: 1,
            blendMode: 'normal',
            effects: undefined,
            clip: undefined,
          }
        return l
      })
    return { layers, selected: branch }
  }
  const parents = new Set([...selected].flatMap((l) => tree.ancestors(l)))
  const masks = new Map<string, ClipMode>()
  const exposed = new Set<string>()
  for (const l of [...roots, ...parents]) {
    if (mode === 'originalContent') {
      exposed.add(l.id)
      continue
    }
    const chain = chains.chain(l),
      base = chain[0]!
    if (chain.length === 1) continue
    if (mode === 'fullChain' || mode === 'baseBounds')
      for (const n of chain) for (const v of tree.branch(n)) selected.add(v)
    if (!selected.has(base) && l.clip) {
      for (const v of tree.branch(base)) selected.add(v)
      if (mode === 'clippedResult') masks.set(base.id, mode)
    }
    if (mode === 'alphaPreview' || mode === 'baseBounds') masks.set(base.id, mode)
  }
  const layers = tree.layers
    .filter((l) => selected.has(l) || parents.has(l))
    .map((l) => {
      if (exposed.has(l.id) && l.clip) return { ...l, clip: undefined }
      const clipView = masks.get(l.id)
      return clipView ? { ...l, clipView } : l
    })
  const idsInSelection = new Set([...selected].map((l) => l.id))
  return { layers, selected: new Set(layers.filter((l) => idsInSelection.has(l.id))) }
}
