import { stackSchema as filterSchema, usable } from '../../engines/filters/model'
import { schema as adjustmentSchema } from '../../engines/adjust/model'
import { styleSchema } from '../../engines/styles/model'
import { active, blendingSchema } from '../../engines/blend/settings'
import { modes } from './blend'
import { layerDefaults, type Layer } from './model'
import { LayerTree, requireLayer } from './tree'
import { stackSchema } from './effects'
import type { TextKey } from '../../i18n'
function register(
  type: Layer['type'],
  icon: string,
  source: 'bitmap' | 'color' | 'children' | 'adjust',
  optional = false,
) {
  const validate = (l: Layer) => {
    requireLayer(
      l.type === type &&
        l.schemaVersion === 1 &&
        l.fillOpacity >= 0 &&
        l.fillOpacity <= 1 &&
        l.opacity >= 0 &&
        l.opacity <= 1,
    )
    requireLayer(source === 'bitmap' ? optional || !!l.resourceId : l.resourceId === null)
    requireLayer(!l.composition || type === 'group')
    requireLayer(
      modes.includes(l.blendMode) && (!l.blending || blendingSchema.safeParse(l.blending).success),
      'unsupportedFeature',
    )
    if (l.type === 'adjustment')
      requireLayer(
        l.parameterVersion === 1 &&
          l.processingVersion === 1 &&
          adjustmentSchema.safeParse(l.adjustment).success &&
          !l.localFilter &&
          !l.retouch &&
          !l.smart &&
          !l.style &&
          !l.effects?.length &&
          !l.compare,
        'unsupportedFeature',
      )
    if (l.filterStack)
      requireLayer(usable(l) && filterSchema.safeParse(l.filterStack).success, 'unsupportedFeature')
    if (l.style) requireLayer(styleSchema.safeParse(l.style).success, 'unsupportedFeature')
    if (l.effects) requireLayer(stackSchema.safeParse(l.effects).success, 'unsupportedFeature')
    if (l.composition === 'passThrough')
      requireLayer(
        l.blendMode === 'normal' && !active(l.blending) && !l.style && !l.effects?.length,
        'passLimit',
      )
  }
  return {
    type,
    name: type satisfies TextKey,
    icon,
    source,
    available: true,
    defaults: layerDefaults,
    validate,
    serialize(l: Layer, order: number) {
      validate(l)
      return { ...l, order }
    },
    deserialize(l: Layer) {
      validate(l)
      return l
    },
    render: (layer: Layer) => (source === 'bitmap' && !layer.resourceId ? 'empty' : source),
    thumbnail: (layer: Layer) =>
      source === 'children' || !!layer.resourceId || (layer.type === 'background' && !!layer.color),
  }
}
export const layerRegistry = {
  image: register('image', 'image', 'bitmap'),
  raster: register('raster', 'pixels', 'bitmap', true),
  background: register('background', 'square', 'color'),
  adjustment: register('adjustment', 'sliders', 'adjust'),
  group: register('group', 'folder', 'children'),
}
export const reservedTypes = [
  'text',
  'vector',
  'shape',
  'solid',
  'gradient',
  'pattern',
  'smartObject',
  'linkedObject',
  'ai',
  'video',
] as const
export type Context = { pending?: string; available?: (id: string) => boolean; blocked?: boolean }
export function capabilities(tree: LayerTree, l: Layer, context: Context = {}) {
  const branch = tree.branch(l)
  const ready =
    !context.pending &&
    !context.blocked &&
    (!context.available || branch.every((v) => !v.resourceId || context.available!(v.resourceId)))
  const edit = ready && tree.allowed(l)
  const position =
    ready && branch.some((v) => !!v.resourceId) && branch.every((v) => tree.allowed(v, 'position'))
  const transform = position && branch.every((v) => tree.allowed(v, 'transform'))
  const isolated = l.composition !== 'passThrough'
  const content = layerRegistry[l.type].thumbnail(l)
  const merge =
    ready && branch.every((v) => tree.allowed(v, 'merge') && v.composition !== 'passThrough')
  return {
    move: position,
    transform,
    scale: transform,
    rotate: transform,
    duplicate: ready && tree.allowed(l, 'lock'),
    delete: edit && branch.every((v) => tree.allowed(v)),
    rename: edit,
    rasterize: merge && content,
    editPixels: !l.gradientFill && !l.smart && !!l.resourceId && edit && tree.allowed(l, 'pixels'),
    editAlpha: !l.gradientFill && !l.smart && !!l.resourceId && edit && tree.allowed(l, 'alpha'),
    opacity: edit,
    fillOpacity: edit,
    blendMode: edit && isolated,
    effects: edit && content && isolated && tree.allowed(l, 'effects'),
    applyMask: false,
    clip: edit && !!(l.clip || tree.list(l.parentId).indexOf(l) > 0),
    link: edit && branch.some((v) => v.resourceId || v.type === 'raster'),
    merge,
    export: ready && content,
    children: l.type === 'group',
    lock: ready && tree.allowed(l, 'lock'),
    edit,
  }
}
export function assertTransition(tree: LayerTree, l: Layer, next: Layer) {
  const can = capabilities(tree, l)
  if (l.x !== next.x || l.y !== next.y) requireLayer(tree.allowed(l, 'position'), 'protectedLayer')
  if (
    l.transform.some((v, i) => v !== next.transform[i]) ||
    JSON.stringify([l.projection, l.pivot, l.interpolation]) !==
      JSON.stringify([next.projection, next.pivot, next.interpolation])
  )
    requireLayer(tree.allowed(l, 'transform') && tree.allowed(l, 'position'), 'protectedLayer')
  if (
    l.opacity !== next.opacity ||
    l.fillOpacity !== next.fillOpacity ||
    l.blendMode !== next.blendMode ||
    l.blending !== next.blending ||
    l.composition !== next.composition ||
    l.label !== next.label
  )
    requireLayer(can.edit, 'protectedLayer')
  if (
    l.style !== next.style ||
    JSON.stringify(l.effects ?? []) !== JSON.stringify(next.effects ?? [])
  )
    requireLayer(can.edit && tree.allowed(l, 'effects'), 'protectedLayer')
  layerRegistry[l.type].validate(next)
}
