import { active } from '../engines/blend/settings'
import { Chains } from '../core/layer/clipping'
import { startWork, endWork } from './history'
import { layerEdit } from '../core/commands/layers'
import type { Tab } from '../stores/workspace'
import { current, useWorkspace } from '../stores/workspace'
import { LayerTree, requireLayer } from '../core/layer/tree'
import { layerDefaults, type Layer } from '../core/layer/model'
import { stackCommand, type Merge } from '../core/layer/operations'
import { composite } from '../engines/render/compositor'
import { resources, imageIds } from './resources'
import { MAX_DECODED } from '../engines/file/project/limits'

export function mergePlan(tab: Tab, kind: Merge) {
  const { doc, selected } = tab,
    tree = new LayerTree(doc.layers)
  const partial = kind === 'mergeDown' || kind === 'mergeSelected'
  let targets = tree.roots(selected)
  const retained: Layer[] = []
  let parentId: string | null = null,
    index: number
  if (partial) {
    requireLayer(targets.length, 'mergeUnsafe')
    parentId = targets[0]!.parentId
    const siblings = tree.list(parentId)
    let start = siblings.indexOf(targets[0]!)
    if (kind === 'mergeDown') {
      requireLayer(start > 0 && targets.length === 1, 'mergeUnsafe')
      targets = [siblings[--start]!, ...targets]
    }
    requireLayer(
      targets.length >= 2 &&
        targets.every(
          (l, i) =>
            !(
              l.type === 'adjustment' &&
              !l.clip &&
              (start > 0 || tree.ancestors(l).some((p) => p.composition === 'passThrough'))
            ) &&
            l.composition !== 'passThrough' &&
            l === siblings[start + i] &&
            tree.visible(l) &&
            (start === 0 || (l.blendMode === 'normal' && !active(l.blending))),
        ),
      'mergeUnsafe',
    )
    const chains = new Chains(tree)
    requireLayer(
      targets.every((l) => chains.chain(l).every((v) => targets.includes(v))),
      'partialClip',
    )
    const removed = new Set(targets.flatMap((l) => tree.branch(l)))
    requireLayer(
      [...removed].every((l) => l.visible),
      'mergeUnsafe',
    )
    index = doc.layers.indexOf(tree.branch(targets[0]!)[0]!)
    retained.push(...doc.layers.filter((l) => !removed.has(l)))
  } else {
    targets = tree.list(null)
    if (kind === 'mergedCopy') retained.push(...doc.layers)
    if (kind === 'mergeVisible') {
      requireLayer(
        !doc.layers.some(
          (l) => l.clip && (!tree.visible(l) || !tree.visible(tree.get(l.clip.base))),
        ),
        'partialClip',
      )
      requireLayer(
        targets.some((l) => l.visible),
        'mergeUnsafe',
      )
      const keep = new Set<Layer>()
      for (const l of doc.layers)
        if (!tree.visible(l)) {
          keep.add(l)
          for (const p of tree.ancestors(l)) keep.add(p)
        }
      retained.push(...doc.layers.filter((l) => keep.has(l)))
    }
    index = retained.length
  }
  const kept = new Set(retained)
  for (const l of doc.layers)
    if (!kept.has(l)) requireLayer(tree.allowed(l, 'merge'), 'protectedLayer')
  const layers = targets.flatMap((l) =>
    tree.branch(l).map((n) => (n === l ? { ...n, parentId: null } : n)),
  )
  return { layers, parentId, retained, index }
}
export async function merge(tab: Tab, kind: Merge) {
  const { layers, parentId, retained, index } = mergePlan(tab, kind)
  const { doc } = tab,
    { width, height } = doc
  const canvas = document.createElement('canvas')
  let id: string | undefined
  const operation = crypto.randomUUID()
  startWork(tab, operation)
  let success = false
  try {
    const remaining = { ...doc, layers: retained }
    requireLayer(
      imageIds(remaining).size < 64 &&
        resources.bytes(remaining) + width * height * 4 <= MAX_DECODED,
      'tooLarge',
    )
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    requireLayer(ctx, 'canvasError')
    composite(ctx, { ...doc, layers })
    requireLayer(!ctx.isContextLost?.(), 'canvasError')
    const bitmap = await createImageBitmap(canvas)
    id = resources.add(bitmap)
    const result: Layer = {
      ...layerDefaults('Merged', width, height),
      type: 'raster',
      resourceId: id,
      parentId,
    }
    retained.splice(index, 0, result)
    const command = stackCommand(doc, tab.selected, retained, [result.id], kind)
    const state = useWorkspace.getState()
    requireLayer(
      command &&
        current(state)?.stateId === tab.stateId &&
        state.record(tab.session, layerEdit(tab, command), operation),
    )
    id = undefined
    success = true
  } finally {
    endWork(tab, operation, success)
    if (id) resources.release(id)
    canvas.width = canvas.height = 0
  }
}
