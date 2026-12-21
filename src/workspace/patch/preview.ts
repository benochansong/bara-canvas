import type { Snapshot } from '../../engines/clone/sampler'
import type { RGB } from '../../engines/blend/math'
import type { Bounds } from '../../core/types/geometry'
import { at, type Mask } from '../../engines/selection/mask'
import { index } from '../../engines/healing/model'
import type { Draft, FillResult, views } from '../../engines/patch/model'
import { sampling, radius, alpha, transform } from '../../engines/patch/geometry'
import { expand, bounds } from '../../engines/render/regions'
export type Display = {
  view: (typeof views)[number]
  split: number
  swap: boolean
  overlay: boolean
  opacity: number
  protect: boolean
  highlight: boolean
  low: boolean
  weak?: Mask
}
export function paint(
  canvas: HTMLCanvasElement,
  s: Snapshot,
  b: Bounds,
  r?: FillResult,
  d?: Draft,
  v?: Display,
) {
  const { width: w, height: h } = canvas,
    g = canvas.getContext('2d')!,
    im = g.createImageData(w, h),
    data = im.data,
    read = s.sample('clNearest'),
    rgb: RGB = [0, 0, 0]
  const m = d?.selection,
    o = d?.o,
    area =
      m && o
        ? o.area === 'ptAll'
          ? bounds(m)
          : expand(
              m.box,
              o.grow + (o.area === 'selRect' ? 0.5 : 1) * radius(o, expand(m.box, o.grow)),
            )
        : undefined
  for (let row = 0, i = 0; row < h; row++)
    for (let col = 0; col < w; col++, i += 4) {
      const x = Math.floor(b.x + ((col + 0.5) * b.width) / w),
        y = Math.floor(b.y + ((row + 0.5) * b.height) / h)
      if (x < 0 || y < 0 || x >= s.size.width || y >= s.size.height) continue
      const a = read(x + 0.5, y + 0.5, rgb),
        j = r ? index(r.box, x, y) : -1,
        view = v?.view
      const original =
        view === 'ptOriginal' ||
        view === 'ptSample' ||
        view === 'ptProtected' ||
        ((view === 'ptVertical' || view === 'ptHorizontal') &&
          (view === 'ptVertical' ? col / w : row / h) < v!.split !== v!.swap)
      const coverage = r?.coverage[j] ?? 0,
        weight = original ? 0 : coverage,
        out = weight + (1 - weight) * a
      for (let k = 0; k < 3; k++) {
        const raw = rgb[k]! * 255
        const final =
          weight && out && r ? (r.rgb[j * 3 + k]! * weight + raw * a * (1 - weight)) / out : raw
        data[i + k] = view === 'difference' ? Math.abs(final - raw) : final
      }
      data[i + 3] = view === 'difference' ? 255 : 255 * out
      if (!d || !m || !v) continue
      const target = r ? r.requested[j] : at(m, x, y),
        conf = r?.confidence[j] ?? 0
      let tint = 0,
        opacity = 0.54
      if ((original && v.overlay) || view === 'ptSample') {
        if (a === 1 && !target && area && sampling(d, x, y, area)) {
          tint = 0x39d98a
          opacity = v.opacity / 100
        }
      }
      if (view === 'ptUsage' && r) {
        const n = r.usage[index(r.field, x, y)]
        if (n) {
          tint = n > 2 ? 0xffb84d : 0x48c8ff
          opacity = 0.8
        }
      }
      if (target && (original || v.highlight)) {
        tint = 0xffb84d
        opacity = 0.6
      }
      if (target && (view === 'ptConfidence' || (v.low && conf < 150))) {
        tint = conf > 188 ? 0x39d98a : conf >= 150 ? 0xffdc55 : 0xff5252
        opacity = 0.8
      }
      if (v.weak && at(v.weak, x, y)) tint = 0xd452ff
      if (
        (((original && v.protect) || view === 'ptProtected') &&
          d.protection &&
          at(d.protection, x, y)) ||
        (target && r && !coverage && o?.opacity)
      )
        tint = 0xff5252
      if (tint) {
        for (let k = 0; k < 3; k++)
          data[i + k] = data[i + k]! * (1 - opacity) + ((tint >>> (16 - 8 * k)) & 255) * opacity
        data[i + 3] = Math.max(150, data[i + 3]!)
      }
    }
  g.putImageData(im, 0, 0)
}
// Paint only a straight RGBA overlay. The stage underneath already holds the backdrop.
export function ghost(c: HTMLCanvasElement, s: Snapshot, b: Bounds, d: Draft, r?: FillResult) {
  const { width: w, height: h } = c,
    g = c.getContext('2d')!,
    im = g.createImageData(w, h),
    data = im.data,
    m = d.selection!,
    o = d.o
  const read = s.sample('clNearest'),
    map = transform(m.box, o),
    rgb: RGB = [0, 0, 0]
  for (let row = 0, i = 0; row < h; row++)
    for (let col = 0; col < w; col++, i += 4) {
      const x = Math.floor(b.x + ((col + 0.5) * b.width) / w),
        y = Math.floor(b.y + ((row + 0.5) * b.height) / h)
      if (r) {
        const j = index(r.box, x, y)
        if (r.requested[j] && !r.coverage[j] && o.opacity) {
          data[i] = 255
          data[i + 3] = 130
          continue
        }
        if (!r.coverage[j]) continue
        for (let k = 0; k < 3; k++) data[i + k] = r.rgb[j * 3 + k]!
        data[i + 3] = r.coverage[j]! * 255
      } else {
        const p = map.read(x + 0.5, y + 0.5),
          v = o.mode === 'ptSource' ? at(m, x, y) : alpha(m, p.x, p.y, o.aa)
        if (!v) continue
        const a = read(p.x, p.y, rgb)
        for (let k = 0; k < 3; k++) data[i + k] = rgb[k]! * 255
        data[i + 3] = (a * v * o.opacity) / 100
      }
    }
  g.putImageData(im, 0, 0)
}
