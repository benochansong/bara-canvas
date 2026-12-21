import { colors } from '../matting/settings'
import { attached } from '../clipboard/mask'
import { alpha, build, tile, at, type Mask } from '../selection/mask'
import { resample } from '../selection/filters'
import { identity, translate } from '../transform/matrix'
import type { Tab } from '../../stores/workspace'
import type { Session } from '../../stores/refine'
import { Chains } from '../../core/layer/clipping'
import { LayerTree } from '../../core/layer/tree'
import { createDocument } from '../../core/document/model'
import { layerDefaults, type Layer } from '../../core/layer/model'
import { useWorkspace } from '../../stores/workspace'
import { resources } from '../../services/resources'
import { record } from '../../services/selection'
import { publish } from '../../services/smart'
import { surface } from '../blend/renderer'
import { hasColor, type Output, type Patch } from './model'
import { messages } from '../../i18n'
import { same } from '../lasso/raster'
import { sample } from '../magnetic/source'
import { initial } from '../magnetic/settings'
import { check } from '../file/project/limits'
import type { Pixels } from '../magnetic/edges'
import { layer, existing } from '../../services/layerMask'
export { layer, existing } from '../../services/layerMask'
export function original(t: Tab) {
  const l = layer(t)
  return !l.pasteMask
    ? t.doc
    : { ...t.doc, layers: t.doc.layers.map((p) => (p === l ? { ...l, pasteMask: undefined } : p)) }
}
export function blocked(v: Session, target = v.output.target) {
  const { tab: t, frame } = v,
    l = layer(t),
    tree = new LayerTree(t.doc.layers)
  if (
    (target === 'smSelection' || target === 'smMask') &&
    (hasColor(frame.settings) || colors(frame.mat))
  )
    return 'smColorOnly' as const
  if (target === 'smMask' && (!tree.allowed(l, 'pixels') || !tree.visible(l)))
    return 'smLocked' as const
  if (
    (target === 'smNew' || target === 'smNewMask') &&
    l.parentId &&
    !tree.allowed(tree.get(l.parentId))
  )
    return 'smLocked' as const
  if (target !== 'smSelection' && target !== 'smMask' && v.preview && !v.preview.mask.count)
    return 'smEmpty' as const
  if (target === 'smPNG' && !v.output.name.trim()) return 'smNameError' as const
}
export function patchColor(p: Pixels, patches: Patch[], scale = 1, ox = 0, oy = 0) {
  for (const b of patches) {
    for (
      let y = Math.max(oy, Math.ceil(b.y / scale));
      y < Math.min(oy + p.height, (b.y + b.height) / scale);
      y++
    )
      for (
        let x = Math.max(ox, Math.ceil(b.x / scale));
        x < Math.min(ox + p.width, (b.x + b.width) / scale);
        x++
      ) {
        const j = ((y * scale - b.y) * b.width + x * scale - b.x) * 4,
          i = ((y - oy) * p.width + x - ox) * 4
        if (!b.data[j + 3]) continue
        p.data[i] = b.data[j]!
        p.data[i + 1] = b.data[j + 1]!
        p.data[i + 2] = b.data[j + 2]!
      }
  }
}
export function combined(v: Session, m: Mask = v.preview!.mask) {
  const old = v.existing
  if (
    !old ||
    v.output.replace ||
    v.output.target === 'smSelection' ||
    layer(v.tab).pasteMask?.enabled === false
  )
    return m
  return build(m, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, r) => Math.round((at(m, u, r) * at(old, u, r)) / 255)),
  )
}
export function coverageMask(m: Mask, source: Pixels) {
  return build(m, 0, (_, x, y, w, h) =>
    tile(x, y, w, h, (u, r) => {
      const alpha = source.data[(r * m.width + u) * 4 + 3]!
      return alpha ? Math.min(255, Math.round((255 * at(m, u, r)) / alpha)) : 0
    }),
  )
}
export function pixels(p: Pixels, m: Mask, masked: boolean) {
  const w = p.width,
    h = p.height
  let x = w,
    y = h,
    right = 0,
    bottom = 0
  for (let i = 0; i < w * h; i++) {
    const u = i % w,
      r = (i / w) | 0,
      j = i * 4 + 3
    const a = alpha(p.data[j]!, at(m, u, r), false)
    if (a) {
      x = Math.min(x, u)
      right = Math.max(right, u + 1)
      y = Math.min(y, r)
      bottom = r + 1
    }
    if (!masked) p.data[j] = a
  }
  if (!right) throw Error('smEmpty')
  return { x, y, width: right - x, height: bottom - y }
}
export function targetSize(p: Pixels, b: ReturnType<typeof pixels>, o: Output) {
  const pad = o.padding,
    w = (o.trim ? b.width : p.width) + 2 * pad,
    h = (o.trim ? b.height : p.height) + 2 * pad
  const scale = o.target === 'smPNG' ? o.scale / 100 : 1
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale))
  check(width <= 8192 && height <= 8192 && scale > 0, 'tooLarge')
  return { width, height, x: pad - (o.trim ? b.x : 0), y: pad - (o.trim ? b.y : 0), scale }
}
function canvas(p: Pixels, b: ReturnType<typeof targetSize>) {
  const g = surface(p.width, p.height)
  try {
    const buf = new Uint8ClampedArray(
      p.data.buffer as ArrayBuffer,
      p.data.byteOffset,
      p.data.length,
    )
    g.putImageData(new ImageData(buf, p.width, p.height), 0, 0)
    if (!b.x && !b.y && b.width === p.width && b.height === p.height) return g.canvas
    const t = surface(b.width, b.height)
    t.imageSmoothingQuality = 'high'
    t.scale(b.scale, b.scale)
    t.drawImage(g.canvas, b.x, b.y)
    g.canvas.width = 0
    return t.canvas
  } catch (e) {
    g.canvas.width = 0
    throw e
  }
}
export function install(t: Tab, l: Layer, pixels: Mask) {
  const old = l.pasteMask
  if (old?.enabled !== false && old && same(existing(t), pixels)) return
  const mask = attached(l, pixels)
  if (old) {
    mask.id = old.id
    mask.density = old.density
    mask.feather = old.feather
    mask.linked = !!old.linked
    if (!mask.linked) mask.transform = identity
  } else if (l.type === 'group') mask.linked = true
  const bytes = new Set([
    pixels,
    t.doc.marquee?.active,
    t.doc.marquee?.previous,
    ...(t.doc.marquee?.saved.map((s) => s.mask) ?? []),
    ...t.doc.layers.filter((p) => p.id !== l.id).map((p) => p.pasteMask?.pixels),
  ])
  check([...bytes].reduce((n, m) => n + (m?.bytes ?? 0), 0) <= 192 * 1024 ** 2, 'tooLarge')
  const layers = t.doc.layers.map((p) =>
    p.id === l.id ? { ...p, pasteMask: mask, thumbnailRevision: p.thumbnailRevision + 1 } : p,
  )
  publish(t, l.pasteMask ? 'lmRefine' : 'smMask', { ...t.doc, layers })
}
export async function deliver(v: Session, live: () => boolean) {
  const { tab: t, output: o } = v,
    doc = t.doc,
    target = o.target,
    l = layer(t),
    result = v.preview!
  const reason = blocked(v)
  if (reason) throw Error(reason)
  if (target === 'smSelection') {
    const alphaSource = o.finalAlpha ? l.id : undefined
    if (!same(v.original, result.mask) || doc.marquee?.alphaSource !== alphaSource)
      record(t, 'smTitle', { active: result.mask, alphaSource })
    return
  }
  let m = o.finalAlpha ? result.mask : combined(v)
  if (target === 'smMask' && !o.finalAlpha) {
    install(t, l, m)
    return
  }
  const src = sample(
    original(t),
    { ...initial, source: 'mgRendered', effects: true },
    { x: 0, y: 0, width: doc.width, height: doc.height },
    1,
  )
  if (o.finalAlpha) m = combined(v, coverageMask(m, src))
  if (target === 'smMask') {
    install(t, l, m)
    return
  }
  patchColor(src, result.patches)
  const masked = target === 'smNewMask' || target === 'smDocMask'
  const b = pixels(src, m, masked),
    newLayer = target === 'smNew' || target === 'smNewMask'
  const size = newLayer
    ? { width: doc.width, height: doc.height, x: 0, y: 0, scale: 1 }
    : targetSize(src, b, o)
  const c = canvas(src, size)
  try {
    if (target === 'smPNG') {
      const blob = await new Promise<Blob>((resolve, reject) =>
        c.toBlob((v) => (v ? resolve(v) : reject(Error('smError'))), 'image/png'),
      )
      if (live()) {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = o.name.trim().replace(/\.png$/i, '') + '.png'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      }
      return
    }
    const bitmap = await createImageBitmap(c)
    if (!live()) {
      bitmap.close()
      return
    }
    const resourceId = resources.add(bitmap),
      name =
        l.name.slice(0, 104) +
        ' - ' +
        (v.frame.mat?.enabled ? messages().mtCutout : messages().smCutout)
    try {
      if (newLayer) {
        const next: Layer = {
          ...layerDefaults(name, doc.width, doc.height),
          resourceId,
          type: 'image',
          parentId: l.parentId,
        }
        if (masked) next.pasteMask = attached(next, m)
        const layers = doc.layers.map((p) =>
          p === l && o.hide && new LayerTree(doc.layers).allowed(l) ? { ...p, visible: false } : p,
        )
        const anchor = new Chains(new LayerTree(doc.layers)).chain(l).at(-1)!
        layers.splice(doc.layers.indexOf(anchor) + 1, 0, next)
        publish(t, target, { ...doc, layers, activeLayerId: next.id }, [next.id])
      } else {
        const d = createDocument(
          {
            width: size.width,
            height: size.height,
            name,
            background: o.transparent ? 'transparent' : 'customColor',
            color: o.background,
            resolution: o.resolution ? doc.resolution : 72,
          },
          resourceId,
        )
        if (o.profile)
          d.metadata = Object.fromEntries(
            Object.entries(doc.metadata).filter(([k]) => /profile|icc|colorSpace/i.test(k)),
          )
        const out = d.layers[1]!
        if (masked)
          out.pasteMask = attached(out, resample(m, size, translate(size.x, size.y), 'nearest'))
        d.dirty = true
        d.savedRevision = null
        useWorkspace.getState().add(d)
      }
    } catch (e) {
      resources.release(resourceId)
      throw e
    }
  } finally {
    c.width = 0
  }
}
