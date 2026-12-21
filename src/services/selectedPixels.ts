import { compileEffects, makeEffect, type EffectType } from '../core/layer/effects'
import { layerDefaults, type Layer } from '../core/layer/model'
import { LayerTree } from '../core/layer/tree'
import { plan } from '../core/layer/operations'
import { surface } from '../engines/blend/renderer'
import { render } from '../engines/file/output'
import { check } from '../engines/file/project/limits'
import { crop } from '../engines/image/geometry'
import { at, build, walk, type Mask } from '../engines/selection/mask'
import { matrix, project, rect, sub } from '../engines/transform/matrix'
import { maskActive } from '../stores/brush'
import type { Tab } from '../stores/workspace'
import { active, record, valid } from './selection'
import { resources } from './resources'
import { publish } from './smart'
export function readMask(g: CanvasRenderingContext2D, channel = 3) {
  const m = build(g.canvas, 0, (_, x, y, w, h) => {
    const a = g.getImageData(x, y, w, h).data,
      out = new Uint8Array(w * h)
    for (let i = 0; i < out.length; i++) out[i] = a[4 * i + channel]!
    return out
  })
  check(!g.isContextLost?.(), 'canvasError')
  return m
}
export function transparency(t: Tab, id = t.doc.activeLayerId, appearance = false, raw = false) {
  const layers = appearance
    ? t.doc.layers
    : t.doc.layers.map((l) => ({
        ...l,
        vectorMask: raw ? undefined : l.vectorMask,
        pasteMask: raw ? undefined : l.pasteMask,
        style: undefined,
        effects: undefined,
        opacity: l.id === id ? 1 : l.opacity,
        fillOpacity: l.id === id ? 1 : l.fillOpacity,
      }))
  const l = layers.find((l) => l.id === id)!
  const g = render({ ...t.doc, layers }, l)
  try {
    record(t, 'selAlpha', { active: readMask(g), alphaSource: id })
  } finally {
    g.canvas.width = 0
  }
}
export async function maskPng(m: Mask) {
  const g = surface(m.width, m.height)
  try {
    walk(m, (_, x, y, w, h) => {
      const image = g.createImageData(w, h),
        a = image.data
      for (let i = 0; i < w * h; i++) {
        a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = at(m, x + (i % w), y + Math.floor(i / w))
        a[i * 4 + 3] = 255
      }
      g.putImageData(image, x, y)
    })
    return await new Promise<Blob>((resolve, reject) =>
      g.canvas.toBlob((v) => (v ? resolve(v) : reject(Error('canvasError')))),
    )
  } finally {
    g.canvas.width = 0
  }
}
export async function importMask(blob: Blob) {
  const head = new DataView(await blob.slice(0, 24).arrayBuffer())
  check(
    head.byteLength === 24 &&
      head.getUint32(0) === 0x89504e47 &&
      head.getUint32(4) === 0x0d0a1a0a &&
      head.getUint32(16) <= 8192 &&
      head.getUint32(20) <= 8192,
  )
  const im = await createImageBitmap(blob)
  try {
    check(im.width <= 8192 && im.height <= 8192)
    const g = surface(im.width, im.height)
    try {
      g.drawImage(im, 0, 0)
      return readMask(g, 0)
    } finally {
      g.canvas.width = 0
    }
  } finally {
    im.close()
  }
}
export type Paint = 'selDelete' | 'selOutside' | 'selFill' | EffectType
export function blendEdit(
  a: Uint8ClampedArray,
  i: number,
  v: number,
  paint: Paint,
  rgb: number[],
  changed?: Uint8ClampedArray,
) {
  if (!v) return
  const old = a[i + 3]!
  if (paint === 'selDelete' || paint === 'selOutside') {
    a[i + 3] = Math.round((old * (255 - v)) / 255)
    return
  }
  const left = old * (255 - v),
    right = (changed ? old : 255) * v
  if (!left && !right) return
  for (let k = 0; k < 3; k++)
    a[i + k] = Math.round(
      (a[i + k]! * left + (changed ? changed[i + k]! : rgb[k]!) * right) / (left + right),
    )
  a[i + 3] = Math.round((left + right) / 255)
}
async function edit(l: Layer, m: Mask, paint: Paint, color: string, amount: number, trim = false) {
  const source = l.resourceId ? resources.get(l.resourceId) : null
  const width = source?.width ?? l.width,
    height = source?.height ?? l.height
  const g = surface(width, height),
    back = matrix(l),
    rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))
  const adjust =
    paint === 'selDelete' || paint === 'selOutside' || paint === 'selFill'
      ? undefined
      : compileEffects([makeEffect(paint, amount)])
  try {
    if (source) g.drawImage(source, 0, 0)
    for (let y = 0; y < height; y += 128) {
      const img = g.getImageData(0, y, width, Math.min(128, height - y)),
        a = img.data,
        b = adjust ? a.slice() : undefined
      if (b && adjust) adjust(b)
      for (let i = 0; i < a.length; i += 4) {
        const n = i / 4,
          p = project(back, {
            x: (((n % width) + 0.5) * l.width) / width,
            y: ((y + Math.floor(n / width) + 0.5) * l.height) / height,
          })
        if (!trim && (p.x < 0 || p.y < 0 || p.x >= m.width || p.y >= m.height)) continue
        const v = at(m, Math.floor(p.x), Math.floor(p.y))
        blendEdit(a, i, paint === 'selOutside' ? 255 - v : v, paint, rgb, b)
      }
      g.putImageData(img, 0, y)
    }
    check(!g.isContextLost?.(), 'canvasError')
    return resources.add(await createImageBitmap(g.canvas))
  } finally {
    g.canvas.width = 0
  }
}
export async function paintSelection(t: Tab, paint: Paint, color = '#e4b548', amount = 100) {
  check(!maskActive(t), 'selProtect')
  const m = active(t)
  if (!m?.count) return
  const tree = new LayerTree(t.doc.layers),
    l = tree.get(t.doc.activeLayerId)
  check(
    tree.allowed(
      l,
      paint === 'selDelete' || paint === 'selOutside' || paint === 'selFill' ? 'alpha' : 'pixels',
    ) &&
      !l.smart &&
      l.type !== 'group' &&
      t.selected.length === 1,
    'selProtect',
  )
  const insert = l.type === 'background'
  check(!insert || paint === 'selFill', 'selProtect')
  const b = insert
    ? {
        ...layerDefaults('Selection', m.width, m.height),
        type: 'raster' as const,
        resourceId: null,
      }
    : l
  const id = await edit(b, m, paint, color, amount)
  try {
    check(valid(t) && !maskActive(t), 'selProtect')
    const layer: Layer = {
      ...b,
      type: 'image',
      resourceId: id,
      contentRevision: b.contentRevision + 1,
      thumbnailRevision: b.thumbnailRevision + 1,
    }
    if (insert) {
      const { selected, ...next } = plan(t.doc, t.selected, { kind: 'insert', layer })!.after
      publish(t, 'selFill', { ...t.doc, ...next }, selected)
    } else
      publish(
        t,
        paint === 'selFill'
          ? paint
          : paint === 'selDelete' || paint === 'selOutside'
            ? 'selDelete'
            : 'selEdit',
        { ...t.doc, layers: t.doc.layers.map((v) => (v === l ? layer : v)) },
      )
  } catch (e) {
    resources.release(id)
    throw e
  }
}
export async function cropSelection(t: Tab, keep = true, remove = false) {
  const b = active(t)?.box
  if (!b?.width || !b.height) return
  const doc = crop(t.doc, rect(b, b)),
    p = t.doc.precision
  const next = {
    ...doc,
    marquee: keep
      ? doc.marquee
      : {
          ...doc.marquee!,
          previous: doc.marquee?.active,
          previousAlphaSource: doc.marquee?.alphaSource,
          alphaSource: undefined,
          recipe: undefined,
          active: undefined,
        },
  }
  if (p)
    next.precision = {
      ...p,
      origin: sub(p.origin, b),
      grid: { ...p.grid, origin: sub(p.grid.origin, b) },
      guides: p.guides.map((g) => ({ ...g, point: sub(g.point, b) })),
      marks: p.marks.map((m) => ({ ...m, points: m.points.map((v) => sub(v, b)) })),
    }
  const ids: string[] = []
  try {
    if (remove) {
      const tree = new LayerTree(doc.layers),
        m = build(doc, 255)
      next.layers = doc.layers.slice()
      for (const [i, l] of doc.layers.entries())
        if (l.resourceId) {
          check(!l.smart && tree.allowed(l, 'alpha'), 'selProtect')
          const resourceId = await edit(l, m, 'selOutside', '', 0, true)
          ids.push(resourceId)
          next.layers[i] = {
            ...l,
            resourceId,
            contentRevision: l.contentRevision + 1,
            thumbnailRevision: l.thumbnailRevision + 1,
          }
        }
    }
    check(valid(t))
    publish(t, 'selCrop', next)
  } catch (e) {
    for (const id of ids) resources.release(id)
    throw e
  }
}
