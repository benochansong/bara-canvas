import { defaults } from '../brush/profile'
import { Stroke } from '../brush/engine'
import { point } from '../brush/input'
import { eraseTool } from '../brush/drawing'
import { identity } from '../transform/matrix'
import type { Loaded } from './definition'
import type { Catalog } from './catalog'
export function swatch(v: Loaded, w: number, h: number, tip = false, seed = v.brush.previewSeed) {
  const { brush: b } = v,
    tool = b.tool,
    remove = eraseTool(tool)
  const d = tip ? defaults() : b.dynamics,
    m = b.material
  const size = tip
    ? Math.min(w, h) * 0.78
    : Math.min(b.settings.size, h * (m.scatter.on ? 0.34 : 0.67))
  const s = { ...b.settings, size: Math.max(1, size) }
  const colors =
    b.category === 'nature' && m.shape !== 'cloud' && m.shape !== 'petal'
      ? ['#76e3a0', '#dcffa1']
      : b.category === 'effects'
        ? ['#ffd699', '#ff8278']
        : ['#d4eaff', '#76bcfc']
  const style = {
    ...v,
    brush: tip
      ? {
          ...b,
          material: {
            ...m,
            scatter: { ...m.scatter, on: false },
            scale: 0,
            rotation: 0,
            flip: false,
          },
        }
      : b,
    background: { hex: colors[1]!, alpha: 100 },
  }
  const stroke = new Stroke(
    {
      width: w,
      height: h,
      doc: { width: w, height: h },
      tool,
      settings: s,
      style,
      dynamics: { d, seed, zoom: 1, pressure: b.pressure },
      matrix: identity,
      locked: false,
      mask: false,
      read: (_k, _x, _y, width, height) =>
        new Uint8ClampedArray(width * height * 4).fill(remove ? 255 : 0),
    },
    s,
    { hex: colors[0]!, alpha: 100 },
  )
  const single = tip || m.single
  for (let i = 0; i <= (single ? 0 : 56); i++) {
    const u = single ? 0.5 : i / 56,
      p = single ? 1 : 0.18 + 0.82 * Math.sin(Math.PI * u)
    const x = w * (0.12 + 0.76 * u),
      y = h * (0.5 + (tip || remove ? 0 : 0.18 * Math.sin(u * Math.PI * 2)))
    stroke.path.add({
      ...point({ x, y }),
      pointerType: 'pen',
      raw: p,
      pressure: p,
      time: i * 9,
      tiltX: 35,
      twist: 175 * u,
    })
  }
  stroke.path.finish()
  stroke.flush()
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  if (remove) {
    g.fillStyle = 'white'
    g.fillRect(0, 0, w, h)
  }
  for (const t of stroke.updated.values())
    g.putImageData(new ImageData(t.data, t.width, t.height), t.x, t.y)
  return c
}
const cache = new Map<string, HTMLCanvasElement>()
let memory = 0
export const thumbBytes = () => memory
export function thumbnail(v: Loaded, size: number, mode: Catalog['view'], save = true) {
  const b = v.brush,
    key = [
      b.id,
      b.revision,
      ...Object.values(v.assets).map((a) => a.id + '-' + a.revision),
      size,
      mode,
      b.previewSeed,
    ].join('/')
  const old = save ? cache.get(key) : undefined
  if (old) {
    cache.delete(key)
    cache.set(key, old)
    return old
  }
  const c = document.createElement('canvas'),
    w = (c.width = size * 2),
    h = (c.height = size)
  const g = c.getContext('2d')!
  if (mode !== 'stroke' && mode !== 'compact') {
    const v1 = mode === 'tip' ? h : Math.floor(h * 0.72)
    g.drawImage(swatch(v, v1, v1, true), mode === 'tip' ? (w - v1) / 2 : 0, (h - v1) / 2)
  }
  if (mode !== 'tip') {
    const offset = mode === 'stroke' || mode === 'compact' ? 0 : Math.floor(h * 0.72)
    g.drawImage(swatch(v, w - offset, h, false), offset, 0)
  }
  if (save) {
    const bytes = w * h * 4
    while (cache.size && (memory + bytes > 16 * 1024 ** 2 || cache.size >= 256)) {
      const k = cache.keys().next().value!,
        a = cache.get(k)!
      memory -= a.width * a.height * 4
      cache.delete(k)
    }
    memory += bytes
    cache.set(key, c)
  }
  return c
}
