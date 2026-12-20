import type { Layer } from '../layer/model'
import type { RasterDocument } from '../document/model'

type Change<K extends 'name' | 'visible'> = {
  key: K
  id: string
  before: Layer[K]
  after: Layer[K]
}
export type Command = Change<'name'> | Change<'visible'>

export function layerCommand(layer: Layer, value: string | boolean): Command | undefined {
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
  const layers = doc.layers.map((layer) =>
    layer.id === command.id ? { ...layer, [command.key]: command[direction] } : layer,
  )
  return { ...doc, layers, dirty, version: doc.version + 1, modifiedAt: Date.now() }
}
