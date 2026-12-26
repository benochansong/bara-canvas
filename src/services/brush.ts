import { backdrops } from '../engines/local/cache'
import { filtering } from '../engines/local/model'
import { remember } from '../engines/local/coverage'
import { currentFB, setFB, fb, updateFB } from '../stores/local'
import type { LocalPlan } from './local'
import type { RetouchPlan } from './retouch'
import { clone as cloning, change as changeClone } from '../stores/clone'
import type { ClonePlan } from './clone'
import { style, strokeOptions } from '../stores/library'
import { snapshot, capabilities } from '../stores/dynamics'
import type { Point } from '../core/types/geometry'
import { eraseTool, type Tool } from '../engines/brush/drawing'
import { profile, activeTool, modify, useDrawing } from '../stores/drawing'
import { background, matches } from '../engines/brush/background'
import { sample } from '../engines/magnetic/source'
import { initial } from '../engines/magnetic/settings'
import { sampleBox, sampleColor } from '../engines/color/sample'
import { full } from '../engines/selection/mask'
import { focusMask, trackMaskEdit } from './maskSession'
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
import { maskBytes } from '../engines/masks/raster'
import { ink, maskActive, useBrush } from '../stores/brush'
import { cache } from '../engines/brush/tip'
export const onMask = (t: Tab, k: Tool = activeTool()) =>
  maskActive(t) ||
  (filtering(useWorkspace.getState().tool)
    ? currentFB().output === 'fbMask' ||
      (currentFB().output === 'fbLocal' && !!layer(t).localFilter)
    : useWorkspace.getState().tool === 'stamp'
      ? cloning().transfer !== 'clImage'
      : eraseTool(k)
        ? profile(k).target !== 'drPixels'
        : false)
export function target(t: Tab, mask: boolean) {
  focusMask(t, mask)
  if (maskActive(t)) return alignMaskTarget()
  const k = useWorkspace.getState().tool
  if (filtering(k) && currentFB().output === 'fbMask') setFB({ output: 'fbDirect' })
  if (k === 'stamp' && cloning().transfer !== 'clImage') changeClone({ transfer: 'clImage' })
  if (k === 'brush' && eraseTool(activeTool())) modify({ target: 'drPixels', restore: false })
}
export function reason(t: Tab, mask = onMask(t)) {
  if (t.pending || t.selected.length !== 1) return 'brSelect'
  const l = layer(t),
    tree = new LayerTree(t.doc.layers)
  if (!tree.visible(l) || (t.solo && t.solo !== l.id)) return 'brHidden'
  if (
    !mask &&
    (l.localFilter ||
      l.retouch ||
      l.smart ||
      l.type === 'group' ||
      l.type === 'adjustment' ||
      l.type === 'background')
  )
    return 'brRaster'
  if (!mask && l.gradientFill) return 'brRaster'
  if (!tree.allowed(l, 'pixels')) return 'brLocked'
  if (!mask && eraseTool(activeTool()) && !tree.allowed(l, 'alpha')) return 'drLocked'
  if (mask && !l.pasteMask && (profile().target !== 'drCreate' || profile().restore))
    return 'drMissing'
  if (mask && l.pasteMask?.enabled === false) return 'brDisabled'
  try {
    inverse(mask && l.pasteMask ? inDocument(l, l.pasteMask).transform : matrix(l))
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
export function begin(
  t: Tab,
  straight = false,
  p?: Point,
  region?: Mask,
  clone?: ClonePlan,
  rt?: RetouchPlan | LocalPlan,
) {
  const dest = clone?.target ?? rt?.target ?? t
  const tool = clone || rt ? 'brush' : activeTool(),
    o = clone?.settings ?? rt?.settings ?? profile()
  if (tool === 'magicEraser' && !region) throw Error('selEmpty')
  const mask = clone?.mask ?? rt?.mask ?? onMask(t),
    error = reason(dest, mask)
  if (maskActive(t) && (!mask || (rt && 'compose' in rt && rt.compose))) {
    clone?.snapshot.clear()
    if (rt && 'effect' in rt) rt.effect?.clear()
    throw Error('lmSwitch')
  }
  if (!valid(t) || error) throw Error(error ?? 'smartStale')
  const source = dest.doc,
    l = layer(dest),
    locked = !new LayerTree(source.layers).allowed(l, 'alpha')
  const m = mask
    ? l.pasteMask?.pixels
      ? l.pasteMask
      : attached(l, existing(dest) ?? full(source))
    : undefined
  const read = (box: import('../core/types/geometry').Bounds) =>
    sample(source, { ...initial, source: 'mgLayer', effects: false }, box, 1)
  let color = rt?.ink ?? (clone ? { hex: '#000000', alpha: 100 } : ink()),
    autoErase = false
  if (
    tool === 'pencil' &&
    o.auto &&
    p &&
    p.x >= 0 &&
    p.y >= 0 &&
    p.x < source.width &&
    p.y < source.height
  ) {
    const c = sampleColor(read(sampleBox(source, p, 1)), 'cwWeighted')
    if (matches(o, c, color)) {
      if (o.useBackground) color = ink('background')
      else if (locked && !mask) throw Error('drLocked')
      else autoErase = true
    }
  }
  const gate =
    tool === 'backgroundEraser' ? background(source, o, color, ink('background'), read) : undefined
  const fork = m ? undefined : resources.fork(l.resourceId, l)
  let pixels = m?.pixels
  const settings = tool === 'magicEraser' ? { ...o, flow: 100 } : o
  const dynamics = region ? undefined : strokeOptions(snapshot(t.view.zoom, straight, tool))
  const opacity = dynamics?.d.controls.opacity
  const local = rt && 'effect' in rt ? rt : undefined
  const engine = new Stroke(
    {
      width: m?.width ?? l.width,
      height: m?.height ?? l.height,
      doc: source,
      compose: rt?.compose,
      effect: local?.effect,
      minimumStrength: local?.minimum,
      pressureAmount: rt?.pressure && !(local && opacity?.enabled && opacity.source === 'pressure'),
      style: rt ? rt.style : clone ? clone.style : region ? undefined : style(tool),
      clone: clone?.paint,
      dynamics,
      caps: capabilities,
      tool,
      settings: o,
      autoErase,
      gate,
      region,
      matrix: m ? inDocument(l, m).transform : matrix(l),
      locked,
      mask,
      selection: source.marquee?.active,
      read: m ? maskReader(pixels!, m.inverted) : fork!.read,
    },
    straight ? { ...settings, stabilize: false } : settings,
    color,
  )
  let next: RasterDocument | undefined,
    ended = false,
    revision = l.contentRevision
  function compatible() {
    const active = getTab()
    return (
      valid(t) &&
      active?.doc === t.doc &&
      active.selected.length === 1 &&
      activeTool() === tool &&
      (rt
        ? rt.compatible()
        : clone
          ? clone.compatible()
          : useWorkspace.getState().tool !== 'stamp' &&
            onMask(active) === mask &&
            profile().target === o.target)
    )
  }
  function cancel() {
    if (ended) return
    ended = true
    if (usePaintPreview.getState().frame?.cancel === cancel)
      usePaintPreview.setState({ frame: undefined })
    clone?.snapshot.clear()
    engine.target.effect?.clear()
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
        usePaintPreview.setState({
          frame: { session: t.session, source: t.doc, doc: next, cancel },
        })
    }
    return done
  }
  function commit() {
    if (
      ended ||
      !compatible() ||
      !next ||
      !engine.changed ||
      (local &&
        !Array.from(engine.tiles.values()).some(({ result, original }) =>
          result.data.some((v, i) => v !== original[i]),
        ))
    ) {
      cancel()
      return false
    }
    const start = performance.now()
    usePaintPreview.setState({ frame: undefined })
    try {
      if (mask && maskBytes(next.layers, next.marquee) > 192 * 1024 ** 2) throw Error('tooLarge')
      if (local?.effect && !mask)
        remember(
          next.layers.find((v) => v.id === l.id)!,
          engine,
        )
      const editing = maskActive(t)
      publish(
        t,
        rt
          ? rt.label
          : clone
            ? clone.label
            : mask && !l.pasteMask
              ? 'drCreate'
              : mask && o.restore && eraseTool(tool)
                ? 'drRestore'
                : mask
                  ? 'lmPaint'
                  : tool,
        next,
        dest.selected,
      )
      if (mask && editing) trackMaskEdit(t, true, true)
      clone?.snapshot.clear()
      engine.target.effect?.clear()
      clone?.complete()
      engine.path.metrics.commit = performance.now() - start
      ended = true
      return true
    } catch (e) {
      cancel()
      throw e
    }
  }
  return {
    engine,
    clone,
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

// Keep the tool's prior destination when focus leaves the mask.
const erasers = new Map<Tool, Pick<ReturnType<typeof profile>, 'target' | 'restore'>>()
let stamp: Pick<ReturnType<typeof cloning>, 'destination' | 'transfer'> | undefined
let filters: ReturnType<typeof fb>['profiles'] | undefined
function releaseMaskTarget() {
  for (const [k, original] of erasers) if (profile(k).target === 'smMask') modify(original, k)
  erasers.clear()
  if (stamp && cloning().transfer !== 'clImage') changeClone(stamp)
  stamp = undefined
  if (filters) {
    const profiles = { ...fb().profiles }
    for (const k of Object.keys(profiles) as (keyof typeof profiles)[]) {
      const p = profiles[k],
        old = filters[k]
      if (p.output === 'fbMask')
        profiles[k] = {
          ...p,
          output: old.output,
          settings: { ...p.settings, scope: old.settings.scope },
        }
    }
    updateFB({ profiles })
    filters = undefined
  }
}
function alignMaskTarget() {
  const t = getTab()
  if (!t || !maskActive(t)) return
  const k = useWorkspace.getState().tool
  if (k === 'brush' && eraseTool(activeTool()) && profile().target === 'drPixels') {
    erasers.set(activeTool(), { target: profile().target, restore: profile().restore })
    modify({ target: 'smMask', restore: false })
  }
  if (k === 'stamp' && (cloning().transfer === 'clImage' || cloning().destination !== 'clActive')) {
    stamp ??= { destination: cloning().destination, transfer: cloning().transfer }
    changeClone({
      destination: 'clActive',
      transfer: cloning().transfer === 'clMask' ? 'clMask' : 'clLuma',
    })
  }
  if (filtering(k) && currentFB().output !== 'fbMask') {
    filters ??= fb().profiles
    setFB({ output: 'fbMask' })
  }
}
useBrush.subscribe((s, old) => {
  if (s.mask === old.mask) return
  if (!s.mask) releaseMaskTarget()
  else alignMaskTarget()
})
useDrawing.subscribe((s, old) => {
  if (s.tool !== old.tool || s.tip !== old.tip) alignMaskTarget()
})
useWorkspace.subscribe((w, old) => {
  if (w.tool !== old.tool || w.activeId !== old.activeId) alignMaskTarget()
  if (old.tabs.length > w.tabs.length) backdrops.clear()
  if (!w.tabs.length && old.tabs.length) cache.clear()
})
