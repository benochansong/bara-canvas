import { LayerTree, requireLayer } from './tree'
import type { Layer } from './model'
import { compileEffects, type Effect } from './effects'
export type LinkGroup = {
  id: string
  ids: string[]
  enabled: boolean
  type: 'motion'
  policy: 'move' | 'transform'
  reference: string
}
export function linkedRoots(tree: LayerTree, g: LinkGroup) {
  requireLayer(
    g.id && g.ids.includes(g.reference) && new Set(g.ids).size === g.ids.length && g.ids.length > 1,
    'invalidDependency',
  )
  return tree.roots(g.ids)
}
export type Clip = { enabled: boolean; base: string; group: string; order: number; policy: 'alpha' }
export type Mask = {
  id: string
  type: 'raster' | 'vector' | 'group' | 'filter' | 'ai'
  resourceId: string
  enabled: boolean
  inverted: boolean
  density: number
  feather: number
  transform: Layer['transform']
  linked: boolean
  revision: number
}
export function maskAlpha(
  alpha: number,
  value: number,
  { enabled = true, inverted = false, density = 1 }: Partial<Mask> = {},
) {
  requireLayer([alpha, value, density].every((n) => n >= 0 && n <= 1))
  return enabled ? alpha * (1 - density + density * (inverted ? 1 - value : value)) : alpha
}
export type SmartContent = {
  id: string
  resourceId: string
  type: 'embedded' | 'linked'
  width: number
  height: number
  revision: number
  instances: string[]
  embedded?: Blob
  external?: { name: string; modified: number }
  preview?: string
  children: string[]
}
export function validateContents(items: SmartContent[]) {
  const map = new Map(items.map((i) => [i.id, i])),
    visiting = new Set<string>(),
    done = new Set<string>()
  requireLayer(map.size === items.length)
  function visit(id: string) {
    if (done.has(id)) return
    const c = map.get(id)
    requireLayer(
      c &&
        !visiting.has(id) &&
        visiting.size < 32 &&
        c.resourceId &&
        c.width > 0 &&
        c.height > 0 &&
        c.revision >= 0,
      'invalidDependency',
    )
    visiting.add(id)
    c.children.forEach(visit)
    visiting.delete(id)
    done.add(id)
  }
  items.forEach((i) => visit(i.id))
}
export type Adjustment = {
  parameters: Effect
  enabled: boolean
  opacity: number
  blendMode: Layer['blendMode']
  scope: 'below' | 'group'
  maskId?: string
  revision: number
}
export function adjustComposite(input: Uint8ClampedArray, a: Adjustment) {
  const result = input.slice()
  if (a.enabled) compileEffects([a.parameters])(result)
  return result // Blend and opacity belong to the parent compositor.
}
