import { zlibSync, unzlibSync } from 'fflate'
import { crc, supported, valid } from '../file/binary'
import { check } from '../file/project/limits'
import type { Size } from '../../core/types/geometry'

export type Image = Size & { data: Uint8Array }
export function size(s: Size) {
  check(
    Number.isInteger(s.width) &&
      Number.isInteger(s.height) &&
      s.width > 0 &&
      s.height > 0 &&
      s.width <= 8192 &&
      s.height <= 8192,
    'invalidSize',
  )
  return s.width * s.height
}
const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
function chunk(name: string, body: Uint8Array) {
  const d = new Uint8Array(body.length + 12),
    v = new DataView(d.buffer)
  v.setUint32(0, body.length)
  d.set(new TextEncoder().encode(name), 4)
  d.set(body, 8)
  v.setUint32(8 + body.length, crc(d.subarray(4, body.length + 8)))
  return d
}
function join(parts: Uint8Array[]) {
  const data = new Uint8Array(parts.reduce((n, b) => n + b.length, 0))
  let pos = 0
  for (const part of parts) {
    data.set(part, pos)
    pos += part.length
  }
  return data
}
// Data textures are straight bytes. Canvas alpha conversion and color profiles must never intervene.
export function png(image: Image, kind: 1 | 3 | 4 = 4) {
  const { width: w, height: h, data } = image
  valid(data.length === size(image) * 4)
  const header = new Uint8Array(13),
    view = new DataView(header.buffer)
  view.setUint32(0, w)
  view.setUint32(4, h)
  header[8] = 8
  header[9] = kind === 4 ? 6 : kind === 3 ? 2 : 0
  const stride = w * kind + 1,
    raw = new Uint8Array(stride * h)
  for (let y = 0; y < h; y++) {
    let dest = y * stride + 1
    raw[dest - 1] = 1
    for (let x = 0, i = y * w * 4; x < w; x++, i += 4)
      for (let k = 0; k < kind; k++) raw[dest++] = data[i + k]! - (x ? data[i + k - 4]! : 0)
  }
  return join([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', zlibSync(raw, { level: 4 })),
    chunk('IEND', new Uint8Array()),
  ])
}
function paeth(a: number, b: number, c: number) {
  const x = Math.abs(b - c),
    y = Math.abs(a - c),
    z = Math.abs(a + b - 2 * c)
  return x <= y && x <= z ? a : y <= z ? b : c
}
function adler(d: Uint8Array) {
  let a = 1,
    b = 0
  for (let i = 0; i < d.length;) {
    const end = Math.min(i + 5552, d.length)
    for (; i < end; i++) {
      a += d[i]!
      b += a
    }
    a %= 65521
    b %= 65521
  }
  return (b * 65536 + a) >>> 0
}
export function decode(d: Uint8Array): Image {
  valid(d.length >= 57 && signature.every((v, i) => d[i] === v))
  const view = new DataView(d.buffer, d.byteOffset, d.byteLength),
    w = view.getUint32(16),
    h = view.getUint32(20),
    type = d[25]!,
    n = size({ width: w, height: h })
  const count = [1, 0, 3, 1, 2, 0, 4][type]
  supported(d[24] === 8 && count && d[26] === 0 && d[27] === 0 && d[28] === 0)
  let palette: Uint8Array | undefined,
    alpha: Uint8Array | undefined,
    done = false
  const blocks: Uint8Array[] = []
  for (let i = 8; i + 12 <= d.length;) {
    const length = view.getUint32(i),
      t = String.fromCharCode(...d.subarray(i + 4, i + 8)),
      end = i + 8 + length
    valid(end + 4 <= d.length && crc(d.subarray(i + 4, end)) === view.getUint32(end))
    const bytes = d.subarray(i + 8, end)
    if (i === 8) valid(t === 'IHDR' && length === 13)
    else if (t === 'IDAT') {
      valid(type !== 3 || !!palette)
      blocks.push(bytes)
    } else if (t === 'PLTE') {
      valid(
        !palette &&
          !alpha &&
          !blocks.length &&
          type !== 0 &&
          type !== 4 &&
          length > 0 &&
          length <= 768 &&
          length % 3 === 0,
      )
      palette = bytes
    } else if (t === 'tRNS') {
      valid(
        !alpha &&
          !blocks.length &&
          ((type === 3 && palette && length <= palette.length / 3) ||
            (type === 0 && length === 2) ||
            (type === 2 && length === 6)),
      )
      alpha = bytes
    } else if (t === 'IEND') {
      valid(length === 0 && end + 4 === d.length)
      done = true
      break
    } else supported(t[0] !== t[0]!.toUpperCase() && t !== 'acTL')
    i = end + 4
  }
  valid(done && blocks.length > 0)
  const compressed = join(blocks),
    stride = w * count,
    total = h * (stride + 1)
  const raw = unzlibSync(compressed, { out: new Uint8Array(total + 1) })
  valid(
    raw.length === total &&
      adler(raw) === new DataView(compressed.buffer).getUint32(compressed.length - 4),
  )
  const data = new Uint8Array(n * 4)
  for (let y = 0, i = 0, j = 0; y < h; y++) {
    const filter = raw[i++]!
    valid(filter <= 4)
    for (let x = 0; x < stride; x++, i++) {
      const a = x < count ? 0 : raw[i - count]!,
        b = y ? raw[i - stride - 1]! : 0,
        c = y && x >= count ? raw[i - stride - 1 - count]! : 0
      raw[i] =
        raw[i]! +
        (filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? (a + b) >>> 1
                : paeth(a, b, c))
    }
    for (let t = i - stride; t < i; t += count, j += 4) {
      const v = raw[t]!
      if (type === 3) {
        valid(palette && v * 3 + 2 < palette.length)
        for (let k = 0; k < 3; k++) data[j + k] = palette[v * 3 + k]!
        data[j + 3] = alpha?.[v] ?? 255
      } else {
        for (let k = 0; k < 3; k++) data[j + k] = raw[t + (count < 3 ? 0 : k)]!
        data[j + 3] =
          count % 2 === 0
            ? raw[t + count - 1]!
            : alpha &&
                alpha.length === 2 * count &&
                alpha.every((b, k) => b === (k % 2 ? raw[t + (k >>> 1)] : 0))
              ? 0
              : 255
      }
    }
  }
  return { width: w, height: h, data }
}
