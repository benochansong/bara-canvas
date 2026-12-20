import { Binary, valid, crc } from './binary'
import type { Header, Options } from './registry'
import { withDensity } from './density'
import { MiB, check } from './project/limits'

const utf8 = new TextDecoder()
export function directory(d: Binary, at: number) {
  const count = d.u16(at)
  valid(count <= 1024 && at >= 8 && at + 6 + 12 * count <= d.byteLength)
  const tags = new Map<number, number>()
  for (let i = 0; i < count; i++) {
    const p = at + 2 + i * 12
    tags.set(d.u16(p), p)
  }
  function field(id: number) {
    const p = tags.get(id)
    if (!p) return
    const type = d.u16(p + 2),
      n = d.u32(p + 4)
    const step = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type]
    valid(step && n > 0 && n * step <= 4 * MiB)
    const start = n * step <= 4 ? p + 8 : d.u32(p + 8)
    const bytes = d.part(start, n * step)
    return { n, start, type, step, bytes }
  }
  function values(id: number, max = 8192) {
    const f = field(id)
    if (!f) return []
    valid([1, 3, 4, 5].includes(f.type) && f.n <= max)
    return Array.from({ length: f.n }, (_, i) => {
      const p = f.start + i * f.step
      return f.type === 3
        ? d.u16(p)
        : f.type === 4
          ? d.u32(p)
          : f.type === 5
            ? d.u32(p) / d.u32(p + 4)
            : d.u8(p)
    })
  }
  function num(id: number, fallback = 0) {
    return values(id, 1)[0] ?? fallback
  }
  function text(id: number) {
    const b = field(id)?.bytes
    return b ? utf8.decode(b.subarray(0, 1024)).split('\0')[0]?.trim() : undefined
  }
  return { values, num, text, field, tags, next: d.u32(at + 2 + count * 12) }
}
export function readTags(h: Header, d: Binary, t: ReturnType<typeof directory>) {
  const unit = t.num(296, 2),
    factor = unit === 3 ? 2.54 : unit === 2 ? 1 : 0
  const x = t.num(282) * factor,
    y = t.num(283) * factor
  if (x > 0 && x <= 100000) h.ppi = x
  if (y > 0 && y <= 100000) h.ppiY = y
  const o = t.num(274)
  if (o >= 1 && o <= 8) h.orientation = o
  const fields = { author: 315, copyright: 33432, model: 272, software: 305, date: 306 }
  for (const [k, id] of Object.entries(fields)) {
    const value = t.text(id)
    if (value) h.metadata[k] = value
  }
  if (t.tags.has(34853)) h.metadata.gps = 'GPS'
  if (t.tags.has(34675)) h.profile = 'ICC'
  if (t.tags.has(700)) h.metadata.xmp = 'XMP'
  if (t.tags.has(33723)) h.metadata.iptc = 'IPTC'
  const sub = t.num(34665)
  if (sub) {
    const date = directory(d, sub).text(36867)
    if (date) h.metadata.date = date
  }
}
export function exif(h: Header, data: Uint8Array<ArrayBuffer>) {
  check(data.length <= 4 * MiB, 'tooLarge')
  try {
    const d = new Binary(data, data[0] === 73)
    valid(d.u16(2) === 42)
    readTags(h, d, directory(d, d.u32(4)))
    h.metadata.exif = 'EXIF'
  } catch {
    h.metadata.exif = 'EXIF (?)'
  }
}
export function xmp(h: Header, b: Uint8Array) {
  check(b.length <= 4 * MiB, 'tooLarge')
  const s = utf8.decode(b)
  h.metadata.xmp = 'XMP'
  for (const [k, tag] of [
    ['author', 'creator'],
    ['copyright', 'rights'],
  ] as const) {
    const part = s.split('<dc:' + tag + '>')[1]?.split('</dc:' + tag + '>')[0]
    const value = part?.match(/<rdf:li[^>]*>([^<]{1,1024})<\/rdf:li>/)?.[1]
    if (value)
      h.metadata[k] = value.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&')
  }
}
export function publicTags(o: Options, source: Record<string, string>) {
  const fields =
    o.policy === 'customFields'
      ? o
      : o.policy === 'keepSupported' || o.policy === 'rightsOnly'
        ? source
        : undefined
  return {
    author: o.policy === 'rightsOnly' ? '' : (fields?.author?.slice(0, 255) ?? ''),
    copyright: fields?.copyright?.slice(0, 255) ?? '',
  }
}
export async function stamp(blob: Blob, o: Options, source: Record<string, string>) {
  const b = await withDensity(blob, o.ppi)
  const { author, copyright } = publicTags(o, source)
  if (!author && !copyright) return b
  const escape = (s: string) =>
    s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const xml =
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    (author
      ? '<dc:creator><rdf:Seq><rdf:li>' + escape(author) + '</rdf:li></rdf:Seq></dc:creator>'
      : '') +
    (copyright
      ? '<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">' +
        escape(copyright) +
        '</rdf:li></rdf:Alt></dc:rights>'
      : '') +
    '</rdf:Description></rdf:RDF></x:xmpmeta>'
  const jpeg = o.format === 'jpeg'
  const data = new TextEncoder().encode(
    (jpeg ? 'http://ns.adobe.com/xap/1.0/\0' : 'XML:com.adobe.xmp\0\0\0\0\0') + xml,
  )
  const chunk = new Binary(new Uint8Array(data.length + (jpeg ? 4 : 12)), false)
  if (jpeg) {
    chunk.w16(0, 0xffe1)
    chunk.w16(2, data.length + 2)
    chunk.bytes.set(data, 4)
  } else {
    chunk.w32(0, data.length)
    chunk.w32(4, 0x69545874)
    chunk.bytes.set(data, 8)
    chunk.w32(data.length + 8, crc(chunk.part(4, 4 + data.length)))
  }
  const at = jpeg ? 20 : 33
  return new Blob([b.slice(0, at), chunk.bytes, b.slice(at)], { type: b.type })
}
