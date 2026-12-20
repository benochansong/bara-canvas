import { zlibSync, unzlibSync } from 'fflate'
import { Binary, valid, supported } from './binary'
import { directory, readTags } from './metadata'
import { header, type Options } from './registry'
export function tiff(bytes: Uint8Array<ArrayBuffer>, page = 0) {
  const d = new Binary(bytes, bytes[0] === 73)
  valid(d.u16(2) === 42)
  const seen = new Set<number>()
  const pages = []
  for (let at = d.u32(4); at;) {
    valid(!seen.has(at) && seen.size < 64)
    seen.add(at)
    const t = directory(d, at)
    const { width, height } = header('tiff', t.num(256), t.num(257))
    pages.push({ width, height })
    at = t.next
  }
  const pos = [...seen][page]
  valid(pos)
  const t = directory(d, pos),
    { width, height } = pages[page]!
  const compression = t.num(259, 1),
    channels = t.num(277, 1),
    photo = t.num(262),
    extra = t.num(338)
  supported(
    [1, 8, 32946].includes(compression) &&
      t.num(284, 1) === 1 &&
      !t.tags.has(324) &&
      t.num(317, 1) === 1,
  )
  supported(
    t.values(258, 4).length === channels &&
      t.values(258, 4).every((n) => n === 8) &&
      (photo === 2
        ? [3, 4].includes(channels)
        : [0, 1].includes(photo) && [1, 2].includes(channels)),
  )
  const alpha = channels === 4 || channels === 2
  const h = header('tiff', width, height, { pages, alpha, mode: photo === 2 ? 'RGB' : 'Gray' })
  readTags(h, d, t)
  const rows = t.num(278, height),
    offsets = t.values(273),
    lengths = t.values(279)
  valid(
    rows > 0 && offsets.length === Math.ceil(height / rows) && offsets.length === lengths.length,
  )
  let total = 0
  const strips = offsets.map((p, i) => {
    const n = lengths[i]!,
      expected = Math.min(rows, height - i * rows) * width * channels
    total += n
    valid(total <= bytes.length && n > 0 && (compression !== 1 || n === expected))
    return { data: d.part(p, n), expected }
  })
  function pixels() {
    const out = new Uint8ClampedArray(width * height * 4)
    let k = 0
    for (const { data, expected } of strips) {
      const raw = compression === 1 ? data : unzlibSync(data, { out: new Uint8Array(expected + 1) })
      valid(raw.length === expected)
      if (compression !== 1) {
        let a = 1,
          b = 0
        for (const value of raw) {
          a = (a + value) % 65521
          b = (b + a) % 65521
        }
        valid(new Binary(data, false).u32(data.length - 4) === b * 65536 + a)
      }
      for (let i = 0; i < raw.length; i += channels) {
        const a = alpha ? raw[i + channels - 1]! : 255
        for (let c = 0; c < 3; c++) {
          const n = photo === 2 ? raw[i + c]! : photo === 1 ? raw[i]! : 255 - raw[i]!
          out[k++] = extra === 1 && a ? (n * 255) / a : n
        }
        out[k++] = a
      }
    }
    return new ImageData(out, width, height)
  }
  return { h, pixels }
}
export function writeTiff(image: ImageData, o: Options) {
  const { width: w, height: h } = image
  const z = o.compression
    ? zlibSync(new Uint8Array(image.data.buffer))
    : new Uint8Array(image.data.buffer)
  const b = new Binary(new Uint8Array(224))
  b.w16(0, 0x4949)
  b.w16(2, 42)
  b.w32(4, 8)
  const fields = [
    [256, 4, w],
    [257, 4, h],
    [258, 3, 192, 4],
    [259, 3, o.compression ? 8 : 1],
    [262, 3, 2],
    [273, 4, 224],
    [277, 3, 4],
    [278, 4, h],
    [279, 4, z.length],
    [282, 5, 200],
    [283, 5, 208],
    [284, 3, 1],
    [296, 3, 2],
    [338, 3, 2],
  ]
  b.w16(8, fields.length)
  fields.forEach(([id, type, v, n], i) => {
    const p = 10 + i * 12
    b.w16(p, id!)
    b.w16(p + 2, type!)
    b.w32(p + 4, n ?? 1)
    b.w32(p + 8, v!)
  })
  for (let i = 192; i < 200; i += 2) b.w16(i, 8)
  for (const i of [200, 208]) {
    b.w32(i, Math.round(o.ppi * 1000))
    b.w32(i + 4, 1000)
  }
  return new Blob([b.bytes, z], { type: 'image/tiff' })
}
