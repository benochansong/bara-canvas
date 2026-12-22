import type { Layer } from '../../core/layer/model'
import { attached, coverage, inDocument, mapMask, type AlphaMask } from '../clipboard/mask'
import { at, build, disjoint, invert, tile, type Mask } from '../selection/mask'
import {
  bounds,
  inverse,
  mapQuad,
  matrix,
  mul,
  project,
  rect,
  translate,
} from '../transform/matrix'

export type Creation = 'lmReveal' | 'lmHide' | 'lmShowSelection' | 'lmHideSelection'

export function createMask(
  l: Layer,
  doc: { width: number; height: number },
  kind: Creation,
  selection?: Mask,
) {
  const all = kind === 'lmReveal' || kind === 'lmHide'
  if (!all && !selection) throw Error('selEmpty')
  // Masks own immutable tile sets. Selection edits replace tiles, never mutate shared bytes.
  const pixels = all
    ? build(l, kind === 'lmReveal' ? 255 : 0)
    : kind === 'lmShowSelection'
      ? selection!
      : invert(selection!)
  if (!all && (pixels.width !== doc.width || pixels.height !== doc.height))
    throw Error('invalidSize')
  const mask = attached(l, pixels)
  return { ...mask, linked: true, ...(all ? { transform: translate(0, 0) } : {}) }
}
export function linkMask(l: Layer, m: AlphaMask, linked: boolean): AlphaMask {
  if (!!m.linked === linked) return m
  return { ...mapMask(m, linked ? inverse(matrix(l)) : matrix(l)), linked }
}
export function shiftMask(m: AlphaMask, x: number, y: number) {
  if (m.linked || (!x && !y)) return m
  if (!Number.isFinite(x + y) || Math.abs(x) + Math.abs(y) > 1e8) throw Error('badTransform')
  return {
    ...m,
    initialTransform: m.initialTransform ?? m.transform,
    transform: mul(translate(x, y), m.transform),
  }
}
export function maskMix(value: number, next: number, weight: number) {
  return Math.max(0, Math.min(255, Math.round(value + ((next - value) * weight) / 255)))
}
export function editMask(
  l: Layer,
  m: AlphaMask,
  selection: Mask | undefined,
  fill: number | 'invert',
) {
  const old = m.pixels
  if (!old) throw Error('brRaster')
  if (selection && !selection.count) return m
  const transform = inDocument(l, m).transform
  if (!selection) {
    if (fill === 'invert') return { ...m, inverted: !m.inverted }
    const value = m.inverted ? 255 - fill : fill
    if (old.sum === old.width * old.height * value && old.peak === value) return m
    return { ...m, pixels: build(old, value) }
  }
  // An affine selection has a bounded footprint even on an 8K mask.
  const region =
    !transform[6] && !transform[7]
      ? bounds(mapQuad(inverse(transform), rect(selection.box, selection.box)))
      : undefined
  let changed = false
  const pixels = build(old, old.base, (k, x, y, w, h) => {
    const source = old.tiles[k] ?? old.base
    if (region && disjoint(region, x, y, w, h)) return source
    let out: Uint8Array | undefined
    for (let i = 0; i < w * h; i++) {
      const p = project(transform, { x: x + (i % w) + 0.5, y: y + Math.floor(i / w) + 0.5 })
      const amount = at(selection, Math.floor(p.x), Math.floor(p.y))
      if (!amount) continue
      const v = typeof source === 'number' ? source : source[i]!
      const value = maskMix(v, fill === 'invert' ? 255 - v : m.inverted ? 255 - fill : fill, amount)
      if (value === v) continue
      out ??= typeof source === 'number' ? new Uint8Array(w * h).fill(source) : source.slice()
      out[i] = value
      changed = true
    }
    return out ?? source
  })
  return changed ? { ...m, pixels } : m
}
export function projectedMask(
  doc: { width: number; height: number },
  l: Layer,
  m: AlphaMask,
  effective = false,
) {
  if (effective && m.enabled === false) return build(doc, 255)
  const src = inDocument(l, !effective && m.pixels ? { ...m, feather: 0, density: 1 } : m),
    read = coverage(src)
  if (
    src.pixels &&
    !src.feather &&
    src.density === 1 &&
    src.width === doc.width &&
    src.height === doc.height &&
    src.transform.every((v, i) => Math.abs(v - Number(i % 4 === 0)) < 1e-9)
  )
    return src.inverted ? invert(src.pixels) : src.pixels
  return build(doc, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, v) => Math.round(255 * read(u + 0.5, v + 0.5))),
  )
}
export function maskBytes(
  layers: Layer[],
  selection?: { active?: Mask; previous?: Mask; saved: { mask: Mask }[] },
) {
  const masks = new Set([
    selection?.active,
    selection?.previous,
    ...(selection?.saved.map((s) => s.mask) ?? []),
    ...layers.map((l) => l.pasteMask?.pixels),
    ...layers.flatMap((l) =>
      l.filterStack
        ? [
            l.filterStack.mask?.pixels,
            ...l.filterStack.filters.flatMap((f) => [f.mask?.pixels, f.depthMap?.pixels]),
          ]
        : [],
    ),
  ])
  return [...masks].reduce((n, m) => n + (m?.bytes ?? 0), 0)
}
// Legacy paste geometry without flags is document-fixed. Preserve its raster and position.
export function migrateMask(m: AlphaMask): AlphaMask {
  return !m.pixels || (m.enabled !== undefined && m.linked !== undefined)
    ? m
    : { ...m, enabled: m.enabled ?? true, linked: m.linked ?? false }
}
