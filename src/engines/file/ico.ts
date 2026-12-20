import { surface, toBlob } from './surface'
import { Binary, valid, supported } from './binary'
import { bmp } from './pixels'
import { header, iconSizes, mime, type Options } from './registry'
export function icon(d: Binary) {
  const count = d.u16(4)
  valid(count > 0 && count <= 64)
  const pages = Array.from({ length: count }, (_, i) => {
    const p = 6 + i * 16,
      start = d.u32(p + 12),
      n = d.u32(p + 8)
    valid(start >= 6 + count * 16 && n >= 24)
    const bytes = d.part(start, n),
      v = new Binary(bytes, false)
    const png = v.tag(1, 3) === 'PNG' && v.u32(0) === 0x89504e47
    const width = d.u8(p) || 256,
      height = d.u8(p + 1) || 256
    if (png) valid(v.u32(16) === width && v.u32(20) === height && v.tag(n - 8) === 'IEND')
    else {
      const { h } = bmp(new Binary(bytes), true)
      valid(h.width === width && h.height === height)
    }
    return { width, height, png, bytes }
  })
  const { width, height } = pages[0]!
  return {
    h: header('ico', width, height, {
      pages: pages.map(({ width, height }) => ({ width, height })),
    }),
    pages,
  }
}
export async function writeIcon(source: ImageBitmap, o: Options) {
  supported(o.icons.length > 0 && o.icons.length <= 7)
  const b = new Binary(new Uint8Array(6 + o.icons.length * 16))
  b.w16(2, 1)
  b.w16(4, o.icons.length)
  const parts: BlobPart[] = [b.bytes]
  let offset = b.byteLength
  for (const [i, s] of o.icons.entries()) {
    valid(iconSizes.includes(s))
    const c = surface(s, s),
      ctx = c.getContext('2d')!
    ctx.imageSmoothingEnabled = o.method !== 'nearest'
    ctx.imageSmoothingQuality = 'high'
    if (!o.alpha) {
      ctx.fillStyle = o.matte
      ctx.fillRect(0, 0, s, s)
    }
    const ratio = (o.fit === 'fill' ? Math.max : Math.min)(s / source.width, s / source.height)
    const w = o.fit === 'stretch' ? s : source.width * ratio,
      h = o.fit === 'stretch' ? s : source.height * ratio
    ctx.drawImage(source, (s - w) / 2, (s - h) / 2, w, h)
    const png = await toBlob(c, { type: 'image/png' })
    const p = 6 + 16 * i
    b.bytes[p] = b.bytes[p + 1] = s % 256
    b.w16(p + 4, 1)
    b.w16(p + 6, 32)
    b.w32(p + 8, png.size)
    b.w32(p + 12, offset)
    parts.push(png)
    offset += png.size
  }
  return new Blob(parts, { type: mime('ico') })
}
