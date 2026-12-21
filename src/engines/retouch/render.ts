import type { Layer } from '../../core/layer/model'
import { coverage, inDocument } from '../clipboard/mask'
import { mul, bounds, mapQuad, rect, type Matrix } from '../transform/matrix'
import { operator } from './color'

// Work on the already-composited backdrop, inside the current tile / group.
// No opaque gray pixels outside the document or on transparent silhouettes.
export function applyRetouch(g: CanvasRenderingContext2D, l: Layer) {
  const r = l.retouch,
    m = l.pasteMask,
    alpha = l.opacity * l.fillOpacity
  if (!r || !m || m.enabled === false || !alpha || (!m.inverted && m.pixels?.count === 0)) return
  const { a, b, c, d, e, f } = g.getTransform(),
    screen: Matrix = [a, c, e, b, d, f, 0, 0, 1]
  const mask = inDocument(l, m),
    read = coverage(mask, screen),
    adjust = operator(r.settings, alpha, r.gray, l.blendMode === 'overlay')
  const tr = mul(screen, mask.transform)
  let x = 0,
    y = 0,
    right = g.canvas.width,
    bottom = g.canvas.height
  if (!mask.inverted && mask.pixels && !tr[6] && !tr[7]) {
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
        if (data[i + 3] && adjust(data, data, i, read(x + u + 0.5, y + v + 0.5))) changed = true
      }
    if (changed) g.putImageData(frame, x, y)
  }
}
