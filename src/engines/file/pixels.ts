import { Binary, valid, supported } from './binary'
import { header, mime, type Options } from './registry'
export function bmp(d: Binary, icon = false) {
  const start = icon ? 0 : 14
  const dib = d.u32(start),
    width = d.i32(start + 4),
    height = d.i32(start + 8) / (icon ? 2 : 1),
    bits = d.u16(start + 14),
    compression = d.u32(start + 16)
  supported(
    [40, 52, 56, 108, 124].includes(dib) && [24, 32].includes(bits) && [0, 3].includes(compression),
  )
  valid(d.u16(start + 12) === 1)
  const offset = icon ? dib : d.u32(10)
  const stride = Math.ceil((width * bits) / 32) * 4,
    end = offset + stride * Math.abs(height)
  const mask = start + 40
  if (compression === 3)
    supported(
      bits === 32 &&
        offset >= mask + 12 &&
        d.u32(mask) === 0xff0000 &&
        d.u32(mask + 4) === 0xff00 &&
        d.u32(mask + 8) === 255,
    )
  const alpha =
    bits === 32 && (icon || (compression === 3 && dib >= 56 && d.u32(mask + 12) === 0xff000000))
  const h = header('bmp', width, Math.abs(height), { alpha })
  valid(
    offset >= start + dib &&
      end <= d.byteLength &&
      (icon || (d.u32(2) >= end && d.u32(2) <= d.byteLength)),
  )
  if (!icon && d.i32(38) > 0) h.ppi = d.i32(38) * 0.0254
  function pixels() {
    const out = new Uint8ClampedArray(width * h.height * 4)
    let anyAlpha = false
    for (let y = 0; y < h.height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4,
          p = offset + (height > 0 ? h.height - y - 1 : y) * stride + (x * bits) / 8
        out[i] = d.u8(p + 2)
        out[i + 1] = d.u8(p + 1)
        out[i + 2] = d.u8(p)
        out[i + 3] = alpha ? d.u8(p + 3) : 255
        if (out[i + 3]) anyAlpha = true
      }
    if (icon && (!alpha || !anyAlpha)) {
      const row = Math.ceil(width / 32) * 4
      valid(end + row * h.height <= d.byteLength)
      for (let y = 0; y < h.height; y++)
        for (let x = 0; x < width; x++)
          out[(y * width + x) * 4 + 3] =
            d.u8(end + (height > 0 ? h.height - y - 1 : y) * row + (x >> 3)) & (128 >> (x % 8))
              ? 0
              : 255
    }
    return new ImageData(out, width, h.height)
  }
  return { h, pixels }
}
export function tga(d: Binary) {
  const type = d.u8(2),
    width = d.u16(12),
    height = d.u16(14),
    step = d.u8(16) / 8,
    flags = d.u8(17),
    offset = 18 + d.u8(0)
  supported(
    !d.u8(1) &&
      [2, 10].includes(type) &&
      [3, 4].includes(step) &&
      flags < 64 &&
      (!(flags & 15) || (step === 4 && (flags & 15) === 8)),
  )
  const h = header('tga', width, height, { alpha: (flags & 15) === 8 })
  valid(offset + (type === 2 ? width * height * step : step + 1) <= d.byteLength)
  function pixels() {
    const out = new Uint8ClampedArray(width * height * 4)
    let i = 0,
      p = offset
    while (i < width * height) {
      const packet = type === 10 ? d.u8(p++) : 0,
        n = (packet & 127) + 1
      valid(i + n <= width * height)
      for (let j = 0; j < n; j++, i++) {
        const x = i % width,
          y = Math.floor(i / width),
          k = ((flags & 32 ? y : height - 1 - y) * width + (flags & 16 ? width - 1 - x : x)) * 4
        out[k] = d.u8(p + 2)
        out[k + 1] = d.u8(p + 1)
        out[k + 2] = d.u8(p)
        out[k + 3] = h.alpha ? d.u8(p + 3) : 255
        if (packet < 128 || j === n - 1) p += step
      }
    }
    return new ImageData(out, width, height)
  }
  return { h, pixels }
}
export function writePixels({ data, width, height }: ImageData, o: Options) {
  const isBmp = o.format === 'bmp',
    step = isBmp || !o.alpha ? 3 : 4,
    rle = !isBmp && o.compression
  const row = isBmp ? Math.ceil((width * 3) / 4) * 4 : width * step
  const b = new Binary(
    new Uint8Array(isBmp ? 54 + row * height : 18 + (row + (rle ? width : 0)) * height),
  )
  let p = isBmp ? 54 : 18
  if (isBmp) {
    b.w16(0, 0x4d42)
    b.w32(2, b.byteLength)
    b.w32(10, 54)
    b.w32(14, 40)
    b.w32(18, width)
    b.w32(22, height)
    b.w16(26, 1)
    b.w16(28, 24)
    b.w32(34, row * height)
    b.w32(38, Math.round(o.ppi / 0.0254))
    b.w32(42, Math.round(o.ppi / 0.0254))
  } else {
    b.bytes[2] = rle ? 10 : 2
    b.w16(12, width)
    b.w16(14, height)
    b.bytes[16] = step * 8
    b.bytes[17] = (o.bottom ? 0 : 32) + (step === 4 ? 8 : 0)
  }
  const words = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4)
  for (let y = 0; y < height; y++) {
    const base = (isBmp || o.bottom ? height - 1 - y : y) * width
    let x = 0
    while (x < width) {
      let n = 1
      const run = rle && x + 1 < width && words[base + x] === words[base + x + 1]
      if (rle) {
        while (
          n < 128 &&
          x + n < width &&
          (run
            ? words[base + x] === words[base + x + n]
            : x + n + 1 === width || words[base + x + n] !== words[base + x + n + 1])
        )
          n++
        b.bytes[p++] = (run ? 128 : 0) + n - 1
      }
      for (let j = 0; j < (run ? 1 : n); j++) {
        const k = (base + x + j) * 4
        b.bytes[p++] = data[k + 2]!
        b.bytes[p++] = data[k + 1]!
        b.bytes[p++] = data[k]!
        if (step === 4) b.bytes[p++] = data[k + 3]!
      }
      x += n
    }
    if (isBmp) p += row - width * 3
  }
  return new Blob([b.part(0, p)], { type: mime(o.format) })
}
