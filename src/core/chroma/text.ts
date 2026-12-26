import { color, normalized, bytes, coords, read, type V, type Color, type Model } from './math'
export const formats = [
  'HEX',
  'HEX α',
  'rgb',
  'rgba',
  'hsl',
  'hwb',
  'lab',
  'lch',
  'oklab',
  'oklch',
  'sRGB 0–1',
  'Linear RGB',
  'Display P3',
  'JSON',
] as const
export type Format = (typeof formats)[number]
const token = /^[+-]?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i
export const numberText = (n: number, d = 6) => String(+n.toFixed(d))
export function hex(c: Color, alpha = false) {
  return (
    '#' +
    [...bytes(c), ...(alpha ? [Math.round(c.a * 255)] : [])]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}
export function fromHex(s: string, a = 1) {
  const raw = s.trim()
  if (!/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(raw)) throw Error('chromaHex')
  let v = raw.slice(1)
  if (v.length < 5) v = [...v].map((x) => x + x).join('')
  const n = (i: number) => parseInt(v.slice(i, i + 2), 16)
  return normalized([n(0), n(2), n(4)], v.length === 8 ? n(6) / 255 : a)
}
export function format(c: Color, f: Format) {
  const alpha = numberText(c.a),
    tail = c.a === 1 ? '' : ' / ' + alpha
  const values = (v: V) => v.map((n) => numberText(n)).join(' ')
  switch (f) {
    case 'JSON':
      return JSON.stringify({ model: 'rgb', space: 'srgb', components: c.v, alpha: c.a })
    case 'HEX':
    case 'HEX α':
      return hex(c, f === 'HEX α')
    case 'rgb':
      return 'rgb(' + bytes(c).join(' ') + tail + ')'
    case 'rgba':
      return 'rgba(' + bytes(c).join(', ') + ', ' + alpha + ')'
    case 'sRGB 0–1':
      return c.v.map((n) => numberText(n)).join(', ')
    case 'Linear RGB':
      return 'color(srgb-linear ' + values(coords(c, 'rgb', 'linear-srgb')) + tail + ')'
    case 'Display P3':
      return 'color(display-p3 ' + values(coords(c, 'rgb', 'display-p3')) + tail + ')'
    default:
      return (
        f +
        '(' +
        coords(c, f)
          .map((n, i) => numberText(n) + (i > 0 && (f === 'hsl' || f === 'hwb') ? '%' : ''))
          .join(' ') +
        tail +
        ')'
      )
  }
}
function invalid(): never {
  throw Error('chromaSyntax')
}
export function parse(text: string): Color {
  if (text.length > 2048) invalid()
  const raw = text.trim()
  if (raw.startsWith('#')) return fromHex(raw)
  if (raw.startsWith('{')) {
    const obj = JSON.parse(raw)
    if (
      obj?.model !== 'rgb' ||
      obj.space !== 'srgb' ||
      !Array.isArray(obj.components) ||
      typeof obj.alpha !== 'number'
    )
      invalid()
    return color(obj.components as V, obj.alpha)
  }
  const num = (s: string, max = 1, min = 0) => {
    const n = Number(s)
    if (!token.test(s) || !Number.isFinite(n) || n < min || n > max) invalid()
    return n
  }
  const percent = (s: string) => (s.endsWith('%') ? num(s.slice(0, -1), 100) : invalid())
  const match = /^([a-z]+)\(([^()]*)\)$/.exec(raw.toLowerCase())
  if (!match) {
    const v = raw.split(',').map((s) => num(s.trim(), 1e4, -1e4))
    return color(v as V)
  }
  let m = match[1]!,
    body = match[2]!.trim()
  const comma = body.includes(',')
  if (comma && (!['rgb', 'rgba', 'hsl', 'hsla'].includes(m) || body.includes('/'))) invalid()
  if (m === 'hsla') m = 'hsl'
  if (m === 'rgba') m = 'rgb'
  let space: 'srgb' | 'linear-srgb' | 'display-p3' = 'srgb'
  if (m === 'color') {
    const name = body.split(/\s+/)[0]!
    if (name !== 'srgb-linear' && name !== 'display-p3' && name !== 'srgb') invalid()
    space = name === 'srgb-linear' ? 'linear-srgb' : name
    body = body.slice(name.length).trim()
  }
  const parts = body.split(/\s*\/\s*/)
  if (parts.length > 2) invalid()
  const v = comma ? body.split(/\s*,\s*/) : parts[0]!.split(/\s+/)
  const av = comma && v.length === 4 ? v.pop() : parts[1]
  if (v.length !== 3) invalid()
  const a = av === undefined ? 1 : av.endsWith('%') ? percent(av) / 100 : num(av)
  const angle = (s: string) => num(s.replace(/deg$/, ''), 1e7, -1e7)
  if (m === 'rgb') {
    if (comma && v.some((s) => s.endsWith('%')) && !v.every((s) => s.endsWith('%'))) invalid()
    return color(v.map((s) => (s.endsWith('%') ? percent(s) / 100 : num(s, 255) / 255)) as V, a)
  }
  if (m === 'hsl' || m === 'hwb') return read(m, [angle(v[0]!), percent(v[1]!), percent(v[2]!)], a)
  if (m === 'color') return read('rgb', v.map((s) => num(s, 1e4, -1e4)) as V, a, space)
  if (!['lab', 'lch', 'oklab', 'oklch'].includes(m)) invalid()
  const max = m.startsWith('ok') ? 1 : 100,
    polar = m.endsWith('ch')
  return read(
    m as Model,
    [
      v[0]!.endsWith('%') ? (percent(v[0]!) * max) / 100 : num(v[0]!, max),
      num(v[1]!, 1e4, polar ? 0 : -1e4),
      polar ? angle(v[2]!) : num(v[2]!, 1e4, -1e4),
    ],
    a,
  )
}
