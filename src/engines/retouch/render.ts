import { type FilterField, offset, mix } from '../local/filter'
import type { Layer } from '../../core/layer/model'
import { coverage, inDocument } from '../clipboard/mask'
import { mul, bounds, mapQuad, rect, type Matrix } from '../transform/matrix'
import { operator } from './color'

// Work on the already-composited backdrop, inside the current tile / group.
// No opaque gray pixels outside the document or on transparent silhouettes.
export function applyRetouch(g: CanvasRenderingContext2D, l: Layer, field?: FilterField) {
  const r = l.retouch,
    m = l.pasteMask,
    alpha = l.opacity * l.fillOpacity
  const settings = l.localFilter?.settings
  if (
    (!r && !(field && settings)) ||
    !m ||
    m.enabled === false ||
    !alpha ||
    (m.density === 1 && !m.inverted && m.pixels?.count === 0)
  )
    return
  const { a, b, c, d, e, f } = g.getTransform(),
    screen: Matrix = [a, c, e, b, d, f, 0, 0, 1]
  const mask = inDocument(l, m),
    read = coverage(mask, screen),
    back = g.getTransform().inverse(),
    adjust = r ? operator(r.settings, alpha, r.gray, l.blendMode === 'overlay') : undefined
  const tr = mul(screen, mask.transform)
  let x = 0,
    y = 0,
    right = g.canvas.width,
    bottom = g.canvas.height
  if (mask.density === 1 && !mask.feather && !mask.inverted && mask.pixels && !tr[6] && !tr[7]) {
    const box = mask.pixels.box
    const area = bounds(mapQuad(tr, rect(box, box)))
    x = Math.max(0, Math.floor(area.x))
    y = Math.max(0, Math.floor(area.y))
    right = Math.min(right, Math.ceil(area.x + area.width))
    bottom = Math.min(bottom, Math.ceil(area.y + area.height))
  }
  if (x >= right) return
  for (; y < bottom; y += 128) {
    const frame = g.getImageData(x, y, right - x, Math.min(bottom - y, 128)),
      data = frame.data
    let changed = false
    for (let v = 0, i = 0; v < frame.height; v++)
      for (let u = 0; u < frame.width; u++, i += 4) {
        const sx = x + u + 0.5,
          sy = y + v + 0.5,
          w = read(sx, sy)
        if (!w) continue
        if (adjust && data[i + 3] && adjust(data, data, i, w)) changed = true
        if (settings && field && settings.strength && (!settings.preserve || data[i + 3])) {
          const px = back.a * sx + back.c * sy + back.e,
            py = back.b * sx + back.d * sy + back.f
          if (!(
            px >= 0 &&
            py >= 0 &&
            px < field.source.size.width &&
            py < field.source.size.height
          ))
            continue
          const t = field.tile(px, py)
          if (
            mix(
              data,
              data,
              i,
              t.data,
              offset(t, px, py),
              w * alpha * settings.strength * 0.01,
              settings.preserve,
            )
          )
            changed = true
        }
      }
    if (changed) g.putImageData(frame, x, y)
  }
}
