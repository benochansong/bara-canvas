import { create } from 'zustand'
import { build, type Mask } from '../engines/selection/mask'
import { Stroke } from '../engines/brush/engine'
import { attached, inDocument } from '../engines/clipboard/mask'
import { matrix, inverse } from '../engines/transform/matrix'
import { LayerTree } from '../core/layer/tree'
import type { Layer } from '../core/layer/model'
import type { RasterDocument } from '../core/document/model'
import { markPaint } from '../engines/render/regions'
import { resources } from './resources'
import { layer, existing } from './layerMask'
import { publish } from './smart'
import { getTab, valid } from './selection'
import { useWorkspace, type Tab } from '../stores/workspace'
import { ink, maskActive, state } from '../stores/brush'
import { cache } from '../engines/brush/tip'
export function reason(t: Tab, mask = maskActive(t)) {
  if (t.pending || t.selected.length !== 1) return 'brSelect'
  const l = layer(t),
    tree = new LayerTree(t.doc.layers)
  if (!tree.visible(l) || (t.solo && t.solo !== l.id)) return 'brHidden'
  if (!mask && (l.smart || l.type === 'group' || l.type === 'background')) return 'brRaster'
  if (!tree.allowed(l, 'pixels')) return 'brLocked'
  if (mask && (!l.pasteMask || l.pasteMask.enabled === false)) return 'brDisabled'
  try {
    inverse(mask ? inDocument(l, l.pasteMask!).transform : matrix(l))
  } catch {
    return 'badTransform'
  }
}
function maskReader(m: Mask, inverted: boolean) {
  return (key: number, _x: number, _y: number, w: number, h: number) => {
    const t = m.tiles[key] ?? m.base
    const data =
      typeof t === 'number' ? new Uint8ClampedArray(w * h).fill(t) : new Uint8ClampedArray(t)
    if (inverted) for (let i = 0; i < data.length; i++) data[i] = 255 - data[i]!
    return data
  }
}
type Preview = { session: string; source: RasterDocument; doc: RasterDocument; cancel: () => void }
export const usePaintPreview = create<{ frame?: Preview }>(() => ({}))
export function begin(t: Tab, straight = false) {
  const mask = maskActive(t),
    error = reason(t, mask)
  if (!valid(t) || error) throw Error(error ?? 'smartStale')
  const source = t.doc,
    l = layer(t),
    locked = !new LayerTree(source.layers).allowed(l, 'alpha')
  const m = mask ? (l.pasteMask!.pixels ? l.pasteMask! : attached(l, existing(t)!)) : undefined
  const fork = m ? undefined : resources.fork(l.resourceId, l)
  let pixels = m?.pixels
  const settings = state().settings
  const engine = new Stroke(
    {
      width: m?.width ?? l.width,
      height: m?.height ?? l.height,
      doc: source,
      matrix: m ? inDocument(l, m).transform : matrix(l),
      locked,
      mask,
      selection: source.marquee?.active,
      read: m ? maskReader(pixels!, m.inverted) : fork!.read,
    },
    straight ? { ...settings, stabilize: false } : settings,
    ink(),
  )
  let next: RasterDocument | undefined,
    ended = false,
    revision = l.contentRevision
  function compatible() {
    const active = getTab()
    return (
      valid(t) &&
      active?.doc === source &&
      active.selected.length === 1 &&
      maskActive(active) === mask
    )
  }
  function cancel() {
    if (ended) return
    ended = true
    if (usePaintPreview.getState().frame?.cancel === cancel)
      usePaintPreview.setState({ frame: undefined })
    if (fork) resources.release(fork.id)
  }
  function flush(ms = Infinity, live = false) {
    if (ended || !compatible()) {
      cancel()
      return true
    }
    const done = engine.flush(ms)
    const { updated, dirty } = engine
    if (updated.size && dirty) {
      if (fork) {
        for (const [key, tile] of updated) fork.bitmap.write(key, tile)
        fork.bitmap.invalidate()
      } else if (pixels) {
        const old = pixels
        pixels = build(old, old.base, (i) => {
          const tile = updated.get(i)
          if (!tile) return old.tiles[i]
          const bytes = new Uint8Array(tile.data)
          if (m!.inverted) for (let j = 0; j < bytes.length; j++) bytes[j] = 255 - bytes[j]!
          return bytes
        })
      }
      updated.clear()
      const change: Layer = fork
        ? { ...l, type: 'image', resourceId: fork.id }
        : { ...l, pasteMask: { ...m!, pixels } }
      change.contentRevision = ++revision
      change.thumbnailRevision++
      change.modifiedAt = Date.now()
      markPaint(l, change, dirty)
      next = { ...source, layers: source.layers.map((p) => (p === l ? change : p)) }
      if (live)
        usePaintPreview.setState({ frame: { session: t.session, source, doc: next, cancel } })
    }
    return done
  }
  function commit() {
    if (ended || !compatible() || !next) {
      cancel()
      return false
    }
    usePaintPreview.setState({ frame: undefined })
    try {
      publish(t, 'brush', next)
      ended = true
      return true
    } catch (e) {
      cancel()
      throw e
    }
  }
  return {
    engine,
    flush,
    cancel,
    commit,
    compatible,
    get ended() {
      return ended
    },
    get doc() {
      return next
    },
  }
}
useWorkspace.subscribe((w, old) => {
  if (!w.tabs.length && old.tabs.length) cache.clear()
})
