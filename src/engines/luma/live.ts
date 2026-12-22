import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { LayerTree } from '../../core/layer/tree'
import { surface } from '../blend/renderer'
import { composite } from '../render/compositor'
import { attached, type AlphaMask } from '../clipboard/mask'
import { gray } from '../channels/pixels'
import { generate } from './engine'
import { masks, safe, checkGraph } from './dependencies'
import { check } from '../file/project/limits'
import type { Binding } from './model'

export function below(d: RasterDocument, owner: Layer) {
  const tree = new LayerTree(d.layers)
  const head = tree.branch(owner)[0]!
  const layers = d.layers.slice(0, d.layers.indexOf(head))
  const ids = new Set(layers.map((l) => l.id))
  return layers.filter((l) => !l.parentId || ids.has(l.parentId))
}
export function source(d: RasterDocument, ref: string, owner?: Layer) {
  const [kind, id] = ref.split(':')
  if (kind === 'alpha') {
    const a = d.channels?.items.find((x) => x.id === id)
    check(a, 'chMissing')
    return gray(a.pixels)
  }
  const row = d.layers.find((l) => l.id === id)
  check(ref === 'merged' || (ref === 'below' && owner) || row, 'chMissing')
  const g = surface(d.width, d.height)
  try {
    if (ref === 'below' && owner) composite(g, { ...d, layers: below(d, owner) })
    else if (kind === 'raw' && row) {
      check(row.resourceId, 'chMissing')
      composite(g, d, {
        ...row,
        effects: undefined,
        filterStack: undefined,
        pasteMask: undefined,
        vectorMask: undefined,
        style: undefined,
        blending: undefined,
        clip: undefined,
        opacity: 1,
        fillOpacity: 1,
      })
    } else composite(g, d, row)
    const data = new Uint8Array(g.getImageData(0, 0, d.width, d.height).data.buffer)
    check(!g.isContextLost?.(), 'canvasError')
    return { width: d.width, height: d.height, data }
  } finally {
    g.canvas.width = 0
  }
}
const alpha = (d: RasterDocument, ref: string) =>
  d.channels?.items.find((x) => 'alpha:' + x.id === ref)?.pixels
export function missing(d: RasterDocument, b: Binding) {
  return (
    (b.source.startsWith('alpha:') && !alpha(d, b.source)) ||
    (b.value.spatial.startsWith('alpha:') && !alpha(d, b.value.spatial)) ||
    (/^(layer|raw):/.test(b.source) && !d.layers.some((l) => l.id === b.source.split(':')[1]))
  )
}
// A group can keep its identity while a descendant changes. Root branches are
// contiguous in postorder, so compare their members without rebuilding the tree.
function changedSource(old: RasterDocument, doc: RasterDocument, ref: string) {
  if (ref.startsWith('alpha:')) return alpha(old, ref) !== alpha(doc, ref)
  const id = ref.split(':')[1]
  let i = old.layers.findIndex((l) => l.id === id),
    j = doc.layers.findIndex((l) => l.id === id)
  if (i < 0 || j < 0 || old.layers[i] !== doc.layers[j]) return true
  if (doc.layers[j]!.type !== 'group') return false
  while (old.layers[i - 1]?.parentId || doc.layers[j - 1]?.parentId) {
    i--
    j--
    if (old.layers[i] !== doc.layers[j]) return true
  }
  return false
}
export function refresh(old: RasterDocument, doc: RasterDocument) {
  if (!doc.layers.some((l) => masks(l).some((m) => m?.luminosity?.mode === 'dynamic'))) return doc
  const rows = doc.layers.slice()
  const d = { ...doc, layers: rows }
  let changed = false
  for (const [i, l] of rows.entries()) {
    const prev = old.layers.find((r) => r.id === l.id)
    function update(m?: AlphaMask) {
      const b = m?.luminosity
      if (!m || !b || b.mode !== 'dynamic') return m
      const was = prev && masks(prev).find((x) => x?.id === m.id)
      if (
        !safe(rows, l, b) ||
        missing(d, b) ||
        (was && was.luminosity === b && was.pixels !== m.pixels)
      ) {
        if (was?.luminosity?.id !== b.id) throw Error('protectedLayer')
        return { ...m, luminosity: { ...b, mode: 'static' as const, revision: b.revision + 1 } }
      }
      const inputsChanged =
        b.source === 'below'
          ? old.layers.indexOf(prev!) !== i || rows.slice(0, i).some((r, j) => r !== old.layers[j])
          : changedSource(old, d, b.source)
      if (
        was?.luminosity === b &&
        !inputsChanged &&
        old.width === d.width &&
        old.height === d.height &&
        old.globalLight === d.globalLight &&
        alpha(old, b.value.spatial) === alpha(d, b.value.spatial) &&
        was.transform === m.transform &&
        prev?.transform === l.transform
      )
        return m
      const image = source(d, b.source, l),
        pixels = generate(image, b.value, alpha(d, b.value.spatial))
      const next = attached(l, pixels)
      return {
        ...next,
        id: m.id,
        enabled: m.enabled,
        inverted: m.inverted,
        feather: m.feather,
        density: m.density,
        luminosity: { ...b, revision: b.revision + 1 },
      }
    }
    const pasteMask = update(l.pasteMask),
      s = l.filterStack
    let filterStack = s
    if (s) {
      const mask = update(s.mask),
        filters = s.filters.map((f) => {
          const a = update(f.mask)
          return a === f.mask ? f : { ...f, mask: a, revision: f.revision + 1 }
        })
      if (mask !== s.mask || filters.some((f, j) => f !== s.filters[j]))
        filterStack = { ...s, mask, filters, revision: s.revision + 1 }
    }
    if (l.pasteMask !== pasteMask || filterStack !== s) {
      rows[i] = {
        ...l,
        pasteMask,
        filterStack,
        contentRevision: l.contentRevision + 1,
        thumbnailRevision: l.thumbnailRevision + 1,
      }
      changed = true
    }
  }
  checkGraph(rows)
  return changed ? d : doc
}
