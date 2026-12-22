import { copyStack } from '../../engines/filters/model'
import { duplicateVector } from '../../engines/vector/model'
import { messages } from '../../i18n'
import { copyStyle } from '../../engines/styles/model'
import { copyLinks, trimLinks } from './links'
import { setClip, reconcileClips, Chains } from './clipping'
import { cloneEffects } from './effects'
import type { RasterDocument } from '../document/model'
import { layerDefaults, type Layer, type Lock } from './model'
import { modes } from './blend'
import { LayerTree, requireLayer } from './tree'

export type Attributes = Partial<
  Pick<Layer, 'name' | 'visible' | 'label' | 'opacity' | 'fillOpacity' | 'blendMode'>
>
export type Destination = 'above' | 'below' | 'inside'
export type Move = 'moveUp' | 'moveDown' | 'front' | 'back'
export type Merge = 'mergeDown' | 'mergeSelected' | 'mergeVisible' | 'flatten' | 'mergedCopy'
export type Edit =
  | { kind: 'newLayer' | 'newGroup'; values?: Attributes }
  | { kind: 'insert'; layer: Layer }
  | { kind: 'attributes'; values: Attributes; includeChildren?: boolean }
  | { kind: 'lock'; key: Lock; value: boolean }
  | { kind: 'duplicateLayer' | 'deleteLayer' | 'groupLayers' | 'ungroup' | Move }
  | {
      kind: 'drop'
      target: string
      where: Destination
      copy?: boolean
      solo?: boolean
      attach?: boolean
      detach?: boolean
    }
export interface Stack {
  links?: RasterDocument['links']
  layers: Layer[]
  activeLayerId: string
  selected: string[]
}
export type StackCommand = {
  key: 'stack'
  action: Edit['kind'] | Merge | keyof Attributes | Lock | 'replacePixels'
  before: Stack
  after: Stack
}
export function numbered(layers: Layer[], group = false) {
  const names = new Set(layers.map((l) => l.name))
  const base = group ? 'Group ' : 'Layer '
  let i = 1
  while (names.has(base + i)) i++
  return base + i
}
export function stackCommand(
  doc: RasterDocument,
  selected: string[],
  layers: Layer[],
  next: string[],
  action: StackCommand['action'],
  activeId?: string,
): StackCommand | undefined {
  layers = reconcileClips(layers)
  const tree = new LayerTree(layers)
  new Chains(tree)
  for (const id of next) tree.get(id)
  if (doc.layers.length === layers.length && layers.every((l, i) => l === doc.layers[i])) return
  const activeLayerId = activeId ?? next.at(-1) ?? layers.at(-1)!.id
  tree.get(activeLayerId)
  return {
    key: 'stack',
    action,
    before: { links: doc.links, layers: doc.layers, activeLayerId: doc.activeLayerId, selected },
    after: {
      links: trimLinks(doc.links, (id) => tree.byId.has(id)),
      layers,
      activeLayerId,
      selected: next,
    },
  }
}
function attributes(l: Layer, v: Attributes): Layer {
  const patch = { ...v }
  if (patch.name !== undefined) {
    patch.name = patch.name.trim()
    requireLayer(patch.name && patch.name.length <= 255)
  }
  if (patch.opacity !== undefined) requireLayer(patch.opacity >= 0 && patch.opacity <= 1)
  if (patch.fillOpacity !== undefined)
    requireLayer(patch.fillOpacity >= 0 && patch.fillOpacity <= 1)
  if (l.composition === 'passThrough')
    requireLayer((patch.blendMode ?? 'normal') === 'normal', 'passLimit')
  if (patch.blendMode !== undefined) requireLayer(modes.includes(patch.blendMode))
  const keys = Object.keys(patch) as (keyof Attributes)[]
  if (keys.every((k) => patch[k] === l[k])) return l
  return {
    ...l,
    ...patch,
    modifiedAt: Date.now(),
    thumbnailRevision:
      l.thumbnailRevision +
      (patch.opacity !== undefined || patch.fillOpacity !== undefined ? 1 : 0),
  }
}
export function plan(
  doc: RasterDocument,
  selected: string[],
  edit: Edit,
  ids = selected,
  previewOnly = false,
): StackCommand | undefined {
  const tree = new LayerTree(doc.layers),
    active = tree.get(doc.activeLayerId),
    roots = tree.roots(ids)
  if (
    edit.kind === 'attributes' &&
    edit.values.visible === true &&
    edit.includeChildren &&
    ids.length === doc.layers.length
  )
    roots.splice(0, roots.length, ...doc.layers)
  const ordering = ['moveUp', 'moveDown', 'back', 'front', 'drop'].includes(edit.kind)
  if (ordering && !(edit.kind === 'drop' && edit.solo)) {
    const chains = new Chains(tree)
    const expanded = tree.roots(
      roots.flatMap((l) => [l, ...(chains.byBase.get(l.id) ?? [])].map((v) => v.id)),
    )
    roots.splice(0, roots.length, ...expanded)
  }
  if (edit.kind === 'drop' && edit.copy) {
    const copy = plan(
      doc,
      selected,
      { kind: 'duplicateLayer' },
      roots.map((l) => l.id),
      previewOnly,
    )
    requireLayer(copy, 'badClip')
    const next = plan({ ...doc, ...copy.after }, copy.after.selected, { ...edit, copy: false })
    return { ...copy, after: next?.after ?? copy.after }
  }
  const chosen = new Set(roots)
  const complete = (
    layers: Layer[],
    next = selected,
    action: StackCommand['action'] = edit.kind,
    focus?: string,
  ) => stackCommand(doc, selected, layers, next, action, focus)
  const guard = (l: Layer, kind: Parameters<LayerTree['allowed']>[1] = 'edit') =>
    requireLayer(tree.allowed(l, kind), 'protectedLayer')
  const fresh = (group = false): Layer => ({
    ...layerDefaults(numbered(doc.layers, group), doc.width, doc.height),
    type: group ? 'group' : 'raster',
    resourceId: null,
  })
  const now = Date.now()
  if (edit.kind === 'newLayer' || edit.kind === 'newGroup' || edit.kind === 'insert') {
    const group = active.type === 'group'
    if (group) guard(active)
    else if (active.parentId) guard(tree.get(active.parentId))
    const l =
      edit.kind === 'insert'
        ? edit.layer
        : attributes(fresh(edit.kind === 'newGroup'), edit.values ?? {})
    const item = { ...l, parentId: group ? active.id : active.parentId }
    const layers = doc.layers.slice()
    const anchor = group ? active : new Chains(tree).chain(active).at(-1)!
    layers.splice(layers.indexOf(anchor) + (group ? 0 : 1), 0, item)
    return complete(layers, [l.id])
  }
  requireLayer(roots.length)
  if (edit.kind === 'attributes' || edit.kind === 'lock') {
    const layers = doc.layers.map((l) => {
      if (!chosen.has(l)) return l
      if (edit.kind === 'lock') {
        guard(l, edit.key === 'locked' ? 'lock' : 'edit')
        return l[edit.key] === edit.value ? l : { ...l, [edit.key]: edit.value, modifiedAt: now }
      }
      if (Object.keys(edit.values).some((k) => k !== 'visible')) guard(l)
      return attributes(l, edit.values)
    })
    return complete(
      layers,
      selected,
      edit.kind === 'lock' ? edit.key : (Object.keys(edit.values)[0] as keyof Attributes),
      active.id,
    )
  }
  const moving = roots.flatMap((l) => tree.branch(l))
  const remove = new Set(moving)
  const kept = doc.layers.filter((l) => !remove.has(l))
  if (edit.kind === 'duplicateLayer') {
    const names = new Set(doc.layers.map((l) => l.name))
    const next: string[] = [],
      layers: Layer[] = [],
      copies = new Map(moving.map((l) => [l.id, crypto.randomUUID()])),
      chains = new Chains(tree),
      blocks = new Map<Layer, Layer[]>()
    for (const l of doc.layers) {
      if (!chosen.has(l)) continue
      guard(l, 'lock')
      const base =
        l.name.replace(/ (copy|복사본)( \d+)?$/i, '').slice(0, 240) + ' ' + messages().copy
      let name = base,
        i = 2
      while (names.has(name)) name = base + ' ' + i++
      names.add(name)
      const anchor = chains.chain(l).at(-1)!,
        block = blocks.get(anchor) ?? []
      blocks.set(anchor, block)
      for (const item of tree.branch(l))
        block.push({
          ...item,
          ...(item.filterStack ? { filterStack: copyStack(item.filterStack) } : {}),
          ...(item.type === 'adjustment' ? { adjustment: structuredClone(item.adjustment) } : {}),
          ...(item.smart
            ? {
                smart: {
                  ...item.smart,
                  filters: item.smart.filters.map((f) => ({ ...f, id: crypto.randomUUID() })),
                },
              }
            : {}),
          ...(item.vectorMask ? { vectorMask: duplicateVector(item.vectorMask) } : {}),
          ...(item.pasteMask
            ? {
                pasteMask: {
                  ...item.pasteMask,
                  id: crypto.randomUUID(),
                  ...(!previewOnly && item.pasteMask.pixels
                    ? {
                        pixels: {
                          ...structuredClone(item.pasteMask.pixels),
                          id: crypto.randomUUID(),
                        },
                      }
                    : {}),
                },
              }
            : {}),
          ...(item.style ? { style: copyStyle(item.style) } : {}),
          ...(item.effects ? { effects: cloneEffects(item.effects) } : {}),
          name: item === l ? name : item.name,
          clip: item.clip
            ? { ...item.clip, base: copies.get(item.clip.base) ?? item.clip.base }
            : undefined,
          id: copies.get(item.id)!,
          parentId: item === l ? l.parentId : copies.get(item.parentId!)!,
          createdAt: now,
          modifiedAt: now,
        })
      next.push(copies.get(l.id)!)
    }
    for (const l of doc.layers) {
      layers.push(l)
      layers.push(...(blocks.get(l) ?? []))
    }
    const result = complete(layers, next)
    if (result) result.after.links = copyLinks(doc.links, copies)
    return result
  }
  for (const l of moving) guard(l, edit.kind === 'deleteLayer' ? 'edit' : 'position')
  if (edit.kind === 'deleteLayer') {
    if (!kept.length) kept.push(fresh())
    const i = doc.layers.indexOf(roots.at(-1)!)
    const neighbor =
      doc.layers
        .slice(0, i)
        .reverse()
        .find((l) => !remove.has(l)) ?? kept[0]!
    return complete(kept, [neighbor.id])
  }
  if (edit.kind === 'ungroup') {
    requireLayer(roots.every((l) => l.type === 'group'))
    const next: string[] = []
    const layers = doc.layers
      .filter((l) => !chosen.has(l))
      .map((l) => {
        const p = l.parentId && tree.get(l.parentId)
        if (!p || !chosen.has(p)) return l
        next.push(l.id)
        return { ...l, parentId: p.parentId, modifiedAt: now }
      })
    if (!layers.length) layers.push(fresh())
    return complete(layers, next.length ? next : [layers.at(-1)!.id])
  }
  if (edit.kind === 'drop') {
    const target = tree.get(edit.target)
    requireLayer(!remove.has(target))
    const inside = edit.where === 'inside'
    requireLayer(!inside || target.type === 'group')
    const parentId = inside ? target.id : target.parentId
    if (parentId) guard(tree.get(parentId))
    const index =
      edit.where === 'below'
        ? kept.indexOf(tree.branch(target)[0]!)
        : kept.indexOf(target) + (inside ? 0 : 1)
    requireLayer(index >= 0)
    const below = kept
      .slice(0, index)
      .reverse()
      .find((l) => l.parentId === parentId)
    const upper = kept.slice(index).find((l) => l.parentId === parentId)
    const attach = !edit.detach && (edit.attach || (upper?.clip && !edit.solo))
    if (edit.attach) requireLayer(below, 'badClip')
    const destination = below?.clip?.base ?? below?.id
    const isStack = roots.some((l) => l.clip && chosen.has(tree.get(l.clip.base)))
    requireLayer(!isStack || !attach, 'badClip')
    kept.splice(
      index,
      0,
      ...moving.map((l) => {
        if (!chosen.has(l)) return l
        const next = l.parentId === parentId ? l : { ...l, parentId, modifiedAt: now }
        return edit.detach && !isStack ? setClip(next) : attach ? setClip(next, destination) : next
      }),
    )
    return complete(
      reconcileClips(kept, new Set(roots.map((l) => l.id))),
      selected,
      edit.kind,
      active.id,
    )
  }
  const parent = roots[0]!.parentId,
    siblings = tree.list(parent)
  requireLayer(
    roots.every((l) => l.parentId === parent),
    'sameParent',
  )
  if (edit.kind === 'groupLayers') {
    const group = { ...fresh(true), parentId: parent }
    const end = doc.layers.indexOf(roots.at(-1)!)
    const index = kept.filter((l) => doc.layers.indexOf(l) < end).length
    kept.splice(
      index,
      0,
      ...moving.map((l) => (chosen.has(l) ? { ...l, parentId: group.id, modifiedAt: now } : l)),
      group,
    )
    return complete(kept, [group.id])
  }
  const sorted = siblings.slice()
  const up = edit.kind === 'front' || edit.kind === 'moveUp'
  if (edit.kind === 'front' || edit.kind === 'back') {
    const rest = sorted.filter((l) => !chosen.has(l))
    sorted.splice(0, sorted.length, ...(up ? [...rest, ...roots] : [...roots, ...rest]))
  } else {
    // Cross an adjacent stack atomically when moving a base or a plain row.
    if (roots.every((l) => !l.clip || chosen.has(tree.get(l.clip.base)))) {
      const units: Layer[][] = []
      for (const l of sorted)
        if (l.clip) units.at(-1)!.push(l)
        else units.push([l])
      if (up) units.reverse()
      for (let i = 1; i < units.length; i++) {
        const a = units[i - 1]!,
          b = units[i]!
        if (!chosen.has(a[0]!) && chosen.has(b[0]!)) {
          units[i - 1] = b
          units[i] = a
        }
      }
      if (up) units.reverse()
      sorted.splice(0, sorted.length, ...units.flat())
    } else {
      if (up) sorted.reverse()
      for (let i = 1; i < sorted.length; i++) {
        const a = sorted[i - 1]!,
          b = sorted[i]!
        if (!chosen.has(a) && chosen.has(b)) {
          sorted[i - 1] = b
          sorted[i] = a
        }
      }
      if (up) sorted.reverse()
    }
  }
  const result = doc.layers.slice(),
    block = sorted.flatMap((l) => tree.branch(l))
  result.splice(result.indexOf(tree.branch(siblings[0]!)[0]!), block.length, ...block)
  return complete(reconcileClips(result, new Set(ids)), selected, edit.kind, active.id)
}
