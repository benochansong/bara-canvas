import { bounds, intersection, expand, markPaint } from '../engines/render/regions'
import {
  matrix,
  project,
  inverse,
  bounds as extent,
  rect,
  mapQuad,
} from '../engines/transform/matrix'
import { paint } from '../engines/brush/composite'
import { key, at, edge } from '../engines/selection/mask'
import {
  index,
  offset,
  radius,
  type Pixels,
  type Region,
  type Settings,
  type Repair,
} from '../engines/healing/model'
import { layer } from './layerMask'
import { resources } from './resources'
import { LayerTree } from '../core/layer/tree'
import type { Tab } from '../stores/workspace'
import type { Stroke } from '../engines/brush/engine'
import type { Bounds } from '../core/types/geometry'
import type { Read } from '../engines/clone/mapping'
import type { RGB } from '../engines/blend/math'
import { capture } from '../engines/clone/source'
import type { Layer } from '../core/layer/model'

export function footprint(s: Stroke, padding: number) {
  const dirty = s.dirty
  if (!dirty) throw Error('hlEmpty')
  const x = Math.floor(dirty.x),
    y = Math.floor(dirty.y)
  const box = intersection(
    bounds(s.target.doc),
    expand(
      {
        x,
        y,
        width: Math.ceil(dirty.x + dirty.width) - x,
        height: Math.ceil(dirty.y + dirty.height) - y,
      },
      padding,
    ),
  )
  if (box.width * box.height > 2400000) throw Error('hlLargeArea')
  const mask = new Float32Array(box.width * box.height)
  for (const { coverage, result: t } of s.tiles.values()) {
    const b = intersection(t, box)
    for (let v = b.y; v < b.y + b.height; v++)
      for (let u = b.x; u < b.x + b.width; u++) {
        const value = coverage[index(t, u, v)]!
        if (value <= 0) continue
        const sel = s.target.selection
        mask[index(box, u, v)] = (value * (sel ? at(sel, u, v) / 255 : 1) * s.s.opacity) / 100
      }
  }
  return { box, mask }
}
export async function region(
  t: Tab,
  s: Stroke,
  settings: Settings,
  signal: AbortSignal,
  read?: Read,
) {
  const { box, mask } = footprint(s, Math.ceil(settings.patch / 2) + 3)
  if (!mask.some((v) => v > 0)) throw Error('hlEmpty')
  const search = read ? 0 : radius(settings, s.s.size, Math.min(box.width, box.height))
  const fieldBox = intersection(bounds(t.doc), expand(box, search))
  const snap = capture(t.doc, t.doc.activeLayerId, settings.scope, 'clImage')
  const field = { ...fieldBox, data: new Uint8ClampedArray(fieldBox.width * fieldBox.height * 4) }
  const manual: Pixels | undefined = read
    ? { ...box, data: new Uint8ClampedArray(box.width * box.height * 4) }
    : undefined
  const rgb: RGB = [0, 0, 0]
  let time = performance.now()
  try {
    for (let v = 0; v < field.height; v += 128) {
      if (signal.aborted) throw Error('hlCancelled')
      const part = snap.copy({
        ...fieldBox,
        y: field.y + v,
        height: Math.min(128, field.height - v),
      })
      field.data.set(part.data, v * field.width * 4)
      if (performance.now() - time > 10) {
        await new Promise((r) => setTimeout(r, 0))
        time = performance.now()
      }
    }
    if (read && manual)
      for (let i = 0; i < mask.length; i++) {
        const a = read(box.x + (i % box.width) + 0.5, box.y + Math.floor(i / box.width) + 0.5, rgb)
        if (a) {
          for (let k = 0; k < 3; k++) manual.data[i * 4 + k] = rgb[k]! * 255
          manual.data[i * 4 + 3] = a * 255
        }
        if (i % 8192 === 0 && performance.now() - time > 10) {
          await new Promise((r) => setTimeout(r, 0))
          time = performance.now()
          if (signal.aborted) throw Error('hlCancelled')
        }
      }
    const out: Region = { box, field, mask, manual, settings, search }
    // A separate source-over layer cannot preserve the alpha of a translucent backdrop.
    // Leave its silhouette alone when transparency protection is requested.
    if (settings.transparent && settings.output !== 'hlActive')
      for (let i = 0; i < mask.length; i++) {
        if (mask[i] && field.data[4 * offset(out, i, field) + 3] !== 255) mask[i] = 0
      }
    return out
  } finally {
    snap.clear()
  }
}
export function write(
  dest: Tab,
  box: Bounds,
  repair: Pick<Repair, 'rgb' | 'coverage'>,
  stroke: Pick<Stroke, 's'>,
  o: Pick<Settings, 'output' | 'transparent'>,
) {
  const doc = dest.doc,
    l = layer(dest),
    m = matrix(l),
    back = inverse(m)
  const isLocked = !new LayerTree(doc.layers).allowed(l, 'alpha')
  const composite = paint(
    { ...stroke.s, mode: 'normal', opacity: 100 },
    { hex: '#000000', alpha: 100 },
    isLocked || (o.output === 'hlActive' && o.transparent),
    false,
  )
  const quad = rect(box, box),
    sign = quad.map((p) => p.x * back[6] + p.y * back[7] + back[8])
  if (Math.min(...sign) <= 0 && Math.max(...sign) >= 0) throw Error('badTransform')
  const area = intersection(bounds(l), extent(mapQuad(back, quad)))
  if (area.width * area.height > 16000000) throw Error('hlLargeArea')
  const fork = resources.fork(l.resourceId, l),
    rgb: RGB = [0, 0, 0]
  let changed = false
  try {
    for (let y = Math.floor(area.y) & ~255; y < area.y + area.height; y += edge)
      for (let x = Math.floor(area.x) & ~255; x < area.x + area.width; x += edge) {
        const id = key(x, y),
          width = Math.min(edge, l.width - x),
          height = Math.min(edge, l.height - y)
        const before = fork.read(id, x, y, width, height),
          data = before.slice()
        let hit = false
        for (
          let v = Math.max(y, Math.floor(area.y));
          v < Math.min(y + height, area.y + area.height);
          v++
        )
          for (
            let u = Math.max(x, Math.floor(area.x));
            u < Math.min(x + width, area.x + area.width);
            u++
          ) {
            const p = project(m, { x: u + 0.5, y: v + 0.5 })
            const i = index(box, Math.floor(p.x), Math.floor(p.y)),
              coverage = repair.coverage[i]
            if (!coverage) continue
            for (let k = 0; k < 3; k++) rgb[k] = repair.rgb[3 * i + k]! / 255
            if (composite(data, before, ((v - y) * width + u - x) * 4, coverage, rgb)) hit = true
          }
        if (hit) {
          changed = true
          fork.bitmap.write(id, { x, y, width, height, data })
        }
      }
    if (!changed) {
      resources.release(fork.id)
      return
    }
    const next: Layer = {
      ...l,
      resourceId: fork.id,
      type: 'image',
      modifiedAt: Date.now(),
      contentRevision: l.contentRevision + 1,
      thumbnailRevision: l.thumbnailRevision + 1,
    }
    markPaint(l, next, box)
    return { ...doc, layers: doc.layers.map((v) => (v === l ? next : v)) }
  } catch (e) {
    resources.release(fork.id)
    throw e
  }
}
