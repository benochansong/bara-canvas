import { type V } from '../math'
import {
  type Dimension,
  type Table,
  type Stack,
  stack,
  meta,
  lutSchema,
  table,
  count,
  zero,
  white,
  pixels,
  index,
  endian,
  requireValue,
} from './model'
export const portable = ['blut', 'blutpack', 'blutstack'] as const
export type Portable = (typeof portable)[number]
export const maxBytes = 160 * 1024 ** 2
const enc = new TextEncoder(),
  dec = new TextDecoder('utf-8', { fatal: true })
export function pack(format: Portable, items: Stack[]) {
  requireValue(
    portable.includes(format) &&
      items.length &&
      items.length <= 160 &&
      (format === 'blutpack' || items.length === 1),
  )
  const buffers: Uint8Array[] = []
  let bytes = 0
  const manifest = enc.encode(
    JSON.stringify({ format, version: 1, items: items.map((v) => lutSchema.parse(v)) }, (_, v) => {
      if (!(v instanceof ArrayBuffer)) return v
      const info = { offset: bytes, length: v.byteLength }
      bytes += v.byteLength
      requireValue(bytes <= maxBytes)
      buffers.push(endian(new Uint8Array(v)))
      return info
    }),
  )
  requireValue(manifest.length <= 2 ** 20 && bytes + manifest.length + 8 <= maxBytes)
  const file = new Uint8Array(bytes + manifest.length + 8)
  file.set(enc.encode('BLUT'))
  new DataView(file.buffer).setUint32(4, manifest.length, true)
  file.set(manifest, 8)
  let cursor = manifest.length + 8
  for (const a of buffers) {
    file.set(a, cursor)
    cursor += a.length
  }
  return file
}
export function unpack(file: Uint8Array, expected?: Portable) {
  requireValue(
    file.length >= 8 && file.length <= maxBytes && dec.decode(file.subarray(0, 4)) === 'BLUT',
  )
  const n = new DataView(file.buffer, file.byteOffset).getUint32(4, true)
  requireValue(n <= 2 ** 20 && n + 8 <= file.length)
  let cursor = 0
  const o = JSON.parse(dec.decode(file.subarray(8, n + 8)), (k, v) => {
    if (k !== 'data') return v
    requireValue(
      v.offset === cursor &&
        Number.isSafeInteger(v.length) &&
        v.length > 0 &&
        v.length <= 36 * 1024 ** 2 &&
        v.length % 4 === 0,
    )
    const i = n + 8 + cursor
    cursor += v.length
    requireValue(cursor + n + 8 <= file.length)
    return endian(file.subarray(i, i + v.length)).buffer
  })
  requireValue(
    cursor + n + 8 === file.length &&
      o.version === 1 &&
      portable.includes(o.format) &&
      (!expected || expected === o.format) &&
      Array.isArray(o.items) &&
      o.items.length &&
      o.items.length <= 160 &&
      (o.format === 'blutpack' || o.items.length === 1),
  )
  return (o.items as unknown[]).map((v) => lutSchema.parse(v))
}
const split = (s: string) => s.trim().split(/\s+/)
function numbers(s: string, n: number) {
  const values = split(s)
  requireValue(
    values.length === n &&
      values.every((k) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(k)),
  )
  const a = values.map(Number)
  requireValue(a.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e6))
  return a
}
const rows = function* (s: string) {
  requireValue(s.length <= maxBytes && !s.includes('\0'))
  for (const m of s.matchAll(/[^\n\r]+/g)) {
    requireValue(m[0].length <= 8192)
    const line = m[0].replace(/\s*#.*$/, '').trim()
    if (line) yield line
  }
}
export function cube(text: string) {
  let name = 'Imported',
    type: Dimension = '3D',
    size = 0,
    min = zero,
    max = white,
    data: Float32Array<ArrayBuffer> | undefined,
    offset = 0
  const seen = new Set<string>()
  for (const s of rows(text)) {
    const [key] = split(s)
    if (/^[a-z]/i.test(s)) {
      requireValue(!offset && !seen.has(key!))
      seen.add(key!)
      const val = s.slice(key!.length).trim()
      switch (key) {
        case 'TITLE':
          requireValue(/^"[^"]+"$/.test(val))
          name = val.slice(1, -1)
          break
        case 'LUT_1D_SIZE':
        case 'LUT_3D_SIZE':
          requireValue(!data, 'Combined LUT')
          type = key === 'LUT_1D_SIZE' ? '1D' : '3D'
          size = numbers(val, 1)[0]!
          data = new Float32Array(3 * count(type, size))
          break
        case 'DOMAIN_MIN':
          min = numbers(val, 3) as V
          break
        case 'DOMAIN_MAX':
          max = numbers(val, 3) as V
          break
        default:
          throw Error('Header')
      }
    } else {
      requireValue(data && offset < data.length)
      data.set(numbers(s, 3), offset)
      offset += 3
    }
  }
  requireValue(data && offset === data.length)
  return { ...table(name, type, size, data.buffer, min, max), source: 'CUBE' }
}
export type External = 'cube' | 'spi1d' | 'spi3d' | '3dl'
const reverse = (i: number, n: number) =>
  index(Math.floor(i / (n * n)), Math.floor(i / n) % n, i % n, n)
export function external(text: string, fmt: External, depth = 12) {
  if (fmt === 'cube') return cube(text)
  const it = rows(text),
    next = () => {
      const s = it.next().value
      requireValue(typeof s === 'string')
      return s
    }
  let n: number,
    min = zero,
    max = white,
    c = 3
  const d: Dimension = fmt === 'spi1d' ? '1D' : '3D'
  if (fmt === 'spi1d') {
    requireValue(/^Version\s+1$/.test(next()))
    const value = (k: string, count: number) => {
      const s = next()
      requireValue(s.startsWith(k + ' '))
      return numbers(s.slice(k.length), count)
    }
    const [a, b] = value('From', 2)
    min = [a!, a!, a!]
    max = [b!, b!, b!]
    n = value('Length', 1)[0]!
    c = value('Components', 1)[0]!
    requireValue((c === 1 || c === 3) && next() === '{')
  } else if (fmt === 'spi3d') {
    requireValue(/^SPILUT\s+1\.0$/.test(next()) && /^3\s+3$/.test(next()))
    const dims = numbers(next(), 3)
    n = dims[0]!
    requireValue(dims.every((x) => x === n))
  } else {
    const s = next()
    n = split(s).length
    count('3D', n)
    const axis = numbers(s, n),
      top = axis[n - 1]!
    requireValue(
      [8, 10, 12, 16].includes(depth) &&
        top >= n - 1 &&
        axis.every((x, i) => x === Math.round((i * top) / (n - 1))),
      '3DL mesh',
    )
  }
  const len = count(d, n),
    data = new Float32Array(len * 3),
    seen = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    const v = numbers(next(), fmt === 'spi3d' ? 6 : c)
    if (fmt === 'spi3d') {
      const [r, g, b] = v
      requireValue(v.slice(0, 3).every((x) => Number.isInteger(x) && x >= 0 && x < n))
      const k = index(r!, g!, b!, n)
      requireValue(!seen[k / 3])
      seen[k / 3] = 1
      data.set(v.slice(3), k)
    } else if (fmt === '3dl') {
      requireValue(v.every((x) => Number.isInteger(x) && x >= 0 && x < 2 ** depth))
      data.set(
        v.map((x) => x / (2 ** depth - 1)),
        reverse(i, n),
      )
    } else data.set(c === 1 ? [v[0]!, v[0]!, v[0]!] : v, 3 * i)
  }
  if (fmt === 'spi1d') requireValue(next() === '}')
  requireValue(it.next().done)
  return { ...table('Imported ' + fmt, d, n, data.buffer, min, max), source: fmt }
}
export function write(
  l: Table,
  fmt: External = 'cube',
  precision = 9,
  depth = 12,
  uniform = false,
) {
  meta.parse(l)
  const { type, size: n, min, max } = l,
    data = pixels(l)
  requireValue(Number.isInteger(precision) && precision >= 8 && precision <= 12)
  const safe = (s: string) => s.replace(/["#\r\n]/g, ' '),
    out: string[] = [],
    triple = (v: V) => v.join(' ')
  if (fmt === 'cube')
    out.push(
      'TITLE "' + safe(l.name) + '"',
      '# ' + l.input + ' → ' + l.output + ' ' + safe(l.description),
      'LUT_' + type + '_SIZE ' + n,
      'DOMAIN_MIN ' + triple(min),
      'DOMAIN_MAX ' + triple(max),
    )
  else if (fmt === 'spi1d') {
    requireValue(type === '1D' && min.every((x) => x === min[0]) && max.every((x) => x === max[0]))
    out.push('Version 1', 'From ' + min[0] + ' ' + max[0], 'Length ' + n, 'Components 3', '{')
  } else {
    requireValue(type === '3D' && min.every((x) => x === 0) && max.every((x) => x === 1))
    if (fmt === '3dl') {
      requireValue([8, 10, 12, 16].includes(depth) && data.every((x) => x >= 0 && x <= 1))
      out.push(
        Array.from({ length: n }, (_, i) =>
          uniform ? i * Math.floor(1023 / (n - 1)) : Math.round((i * 1023) / (n - 1)),
        ).join(' '),
      )
    } else out.push('SPILUT 1.0', '3 3', [n, n, n].join(' '))
  }
  for (let i = 0; i < data.length / 3; i++) {
    const k = fmt === 'cube' || fmt === 'spi1d' ? i * 3 : reverse(i, n)
    const prefix =
      fmt === 'spi3d' ? [Math.floor(i / (n * n)), Math.floor(i / n) % n, i % n, ''].join(' ') : ''
    out.push(
      prefix +
        [data[k]!, data[k + 1]!, data[k + 2]!]
          .map((x) => (fmt === '3dl' ? Math.round(x * (2 ** depth - 1)) : x.toFixed(precision)))
          .join(' '),
    )
  }
  if (fmt === 'spi1d') out.push('}')
  const text = out.join('\n') + '\n'
  requireValue(text.length <= maxBytes)
  return text
}
export function importFile(name: string, bytes: Uint8Array, depth = 12): Stack[] {
  const ext = name.split('.').at(-1)!.toLowerCase()
  requireValue(bytes.length <= maxBytes)
  if (portable.includes(ext as Portable)) return unpack(bytes, ext as Portable)
  requireValue(['cube', 'spi1d', 'spi3d', '3dl'].includes(ext))
  return [stack(external(dec.decode(bytes), ext as External, depth))]
}
