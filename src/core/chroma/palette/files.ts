import {
  bookSchema,
  check,
  palette,
  paletteSchema,
  swatch,
  visible,
  type Palette,
  type Swatch,
} from './model'
import { bytes, decode, map, mapped, normalized, rgbSpace, type Color, type Space } from '../math'
import { format, hex, parse, fromHex } from '../text'
import { decodeASE, encodeASE } from './ase'
import { migrate, type Data } from './storage'
export const formats = [
  'bpalette',
  'bcolorlib',
  'JSON',
  'CSS',
  'SCSS',
  'JS',
  'TS',
  'HEX',
  'RGB',
  'RGBA',
  'Normalized RGBA',
  'OKLCH',
  'Unity',
  'Unreal',
  'Three.js',
  'GPL',
  'ASE',
  'CSV',
  'TXT',
  'SVG',
  'PNG',
] as const
export type Format = (typeof formats)[number]
export const native = (p: Palette | Palette[]) =>
  JSON.stringify({
    format: Array.isArray(p) ? 'BARA_LIBRARY' : 'BARA_PALETTE',
    version: 1,
    payload: Array.isArray(p) ? bookSchema.parse(p) : paletteSchema.parse(p),
  })
export const backup = (d: Data) => JSON.stringify({ format: 'BARA_BACKUP', version: 1, payload: d })
const quote = (v: string) => '"' + v.replace(/[\n\r]/g, ' ').replaceAll('"', '""') + '"'
const clean = (s: string) => s.replace(/[\n\r]/g, ' ')
const csv = (line: string) => {
  const row: string[] = []
  let field = '',
    quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (c === ',' && !quoted) {
      row.push(field)
      field = ''
    } else field += c
  }
  check(!quoted)
  row.push(field)
  return row
}
type Loaded = { items: Palette[]; skipped: number; restore?: Data }
export function loadFile(filename: string, bytes: Uint8Array): Loaded {
  check(bytes.length <= 64 * 1024 ** 2)
  const ext = filename.split('.').pop()?.toLowerCase(),
    title = filename.replace(/\.[^.]+$/, '').slice(0, 128) || 'Import'
  const finish = (items: Palette[], skipped = 0) => {
    check(items.length > 0)
    return { items: bookSchema.parse(items), skipped }
  }
  if (ext === 'ase') {
    const r = decodeASE(bytes, title)
    return finish([r.value], r.skipped)
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim(),
    lines = text.split(/\r?\n/)
  const list: Swatch[] = []
  let name = title,
    columns = 0
  if (['json', 'bpalette', 'bcolorlib'].includes(ext ?? '')) {
    const obj = JSON.parse(text)
    if (obj.version !== undefined) check(obj.version === 1)
    if (obj.format === 'BARA_BACKUP' && obj.version === 1) {
      const d = migrate(obj.payload)
      return { items: d.user, restore: d, skipped: 0 }
    }
    if (obj.format === 'BARA_LIBRARY' && obj.version === 1) return finish(obj.payload)
    if (obj.format === 'BARA_PALETTE' && obj.version === 1) return finish([obj.payload])
    check(ext === 'json' && (Array.isArray(obj) || Array.isArray(obj.colors)))
    for (const row of Array.isArray(obj) ? obj : obj.colors) {
      if (typeof row === 'string') list.push(swatch(parse(row)))
      else {
        const c = row.value ? parse(row.value) : row.hex ? fromHex(row.hex) : normalized(row.rgb)
        list.push(swatch(c, row.name, row.role))
      }
    }
    if (typeof obj.name === 'string') name = obj.name
  } else if (ext === 'gpl') {
    check(lines.shift() === 'GIMP Palette')
    for (const raw of lines) {
      const l = raw.trim()
      if (!l || l.startsWith('#')) continue
      if (l.startsWith('Name:')) {
        name = l.slice(5).trim()
        continue
      }
      if (l.startsWith('Columns:')) {
        columns = Number(l.slice(8))
        check(Number.isInteger(columns) && columns >= 0 && columns <= 256)
        continue
      }
      const m = /^(\d+)\s+(\d+)\s+(\d+)(?:\s+(.*))?$/.exec(l)
      check(m)
      list.push(swatch(normalized([+m[1]!, +m[2]!, +m[3]!]), m[4]))
    }
  } else if (ext === 'css') {
    for (const m of text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;{}]+)/g))
      list.push(swatch(parse(m[2]!), m[1]))
  } else if (ext === 'csv') {
    for (const l of lines) {
      const [n, v, r] = csv(l)
      if (n?.toLowerCase() === 'name' && ['hex', 'color'].includes(v?.toLowerCase() ?? '')) continue
      check(n && v)
      list.push(swatch(parse(v), n, r || 'Custom'))
    }
  } else {
    check(ext === 'txt' || ext === 'hex')
    for (const token of text.split(/[\s,;]+/).filter(Boolean))
      list.push(swatch(fromHex(token.startsWith('#') ? token : '#' + token)))
  }
  check(list.length)
  const p = palette(name, 'user', list)
  if (columns) p.metadata.columns = String(columns)
  return finish([p])
}
export function names(list: Swatch[], include = true) {
  const used = new Set<string>()
  return list.map((c, i) => {
    const stem =
      'color_' +
        (include
          ? c.name
              .normalize('NFKC')
              .replace(/[^a-zA-Z0-9_]+/g, '_')
              .replace(/^_+|_+$/g, '')
              .toLowerCase()
          : '') || 'color'
    const base = stem === 'color_' ? stem + (i + 1) : stem
    let key = base,
      n = 2
    while (used.has(key)) key = base + '_' + n++
    used.add(key)
    return key
  })
}
export const serializeColor = (c: Color, target: Space) => {
  const v = mapped(c, 'reduce', target)
  if (target === 'srgb') return hex(v, v.a < 1)
  return format(v, target === 'display-p3' ? 'Display P3' : 'Linear RGB')
}
export const defaults = { alpha: true, names: true, codes: true, space: 'srgb' as Space }
export function output(p: Palette, f: Format, o = defaults): string | Uint8Array {
  if (f === 'bpalette') return native(p)
  if (f === 'bcolorlib') return native([p])
  const list = visible(p).map((c) => ({ ...c, color: o.alpha ? c.color : { ...c.color, a: 1 } }))
  check(list.length)
  if (f === 'ASE') return encodeASE({ ...p, swatches: list })
  const keys = names(list, o.names)
  const tokens = list.map((c, i) => ({
    key: keys[i]!,
    name: o.names ? c.name : keys[i]!,
    value: serializeColor(c.color, o.space),
    role: c.role,
  }))
  if (f === 'JSON')
    return JSON.stringify(
      { format: 'BARA_TOKENS', version: 1, name: p.name, space: o.space, colors: tokens },
      null,
      2,
    )
  const rows = list
    .map((c, i) => {
      const { name, value, key } = tokens[i]!,
        v = mapped(c.color),
        alpha = v.a
      const lin = map(v.v, decode),
        vec = [...rgbSpace(mapped(c.color, 'reduce', o.space).v, o.space), alpha]
      switch (f) {
        case 'CSS':
          return '  --' + key + ': ' + value + ';'
        case 'SCSS':
          return '$' + key + ': ' + value + ';'
        case 'TS':
        case 'JS':
          return (
            'export const ' +
            key +
            ' = ' +
            JSON.stringify(value) +
            (f === 'TS' ? ' as const' : '') +
            ';'
          )
        case 'CSV':
          return [name, value, c.role].map((x) => quote(/^[=+@-]/.test(x) ? "'" + x : x)).join(',')
        case 'GPL':
          return bytes(v).join(' ') + '\t' + clean(name)
        case 'RGB':
          return format(v, 'rgb')
        case 'RGBA':
          return format(v, 'rgba')
        case 'Normalized RGBA':
          return JSON.stringify(vec)
        case 'OKLCH':
          return format(v, 'oklch')
        case 'Unity':
          return 'new Color(' + [...v.v, alpha].map((x) => x.toFixed(7) + 'f').join(', ') + ')'
        case 'Unreal':
          return 'FLinearColor(' + [...lin, alpha].map((x) => x.toFixed(7) + 'f').join(', ') + ')'
        case 'Three.js':
          return 'new THREE.Color(' + lin.join(', ') + ')'
        default:
          return hex(v, alpha !== 1)
      }
    })
    .join('\n')
  if (f === 'CSS') return ':root {\n' + rows + '\n}'
  if (f === 'CSV') return 'Name,Color,Role\n' + rows
  if (f === 'GPL')
    return (
      'GIMP Palette\nName: ' +
      clean(p.name) +
      '\nColumns: ' +
      (/^\d{1,2}$/.test(p.metadata.columns ?? '') ? p.metadata.columns : 8) +
      '\n# BARA CHROMA\n' +
      rows
    )
  return rows
}
