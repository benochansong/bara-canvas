import { create } from 'zustand'
import type { Tab } from '../stores/workspace'
import { currentInput, revision, external } from '../core/chroma/extract/source'
import { defaults } from '../core/chroma/extract/settings'
import { frameInput, identify } from '../core/chroma/scopes/sampling'
import { pattern, type Pattern } from '../core/chroma/scopes/patterns'
import type { inputs, scenes, Roi } from '../core/chroma/scopes/model'
import { accessMask, replace } from './masks'
import { createMask } from '../engines/masks/raster'
import { apply, save, valid } from './selection'
import type { Mask, Mode } from '../engines/selection/mask'
import { openSources } from './lifecycle'
export const useScope = create(() => ({ open: false }))
export const openScope = () => useScope.setState({ open: true })
export const closeScope = () => useScope.setState({ open: false })
export type Request = {
  type: (typeof inputs)[number]
  layer: string
  stage: (typeof scenes)[number]
  stop: string
  pattern: Pattern
  file?: File
  region: Roi
}
export async function provider(t: Tab, q: Request, signal: AbortSignal) {
  const { type, stage, region } = q
  if (type === 'Pattern' || type === 'External') {
    const input =
      type === 'Pattern'
        ? frameInput(pattern(q.pattern), q.pattern, q.pattern)
        : await external(q.file!, signal)
    return { input, source: { ...identify(input, type, region), sourceType: type } }
  }
  const d = t.doc
  const kind = stage.endsWith('Grade') ? 'grade' : stage.endsWith('LUT') ? 'lut' : undefined
  const stops = d.layers.filter(
    (l) => l.visible && l.type === 'adjustment' && (!kind || l.adjustment.kind === kind),
  )
  const target = stops.find((l) => l.id === q.stop) ?? stops.at(-1)
  const staged = stage !== 'Final' && stage !== 'Source'
  if (staged && !target) throw Error('stage')
  const end = target
    ? d.layers.indexOf(target) + Number(stage === 'After' || stage.startsWith('Post'))
    : Infinity
  const layers = d.layers.map((l, i) =>
    stage === 'Source'
      ? l.type === 'adjustment'
        ? { ...l, visible: false }
        : { ...l, effects: undefined, style: undefined, filterStack: undefined }
      : staged && i >= end && l.type !== 'group'
        ? { ...l, visible: false }
        : l,
  )
  const input = currentInput(
    { ...t, doc: { ...d, layers } },
    type,
    { ...defaults, adjustments: type !== 'Layer' && type !== 'Layers' && type !== 'Mask' },
    undefined,
    q.layer || d.activeLayerId,
  )
  const source = identify(input, staged ? stage + ' · ' + target!.name : stage, region)
  source.sourceRevision = revision(t)
  if (staged) source.layerId = target!.id
  return { input, source }
}
export function commitMask(t: Tab, m: Mask, how: Mode | 'mask' | 'save', name: string) {
  if (!valid(t)) throw Error('stale')
  if (how === 'mask') {
    const { create, l } = accessMask(t)
    if (!create) throw Error('mask')
    replace(t, 'lmAdd', createMask(l, t.doc, 'lmShowSelection', m), true)
  } else if (how === 'save') save(t, name.trim() || 'Scope', undefined, m)
  else apply(t, m, how)
}
export async function newPattern(p: Pattern) {
  const f = pattern(p),
    c = document.createElement('canvas')
  c.width = f.width
  c.height = f.height
  c.getContext('2d')!.putImageData(new ImageData(f.data, f.width, f.height), 0, 0)
  const b = await new Promise<Blob>((res, rej) => c.toBlob((a) => (a ? res(a) : rej())))
  closeScope()
  await openSources([new File([b], p + '.png', { type: 'image/png' })])
}
