import { valid, supported, Binary, crc } from './binary'
import { check, MiB } from './project/limits'
import { header, registry, type Header } from './registry'
import { bmp, tga } from './pixels'
import { icon } from './ico'
import { tiff } from './tiff'
import { exif, xmp } from './metadata'

function png(d: Binary) {
  valid(d.u32(4) === 0x0d0a1a0a && d.u32(8) === 13 && d.tag(12) === 'IHDR')
  const type = d.u8(25),
    depth = d.u8(24)
  valid([1, 2, 4, 8, 16].includes(depth) && [0, 2, 3, 4, 6].includes(type))
  const h = header('png', d.u32(16), d.u32(20), {
    alpha: type === 4 || type === 6,
    mode: type === 3 ? 'Indexed' : type === 0 || type === 4 ? 'Gray' : 'RGB',
    depth,
  })
  let idat = false,
    meta = 0,
    count = 0
  for (let i = 8; i < d.byteLength;) {
    const n = d.u32(i),
      tag = d.tag(i + 4),
      p = i + 8
    valid(++count <= 65536 && crc(d.part(i + 4, n + 4)) === d.u32(p + n))
    if (tag === 'IDAT') idat = true
    else {
      meta += n
      check(meta <= 8 * MiB, 'tooLarge')
    }
    if (tag === 'tRNS') h.alpha = true
    if (tag === 'acTL') {
      h.frames = d.u32(p)
      valid(h.frames > 0 && h.frames <= 4096)
    }
    if (tag === 'pHYs' && n === 9 && d.u8(p + 8) === 1) {
      h.ppi = d.u32(p) * 0.0254
      h.ppiY = d.u32(p + 4) * 0.0254
    }
    if (tag === 'iCCP') h.profile = 'ICC'
    if (tag === 'sRGB') h.profile = 'sRGB'
    if (tag === 'eXIf') exif(h, d.part(p, n))
    if (tag === 'iTXt' && n > 22 && d.tag(p, 17) === 'XML:com.adobe.xmp')
      xmp(h, d.part(p + 22, n - 22))
    i = p + n + 4
    if (tag === 'IEND') {
      valid(idat && n === 0 && i === d.byteLength)
      return h
    }
  }
  throw Error('decodeError')
}

function jpeg(d: Binary) {
  const h = header('jpeg', 1, 1)
  let found = false,
    scan = false,
    i = 2
  while (i + 4 <= d.byteLength && i < 16 * MiB) {
    valid(d.u8(i++) === 255)
    while (d.u8(i) === 255) i++
    const marker = d.u8(i++),
      n = d.u16(i),
      p = i + 2
    valid(n >= 2 && i + n <= d.byteLength)
    if ([192, 193, 194].includes(marker)) {
      const channels = d.u8(p + 5)
      valid([1, 3, 4].includes(channels) && n === 8 + channels * 3 && d.u8(p) === 8)
      Object.assign(
        h,
        header('jpeg', d.u16(p + 3), d.u16(p + 1), {
          metadata: h.metadata,
          mode: channels === 1 ? 'Gray' : channels === 4 ? 'CMYK' : 'RGB',
        }),
      )
      found = true
    }
    if (marker === 224 && n >= 16 && d.tag(p) === 'JFIF' && !h.ppi) {
      const unit = d.u8(p + 7),
        factor = unit === 1 ? 1 : unit === 2 ? 2.54 : 0
      if (factor) {
        h.ppi = d.u16(p + 8) * factor
        h.ppiY = d.u16(p + 10) * factor
      }
    }
    if (marker === 225 && n >= 8 && d.tag(p) === 'Exif') exif(h, d.part(p + 6, n - 8))
    if (marker === 225 && n >= 31 && d.tag(p) === 'http') xmp(h, d.part(p + 29, n - 31))
    if (marker === 226 && n >= 14 && d.tag(p, 11) === 'ICC_PROFILE') h.profile = 'ICC'
    if (marker === 237) h.metadata.iptc = 'APP13'
    if (marker === 218) {
      scan = true
      break
    }
    i += n
  }
  valid(found && scan && d.u16(d.byteLength - 2) === 0xffd9)
  return h
}
function webp(b: Binary) {
  const d = new Binary(b.bytes)
  valid(d.tag(8) === 'WEBP' && d.u32(4) + 8 === d.byteLength)
  let h: Header | undefined,
    frames = 0,
    image = false,
    count = 0
  for (let i = 12; i < d.byteLength;) {
    const tag = d.tag(i),
      p = i + 8,
      n = d.u32(i + 4)
    valid(p + n <= d.byteLength && ++count < 65536)
    const dim = (at: number) => d.u16(at) + 65536 * d.u8(at + 2) + 1
    if (tag === 'VP8X') {
      valid(n === 10)
      h = header('webp', dim(p + 4), dim(p + 7), { alpha: !!(d.u8(p) & 16) })
    }
    if (tag === 'VP8 ' || tag === 'VP8L') {
      const lossless = tag === 'VP8L'
      valid(
        lossless
          ? n >= 5 && d.u8(p) === 47
          : n >= 10 && d.u8(p + 3) === 157 && d.u16(p + 4) === 0x2a01,
      )
      const bits = d.u32(p + 1)
      const frame = header(
        'webp',
        lossless ? 1 + (bits & 16383) : d.u16(p + 6) & 16383,
        lossless ? 1 + ((bits >>> 14) & 16383) : d.u16(p + 8) & 16383,
        { alpha: lossless && !!(bits & 0x10000000) },
      )
      if (h) valid(h.width === frame.width && h.height === frame.height)
      else h = frame
      h.metadata.codec = tag.trim()
      image = true
    }
    if (tag === 'ANMF') {
      valid(h && n > 16 && ++frames <= 4096 && dim(p + 6) <= h.width && dim(p + 9) <= h.height)
    }
    if (h && tag === 'ICCP') h.profile = 'ICC'
    if (h && tag === 'EXIF') exif(h, d.part(p, n))
    if (h && tag === 'XMP ') xmp(h, d.part(p, n))
    i = p + n + (n % 2)
  }
  valid(h && (image || frames))
  h.frames = frames || 1
  return h
}
function gif(d: Binary) {
  const h = header('gif', d.u16(6), d.u16(8), { alpha: false, mode: 'Indexed' })
  const palette = (v: number) => (v & 128 ? 6 << (v & 7) : 0)
  let i = 13 + palette(d.u8(10)),
    frames = 0
  while (i < d.byteLength) {
    const code = d.u8(i++)
    if (code === 59) {
      valid(frames)
      h.frames = frames
      return h
    }
    if (code === 44) {
      valid(
        ++frames <= 4096 &&
          d.u16(i) + d.u16(i + 4) <= h.width &&
          d.u16(i + 2) + d.u16(i + 6) <= h.height,
      )
      i += 10 + palette(d.u8(i + 8))
    } else {
      valid(code === 33)
      if (d.u8(i++) === 249 && d.u8(i + 1) & 1) h.alpha = true
    }
    while (d.u8(i)) i += 1 + d.u8(i)
    i++
  }
  throw Error('decodeError')
}
function avif(d: Binary) {
  valid(d.u32(0) >= 16 && d.u32(0) <= 512 && d.tag(8, d.u32(0) - 8).includes('avif'))
  supported(d.tag(8) !== 'avis')
  let h: Header | undefined,
    alpha = false,
    profile: string | undefined,
    depth = 8,
    count = 0,
    media = false
  function boxes(i: number, end: number, level: number) {
    valid(level < 6)
    while (i < end) {
      const n = d.u32(i) || end - i,
        tag = d.tag(i + 4),
        p = i + 8
      valid(n >= 8 && i + n <= end && ++count < 8192)
      if (['meta', 'iprp', 'ipco'].includes(tag))
        boxes(p + (tag === 'meta' ? 4 : 0), i + n, level + 1)
      if (tag === 'mdat' || tag === 'idat') media = true
      if (tag === 'ispe') {
        valid(n >= 20)
        const size = header('avif', d.u32(p + 4), d.u32(p + 8))
        if (!h || size.width * size.height > h.width * h.height) h = size
      }
      if (tag === 'pixi' && n >= 14) depth = Math.max(depth, d.u8(p + 5))
      if (tag === 'auxC') alpha = true
      if (tag === 'colr') profile = ['prof', 'rICC'].includes(d.tag(p)) ? 'ICC' : d.tag(p)
      i += n
    }
  }
  boxes(0, d.byteLength, 0)
  valid(h && media)
  return { ...h, depth, alpha, profile }
}
export function psdHeader(d: Binary) {
  supported(d.u16(4) === 1 && d.u16(22) === 8 && d.u16(24) === 3 && [3, 4].includes(d.u16(12)))
  const h = header('psd', d.u32(18), d.u32(14))
  let i = 30 + d.u32(26)
  const resources = d.u32(i),
    end = i + 4 + resources
  check(resources <= 16 * MiB, 'tooLarge')
  i += 4
  while (i < end) {
    valid(d.tag(i) === '8BIM')
    const id = d.u16(i + 4),
      name = d.u8(i + 6)
    i += 6 + 2 * Math.ceil((name + 1) / 2)
    const length = d.u32(i)
    if (id === 1039) h.profile = 'ICC'
    if (id === 1005 && length === 16) {
      h.ppi = d.u32(i + 4) / 65536
      h.ppiY = d.u32(i + 12) / 65536
    }
    i += 4 + length + (length % 2)
  }
  valid(i === end)
  const length = d.u32(i),
    after = i + 4 + length
  valid(after <= d.byteLength)
  if (length && d.u32(i + 4)) {
    valid(d.u32(i + 4) + 4 <= length)
    h.layers = Math.abs(d.getInt16(i + 8))
    check(h.layers <= 256, 'tooLarge')
  }
  if (after < d.byteLength) supported(d.u16(after) <= 1)
  else h.metadata.composite = 'none'
  return h
}
export function detect(bytes: Uint8Array<ArrayBuffer>): Header {
  const d = new Binary(bytes, false),
    l = new Binary(bytes)
  if (bytes.length < 4) throw Error('unsupported')
  switch (d.tag(0)) {
    case '\x89PNG':
      return png(d)
    case '8BPS':
      return psdHeader(d)
    case 'RIFF':
      return webp(d)
    case 'II*\0':
    case 'MM\0*':
      return tiff(bytes).h
    case 'GIF8':
      valid(['7a', '9a'].includes(d.tag(4, 2)))
      return gif(l)
    case '\0\0\x01\0':
      return icon(l).h
  }
  if (d.u16(0) === 0xffd8) return jpeg(d)
  if (d.tag(0, 2) === 'BM') return bmp(l).h
  if (bytes.length >= 16 && d.tag(4) === 'ftyp') return avif(d)
  if (bytes.length >= 18 && [2, 10].includes(d.u8(2))) return tga(l).h
  throw Error('unsupported')
}
export function identify(h: Header, file: File) {
  const entry = registry[h.format]
  const ext = file.name.split('.').pop()!.toLowerCase()
  h.mismatch =
    !entry.extensions.includes(ext) ||
    (!!file.type &&
      ![
        'application/octet-stream',
        entry.mime,
        ...(h.format === 'ico' ? ['image/vnd.microsoft.icon'] : []),
      ].includes(file.type))
  return h
}
