import { zipSync, type Zippable } from 'fflate'
import { check, MAX_ARCHIVE, MAX_ENTRIES, MiB, pathRule, type Entries } from './limits'

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c
})
function crc32(data: Uint8Array) {
  let crc = 0xffffffff
  for (const b of data) crc = crcTable[(crc ^ b) & 255]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
export interface ZipPolicy {
  paths: RegExp
  min: number
  max: number
  bytes: number
}
const project: ZipPolicy = { paths: pathRule, min: 6, max: MAX_ENTRIES, bytes: MAX_ARCHIVE }
export function pack(files: Entries, policy = project) {
  const count = Object.keys(files).length
  if (policy !== project) check(count >= policy.min && count <= policy.max)
  const input: Zippable = {}
  let total = 0
  for (const [path, data] of Object.entries(files)) {
    check(policy.paths.test(path))
    total += data.length
    check(total <= policy.bytes, 'tooLarge')
    // Raster PNGs are already compressed.
    input[path] = [data, { level: path.endsWith('.json') ? 6 : 0 }]
  }
  const zip = zipSync(input)
  check(zip.byteLength <= policy.bytes, 'tooLarge')
  return zip
}

interface Part {
  path: string
  start: number
  end: number
  size: number
  method: number
  crc: number
}
export function directory(buffer: ArrayBuffer, policy = project) {
  const dv = new DataView(buffer)
  const u16 = (n: number) => dv.getUint16(n, true)
  const u32 = (n: number) => dv.getUint32(n, true)
  const footer = dv.byteLength - 22
  check(footer >= 0)
  check(dv.byteLength <= policy.bytes, 'tooLarge')
  check(u32(footer) === 0x06054b50 && u32(footer + 4) === 0 && u16(footer + 20) === 0)
  const count = u16(footer + 10)
  check(count >= policy.min && count <= policy.max && u16(footer + 8) === count)
  const central = u32(footer + 16)
  check(central + u32(footer + 12) === footer)
  const name = (at: number, n: number) =>
    new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(buffer, at, n))
  const parts: Part[] = []
  let cursor = central,
    total = 0,
    local = 0
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= footer && u32(cursor) === 0x02014b50)
    const method = u16(cursor + 10),
      flags = u16(cursor + 8),
      crc = u32(cursor + 16)
    const packed = u32(cursor + 20),
      size = u32(cursor + 24),
      length = u16(cursor + 28)
    check((flags & ~0x806) === 0 && (method === 0 || method === 8) && u16(cursor + 34) === 0)
    check(u16(cursor + 30) === 0 && u16(cursor + 32) === 0 && length <= 96)
    const path = name(cursor + 46, length)
    check(policy.paths.test(path) && !parts.some((p) => p.path === path))
    total += size
    check(
      size > 0 &&
        packed > 0 &&
        total <= policy.bytes &&
        size <= packed * 200 &&
        (!path.endsWith('.json') ||
          size <= (path === 'document.json' ? 16 : path === 'layers.json' ? 8 : 2) * MiB) &&
        (path !== 'preview.png' || size <= 2 * MiB),
      'tooLarge',
    )
    check(method !== 0 || packed === size)
    check(u32(cursor + 42) === local && local + 30 <= central && u32(local) === 0x04034b50)
    check(
      u16(local + 6) === flags &&
        u16(local + 8) === method &&
        u32(local + 14) === crc &&
        u32(local + 18) === packed &&
        u32(local + 22) === size,
    )
    check(u16(local + 26) === length && u16(local + 28) === 0 && name(local + 30, length) === path)
    const start = local + 30 + length,
      end = start + packed
    check(end <= central)
    parts.push({ path, start, end, size, method, crc })
    local = end
    cursor += 46 + length
  }
  check(local === central && cursor === footer)
  return parts
}

// Allow only the ZIP subset emitted by this format. Bound actual output independently of the header.
async function inflate(input: Uint8Array<ArrayBuffer>, size: number) {
  const reader = new Blob([input])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const bytes = new Uint8Array(size)
  let offset = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      check(offset + value.length <= size, 'tooLarge')
      bytes.set(value, offset)
      offset += value.length
    }
    check(offset === size)
    return bytes
  } finally {
    await reader.cancel().catch(() => {})
  }
}
export async function unpack(
  buffer: ArrayBuffer,
  policy = project,
  signal?: AbortSignal,
): Promise<Entries> {
  const files: Entries = {}
  for (const part of directory(buffer, policy)) {
    signal?.throwIfAborted()
    const raw = new Uint8Array(buffer, part.start, part.end - part.start)
    const bytes = part.method === 0 ? raw : await inflate(raw, part.size)
    check(crc32(bytes) === part.crc, 'integrityError')
    files[part.path] = bytes
  }
  return files
}
