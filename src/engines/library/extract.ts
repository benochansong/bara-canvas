import { bound } from '../brush/pressure'
import { hasInk, validPixels, type Pixels, type Brush } from './definition'
export const sizes = [16, 32, 64, 128, 256, 512, 1024, 2048, 4096]
export function clean() {
  return {
    mode: 'gray' as Brush['type'],
    invert: false,
    brightness: 0,
    contrast: 0,
    gamma: 1,
    threshold: 50,
    remove: 'none' as 'white' | 'black' | 'none',
    trim: true,
    flipX: false,
    flipY: false,
    angle: 0,
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    feather: 0,
    sharpen: 0,
    width: 0,
    height: 0,
    aspect: true,
    nearest: false,
  }
}
export type Edit = ReturnType<typeof clean>
export const empty = (width: number, height: number): Pixels => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
})
export const luminance = (r: number, g: number, b: number) =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
export function transform(p: Pixels, e: Edit) {
  if (!validPixels(p)) throw Error('badSize')
  const { width: w, height: h, data: a } = p
  const left = Math.floor((w * e.left) / 100),
    right = w - Math.floor((w * e.right) / 100),
    top = Math.floor((h * e.top) / 100),
    bottom = h - Math.floor((h * e.bottom) / 100)
  if (right <= left || bottom <= top) throw Error('empty')
  const q = empty(right - left, bottom - top),
    b = q.data
  let x0 = q.width,
    y0 = q.height,
    x1 = -1,
    y1 = -1
  const adjust = (v: number) =>
    bound((v - 0.5) * (1 + e.contrast / 100) ** 3 + 0.5 + e.brightness / 100) ** (1 / e.gamma)
  for (let y = 0; y < q.height; y++)
    for (let x = 0; x < q.width; x++) {
      const i = 4 * ((y + top) * w + x + left),
        j = 4 * (y * q.width + x)
      const r = a[i]!,
        g = a[i + 1]!,
        blue = a[i + 2]!,
        alpha = a[i + 3]! / 255
      if (!alpha) continue
      const l = luminance(r, g, blue),
        v = adjust(l)
      let c =
        e.mode === 'gray'
          ? 1 - v
          : e.mode === 'inverse'
            ? v
            : e.mode === 'threshold'
              ? +(v <= e.threshold / 100)
              : 1
      if (e.invert && e.mode !== 'color') c = 1 - c
      if (e.mode === 'alpha') c = e.invert ? 1 - adjust(alpha) : adjust(alpha)
      else c *= alpha
      c *= e.remove === 'white' ? 1 - l : e.remove === 'black' ? l : 1
      if (e.mode === 'color') {
        for (let k = 0; k < 3; k++) {
          const value = adjust(a[i + k]! / 255)
          b[j + k] = 255 * (e.invert ? 1 - value : value)
        }
      } else b[j] = b[j + 1] = b[j + 2] = 255
      b[j + 3] = 255 * c
      if (b[j + 3]) {
        x0 = Math.min(x0, x)
        y0 = Math.min(y0, y)
        x1 = Math.max(x1, x)
        y1 = Math.max(y1, y)
      }
    }
  if (x1 < 0) throw Error('empty')
  if (!e.trim) {
    x0 = y0 = 0
    x1 = q.width - 1
    y1 = q.height - 1
  }
  const cw = x1 - x0 + 1,
    ch = y1 - y0 + 1
  const theta = (e.angle * Math.PI) / 180,
    cos = Math.cos(theta),
    sin = Math.sin(theta)
  const rw = Math.ceil(Math.abs(cw * cos) + Math.abs(ch * sin) - 1e-8),
    rh = Math.ceil(Math.abs(cw * sin) + Math.abs(ch * cos) - 1e-8)
  const ratio = e.width
    ? e.width / rw
    : e.height
      ? e.height / rh
      : Math.min(1, 512 / Math.max(rw, rh))
  const width = e.width || Math.max(1, Math.round(rw * ratio)),
    height = e.height || Math.max(1, Math.round(rh * ratio))
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    Math.max(width, height) > 4096
  )
    throw Error('badSize')
  const out = empty(width, height)
  const sx = rw / width,
    sy = rh / height,
    n = e.nearest
      ? 1
      : Math.min(
          8,
          Math.ceil(Math.max(sx, sy)),
          Math.max(1, Math.floor(4096 / Math.max(width, height))),
        )
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let r = 0,
        g = 0,
        blue = 0,
        a = 0
      for (let dy = 0; dy < n; dy++)
        for (let dx = 0; dx < n; dx++) {
          const rx = (x + (dx + 0.5) / n - width / 2) * sx,
            ry = (y + (dy + 0.5) / n - height / 2) * sy
          const u = (cos * rx + sin * ry) * (e.flipX ? -1 : 1) + cw / 2,
            v = (cos * ry - sin * rx) * (e.flipY ? -1 : 1) + ch / 2
          if (u < 0 || u >= cw || v < 0 || v >= ch) continue
          const ix = e.nearest ? Math.floor(u) : Math.floor(u - 0.5),
            iy = e.nearest ? Math.floor(v) : Math.floor(v - 0.5)
          const nx = e.nearest ? 0 : u - 0.5 - ix,
            ny = e.nearest ? 0 : v - 0.5 - iy
          for (let j = 0; j <= (ny ? 1 : 0); j++)
            for (let i = 0; i <= (nx ? 1 : 0); i++) {
              const k =
                4 * ((y0 + bound(iy + j, 0, ch - 1)) * q.width + x0 + bound(ix + i, 0, cw - 1))
              const w = b[k + 3]! * (i ? nx : 1 - nx) * (j ? ny : 1 - ny)
              a += w
              r += b[k]! * w
              g += b[k + 1]! * w
              blue += b[k + 2]! * w
            }
        }
      if (a) {
        const i = 4 * (y * width + x)
        out.data[i] = r / a
        out.data[i + 1] = g / a
        out.data[i + 2] = blue / a
        out.data[i + 3] = a / (n * n)
      }
    }
  if (e.feather || e.sharpen) {
    const a = out.data,
      copy = new Uint8ClampedArray(width * height)
    for (let pass = 0; pass < Math.max(1, e.feather); pass++) {
      for (let i = 0; i < copy.length; i++) copy[i] = a[i * 4 + 3]!
      for (let i = 0; i < copy.length; i++) {
        const v = copy[i]!,
          avg =
            (4 * v +
              (i % width === 0 ? 0 : copy[i - 1]!) +
              (i % width === width - 1 ? 0 : copy[i + 1]!) +
              (copy[i - width] ?? 0) +
              (copy[i + width] ?? 0)) /
            8
        a[i * 4 + 3] = (e.feather ? avg : v) + (pass ? 0 : ((v - avg) * e.sharpen) / 25)
      }
    }
  }
  if (!hasInk(out.data)) throw Error('empty')
  return out
}
