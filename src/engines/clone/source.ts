import type { RasterDocument } from '../../core/document/model'
import { LayerTree } from '../../core/layer/tree'
import { inverse, project } from '../transform/matrix'
import { coverage, inDocument } from '../clipboard/mask'
import { sample } from '../magnetic/source'
import { initial } from '../magnetic/settings'
import type { Scope, Transfer } from './mapping'
import { Snapshot } from './sampler'

export function below(doc: RasterDocument, id: string) {
  const tree = new LayerTree(doc.layers),
    l = tree.get(id)
  const chain = new Set(tree.ancestors(l))
  const index = doc.layers.indexOf(l)
  // Canonical order is bottom to top, descendants before parents.
  return doc.layers.filter((p, i) => i <= index || chain.has(p))
}
export function capture(
  doc: RasterDocument,
  id: string,
  scope: Scope,
  transfer: Transfer,
  limit?: number,
) {
  const layer = doc.layers.find((l) => l.id === id)
  if (!layer) throw Error('clUnavailable')
  if (transfer === 'clMask') {
    const m = layer.pasteMask
    if (!m) throw Error('clMaskMissing')
    const mask = inDocument(layer, m),
      read = coverage(mask),
      back = inverse(mask.transform)
    return new Snapshot(
      doc,
      (box) => {
        const { width, height } = box,
          data = new Uint8ClampedArray(width * height * 4)
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const p = project(back, { x: box.x + x + 0.5, y: box.y + y + 0.5 })
            if (p.x < 0 || p.y < 0 || p.x >= m.width || p.y >= m.height) continue
            const j = 4 * (y * width + x),
              value = read(box.x + x + 0.5, box.y + y + 0.5)
            data[j] = data[j + 1] = data[j + 2] = value * 255
            data[j + 3] = 255
          }
        return { width, height, data }
      },
      limit,
    )
  }
  const layers = (scope === 'clBelow' ? below(doc, id) : doc.layers).map((l) =>
    l.clipView || l.blendView ? { ...l, clipView: undefined, blendView: undefined } : l,
  )
  const frozen = { ...doc, layers, activeLayerId: id }
  const options = {
    ...initial,
    source: scope === 'clCurrent' ? ('mgLayer' as const) : ('mgAll' as const),
    effects: scope !== 'clCurrent',
  }
  return new Snapshot(doc, (box) => sample(frozen, options, box, 1), limit)
}
