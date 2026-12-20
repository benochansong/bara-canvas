import type { Layer } from '../layer/model'
import type { RasterDocument } from '../document/model'

import type { BlendMode } from '../layer/blend'
export type LayerValue = string | boolean | number | { blendMode: BlendMode }
type Change<K extends 'name' | 'visible' | 'blendMode' | 'opacity'> = {
  key: K
  id: string
  before: Layer[K]
  after: Layer[K]
}
export type Command =
  | import('../layer/operations').StackCommand
  | Change<'name'>
  | Change<'visible'>
  | Change<'opacity'>
  | Change<'blendMode'>
  | { key: 'insert'; layer: Layer; previous: string }

export function layerCommand(layer: Layer, value: LayerValue): Command | undefined {
  if (typeof value === 'number') {
    if (
      !layer.locked &&
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 1 &&
      value !== layer.opacity
    )
      return { key: 'opacity', id: layer.id, before: layer.opacity, after: value }
    return
  }
  if (typeof value === 'object') {
    if (!layer.locked && value.blendMode !== layer.blendMode)
      return { key: 'blendMode', id: layer.id, before: layer.blendMode, after: value.blendMode }
    return
  }
  if (typeof value === 'boolean') {
    if (value !== layer.visible)
      return { key: 'visible', id: layer.id, before: layer.visible, after: value }
  } else if (value.trim() && value.trim() !== layer.name) {
    return { key: 'name', id: layer.id, before: layer.name, after: value.trim() }
  }
}

export function apply(
  doc: RasterDocument,
  command: Command,
  direction: 'before' | 'after',
  dirty: boolean,
): RasterDocument {
  let activeLayerId = doc.activeLayerId
  let layers: Layer[]
  if (command.key === 'stack') {
    layers = command[direction].layers
    activeLayerId = command[direction].activeLayerId
  } else if (command.key === 'insert') {
    const undo = direction === 'before'
    layers = undo
      ? doc.layers.filter((l) => l.id !== command.layer.id)
      : [...doc.layers, command.layer]
    activeLayerId = undo ? command.previous : command.layer.id
  } else {
    layers = doc.layers.map((layer) =>
      layer.id === command.id ? { ...layer, [command.key]: command[direction] } : layer,
    )
  }
  return {
    ...doc,
    layers,
    activeLayerId,
    dirty,
    revision: doc.revision + 1,
    modifiedAt: Date.now(),
  }
}
