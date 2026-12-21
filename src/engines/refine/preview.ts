import type { Session } from '../../stores/refine'
import { sample } from '../magnetic/source'
import { initial } from '../magnetic/settings'
import { original, layer, patchColor } from './output'
import { at, type Mask } from '../selection/mask'
import { attached } from '../clipboard/mask'
import { combined } from './output'
import { layerDefaults, type Layer } from '../../core/layer/model'
import { resources } from '../../services/resources'
import { alpha } from './engine'
import { surface } from '../blend/renderer'
import type { Pixels } from '../magnetic/edges'
import type { Display } from './model'
export const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
export const onion = (a: number, selected: number, t: number) =>
  Math.round(a * (1 - (t / 100) * (1 - selected / 255)))
export function render(src: Pixels, scale: number, v: Session, before: boolean, ox = 0, oy = 0) {
  const d = v.display,
    { tab: t, frame: f, preview: r } = v,
    doc = t.doc,
    mode = d.mode
  const compare =
    mode === 'smSplit' && f.mat?.enabled && !d.before ? (before ? d.left : d.right) : undefined
  const old = compare ? compare === 'mtSelection' || compare === 'mtImage' : before
  const ev = r?.evidence
  const m = old ? v.initial.working : (r?.mask ?? f.working),
    guide = r?.guide
  const { width, height } = src
  let base = src
  if (mode === 'smLayers') {
    const l = layer(t)
    let temp: string | undefined
    try {
      let target: Layer
      if (
        typeof OffscreenCanvas !== 'undefined' &&
        (v.output.finalAlpha || (!before && r?.patches.length))
      ) {
        // Composite the corrected cutout in the stack, before overlaying any diagnostics.
        const clean = render(
          src,
          scale,
          {
            ...v,
            draft: undefined,
            display: { ...d, mode: 'moTransparent', diagnostic: 'smOff', protections: false },
          },
          before,
          ox,
          oy,
        )
        const c = new OffscreenCanvas(width, height)
        c.getContext('2d')!.drawImage(clean, 0, 0)
        clean.width = 0
        temp = resources.add(c.transferToImageBitmap())
        target = {
          ...layerDefaults(l.name, width * scale, height * scale),
          id: l.id,
          x: ox * scale,
          y: oy * scale,
          type: 'image',
          parentId: l.parentId,
          clip: l.clip,
          blendMode: l.blendMode,
          resourceId: temp,
        }
      } else target = { ...l, visible: true, pasteMask: attached(l, combined(v, m)) }
      const layers = doc.layers.map((p) => (p.id === l.id ? target : p))
      base = sample(
        { ...doc, layers },
        { ...initial, source: 'mgAll', effects: true },
        { x: ox, y: oy, width, height },
        scale,
      )
    } finally {
      if (temp) resources.release(temp)
    }
  }
  const g = surface(width, height),
    im = g.createImageData(width, height),
    a = im.data
  a.set(base.data)
  if (mode === 'mtFront' || mode === 'mtBack') {
    if (ev?.estimates) patchColor({ width, height, data: a }, ev.estimates, scale, ox, oy)
  } else if (
    !old &&
    compare !== 'mtBeforeRGB' &&
    r?.patches.length &&
    (mode !== 'smLayers' || d.diagnostic === 'smAffected')
  )
    patchColor({ width, height, data: a }, r.patches, scale, ox, oy)
  const oldEnabled = layer(t).pasteMask?.enabled !== false
  const tint = rgb(d.color),
    custom = rgb(d.custom),
    diag = before ? 'smOff' : d.diagnostic
  const read = (mask: Mask | undefined, x: number, y: number) => (mask ? at(mask, x, y) : 0)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = Math.min(doc.width - 1, (x + ox) * scale),
        h = Math.min(doc.height - 1, (y + oy) * scale),
        i = (y * width + x) * 4,
        j = i + 3
      const value =
        !before && v.draft && mode !== 'smLayers' && mode !== 'moAnts'
          ? at(v.draft.mask, Math.floor(u / v.draft.scale), Math.floor(h / v.draft.scale))
          : read(m, u, h)
      const changed =
        diag === 'smAffected' &&
        (base.data[i] !== a[i] || base.data[i + 1] !== a[i + 1] || base.data[i + 2] !== a[i + 2])
      if (compare === 'mtImage') continue
      if (compare === 'mtInitial' || compare === 'mtAlpha' || mode === 'mtAlpha') {
        a[i] = a[i + 1] = a[i + 2] = compare === 'mtInitial' && ev ? at(ev.initial, u, h) : value
        a[j] = 255
      } else if (mode === 'mtFront' || mode === 'mtBack') {
        a[j] = 255
      } else if (mode === 'mtTri' && ev) {
        const k = at(ev.trimap, u, h)
        a[i] = k === 255 ? 54 : k === 0 ? 255 : 247
        a[i + 1] = k === 255 ? 211 : k === 0 ? 83 : 201
        a[i + 2] = k === 255 ? 153 : k === 0 ? 83 : 72
        a[j] = 255
      } else if ((mode === 'mtLow' || mode === 'mtTrust') && ev) {
        const score = at(ev.confidence, u, h) / 255,
          low = score < (f.mat?.threshold ?? 40) / 100
        if (mode === 'mtTrust' || low) {
          const weight = d.hintOpacity / 100
          const red = low ? 255 : score < 0.75 ? 247 : 54,
            green = low ? 83 : score < 0.75 ? 201 : 211
          a[i] = a[i]! + (red - a[i]!) * weight
          a[i + 1] = a[i + 1]! + (green - a[i + 1]!) * weight
          a[i + 2] = a[i + 2]! + ((low ? 83 : score < 0.75 ? 72 : 153) - a[i + 2]!) * weight
          a[j] = 255
        }
        if (mode === 'mtLow' && f.focus && at(f.focus, u, h)) {
          a[i] = 64
          a[i + 1] = 175
          a[i + 2] = 255
          a[j] = 255
        }
      } else if (mode.startsWith('mt') && guide) {
        a[i] = a[i + 1] = a[i + 2] = at(guide, u, h)
        a[j] = 255
      } else if (mode === 'moBW') {
        a[i] = a[i + 1] = a[i + 2] = value
        a[j] = 255
      } else if (mode === 'smOverlay') {
        const k = (((d.selected !== d.invert ? value : 255 - value) / 255) * d.opacity) / 100
        const old = (a[j]! / 255) * (1 - k),
          total = k + old
        if (total) for (let c = 0; c < 3; c++) a[i + c] = (a[i + c]! * old + tint[c]! * k) / total
        a[j] = 255 * total
      } else if (mode === 'smOnion')
        a[j] = v.output.finalAlpha
          ? Math.round(a[j]! + ((Math.min(a[j]!, value) - a[j]!) * d.transparency) / 100)
          : onion(a[j]!, value, d.transparency)
      else if (mode !== 'moAnts' && mode !== 'smLayers') {
        const oldAlpha = a[j]!
        a[j] = alpha(oldAlpha, value, v.output.finalAlpha)
        if (!v.output.replace && v.existing && v.output.target !== 'smSelection' && oldEnabled)
          a[j] = (a[j]! * at(v.existing, u, h)) / 255
      }
      if (diag === 'smAffected') {
        if (changed) {
          a[i] = 255
          a[i + 1] = 129
          a[i + 2] = 51
          a[j] = 255
        }
      } else if (diag !== 'smOff' && guide) {
        const k = at(guide, u, h)
        if (diag === 'smRadiusMap') {
          if (k === 128) {
            a[i] = 50
            a[i + 1] = 197
            a[i + 2] = 255
            a[j] = 255
          } else a[j] = Math.round(a[j]! * 0.24)
        } else {
          a[i] = a[i + 1] = a[i + 2] = k
          a[j] = 255
        }
      }
      if (compare === 'mtOriginalBg' || compare === 'mtCustomBg') {
        const k = a[j]! / 255
        for (let c = 0; c < 3; c++)
          a[i + c] =
            a[i + c]! * k + (1 - k) * (compare === 'mtOriginalBg' ? src.data[i + c]! : custom[c]!)
        a[j] = 255
      }
      if (
        !before &&
        d.protections &&
        (f.fg.count || f.bg.count || f.detail?.count || f.unknown?.count)
      ) {
        const color = at(f.fg, u, h)
          ? 0x36d399
          : at(f.bg, u, h)
            ? 0xff5353
            : read(f.unknown, u, h)
              ? 0xf7c948
              : read(f.detail, u, h)
                ? 0x55b7ff
                : 0
        if (color) {
          for (let c = 0; c < 3; c++)
            a[i + c] =
              a[i + c]! + ((((color >> (16 - c * 8)) & 255) - a[i + c]!) * d.hintOpacity) / 100
          a[j] = 255
        }
      }
    }
  g.putImageData(im, 0, 0)
  return g.canvas
}
export function source(
  t: Session['tab'],
  x: number,
  y: number,
  width: number,
  height: number,
  scale: number,
) {
  const src = sample(
    original(t),
    { ...initial, source: 'mgRendered', effects: true },
    { x, y, width, height },
    scale,
  )
  return { src, scale, x, y }
}
export const pair = (d: Display) => d.mode === 'smSplit' && d.split === 'moPair' && !d.before
export const divided = (d: Display) =>
  d.mode === 'smSplit' && (d.split === 'moSplitX' || d.split === 'moSplitY') && !d.before
