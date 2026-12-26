import { z } from 'zod'
import { format, parse } from '../text'
import { coords, type Color } from '../math'
import { css } from '../gradient/files'
import { type Book, type Gradient, type Value, empty, token, uid, ensure } from './model'
import { bookSchema, Resolver, validate, family } from './graph'
import { globalValue } from './properties'
export const types = [
  'btheme',
  'bthemepack',
  'btokens',
  'JSON',
  'CSS',
  'SCSS',
  'JavaScript',
  'TypeScript',
  'DTCG',
  'Tailwind',
  'Normalized RGBA',
  'Linear RGB',
  'Unity',
  'Unreal',
  'Three.js',
] as const
export const formats = [
  'HEX',
  'HEX α',
  'rgb',
  'rgba',
  'hsl',
  'oklch',
  'Display P3',
  'Linear RGB',
] as const
export type Type = (typeof types)[number]
const native = z.strictObject({
  format: z.enum(['btheme', 'bthemepack', 'btokens']),
  version: z.literal(1),
  book: bookSchema,
})
export function portable(b: Book, type: Type = 'bthemepack', id = b.active, flatten = false): Book {
  const r = new Resolver(b),
    ids = id ? [id] : []
  const themes = type === 'btokens' ? [] : type === 'btheme' ? family(r.themes, ids) : b.themes
  const current = themes.find((t) => t.id === id)?.id
  const resolved = (g: Gradient, ids: string[]) => ({
    g: globalValue(r.gradient(g.g.id, ids)!, ids, r),
    stops: [],
  })
  return {
    ...b,
    refs: [],
    scopes: [],
    active: current,
    defaultTheme: themes.some((t) => t.id === b.defaultTheme) ? b.defaultTheme : current,
    themes: flatten
      ? themes.map((t) => ({
          ...t,
          parent: undefined,
          values: b.tokens.map((v) => ({ token: v.id, color: r.resolve(v.id, [t.id]).color })),
          gradients: b.gradients.map((g) => resolved(g, [t.id])),
        }))
      : themes,
    tokens: flatten
      ? b.tokens.map((v) => ({
          ...v,
          derive: undefined,
          brand: undefined,
          color: r.resolve(v.id, ids).color,
        }))
      : b.tokens,
    gradients: flatten ? b.gradients.map((g) => resolved(g, ids)) : b.gradients,
  }
}
function names(initial: string[]) {
  const used = new Set(initial.map((n) => n.toLowerCase())),
    counter = new Map<string, number>()
  return (name: string, sep = ' ') => {
    const k = name.toLowerCase()
    let s = name,
      i = counter.get(k) ?? 2
    while (used.has(s.toLowerCase())) s = name.slice(0, 116) + sep + i++
    used.add(s.toLowerCase())
    counter.set(k, i)
    return s
  }
}
export function merge(b: Book, incoming: Book) {
  const src = bookSchema.parse(incoming)
  const map = new Map<string, string>(),
    rename = names(b.tokens.map((v) => v.name)),
    titles = names(b.themes.map((t) => t.name))
  const id = (k: string) => {
    if (!map.has(k)) map.set(k, uid())
    return map.get(k)!
  }
  const value = <T extends Value>(v: T) =>
    v.derive
      ? {
          ...v,
          derive: {
            ...v.derive,
            base: id(v.derive.base),
            other: v.derive.other ? id(v.derive.other) : undefined,
          },
        }
      : v
  const gradient = (v: Gradient) => ({
    g: { ...v.g, id: id(v.g.id) },
    stops: v.stops.map((s) => ({ ...s, token: id(s.token) })),
  })
  const next: Book = {
    ...b,
    tokens: b.tokens.concat(
      src.tokens.map((t) => ({ ...value(t), id: id(t.id), name: rename(t.name) })),
    ),
    gradients: b.gradients.concat(src.gradients.map(gradient)),
    themes: b.themes.concat(
      src.themes.map((t) => ({
        ...t,
        id: id(t.id),
        name: titles(t.name),
        parent: t.parent ? id(t.parent) : undefined,
        values: t.values.map((v) => ({ ...value(v), token: id(v.token) })),
        gradients: t.gradients.map(gradient),
      })),
    ),
    active: src.active ? id(src.active) : b.active,
    defaultTheme: b.defaultTheme ?? (src.defaultTheme ? id(src.defaultTheme) : undefined),
  }
  return bookSchema.parse(next)
}
export const clean = (name: string) => {
  const s =
    name
      .normalize('NFKC')
      .trim()
      .replace(/[^\p{L}\d_-]+/gu, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'color'
  return /^(?:\d|__|(?:default|export|import|class|constructor|prototype|var|const|function|return|new|let)$)/.test(
    s,
  )
    ? 'c-' + s
    : s
}
export function output(
  b: Book,
  type: Type,
  f: (typeof formats)[number] = 'HEX',
  id = b.active,
  all = false,
  group?: string,
  flatten = false,
) {
  if (type.startsWith('b'))
    return {
      ext: type,
      data: JSON.stringify(
        native.parse({ format: type, version: 1, book: portable(b, type, id, flatten) }),
      ),
    }
  const r = validate(b),
    rename = names([]),
    themename = names([])
  const items = b.tokens
    .filter((t) => group === undefined || t.category === group)
    .map((t) => ({ t, key: rename(clean(t.name), '-') }))
  const gradients = new Map(
    b.gradients.map((v) => [v.g.id, rename(clean(v.g.name) + '-gradient', '-')]),
  )
  const sets = all && b.themes.length ? b.themes.map((t) => t.id) : [id]
  const values = sets.map((key, i) => {
    const ids = key ? [key] : [],
      name = themename(clean(r.themes.get(key ?? '')?.name ?? 'base'), '-')
    const obj: Record<string, unknown> = Object.create(null)
    for (const { t, key } of items) {
      const c = r.resolve(t.id, ids).color
      if (type === 'DTCG')
        obj[key] = { $type: 'color', $value: { colorSpace: 'srgb', components: c.v, alpha: c.a } }
      else if (types.indexOf(type) >= 10) {
        const v = coords(
          c,
          'rgb',
          type === 'Normalized RGBA' || type === 'Unity' ? 'srgb' : 'linear-srgb',
        )
        obj[key] = type === 'Three.js' ? v : [...v, c.a]
      } else obj[key] = format(c, f === 'HEX' && c.a !== 1 ? 'HEX α' : f)
    }
    if (type === 'CSS' || type === 'SCSS') {
      if (group === undefined)
        for (const g of b.gradients) {
          const actual = globalValue(r.gradient(g.g.id, ids)!, ids, r)
          if (['Linear', 'Radial', 'Conic', 'Angular'].includes(actual.type))
            obj[gradients.get(g.g.id)!] = css(actual)
        }
      const prefix = type === 'CSS' ? '  --' : '$' + (all ? name + '-' : '')
      const body = Object.entries(obj)
        .map(([k, v]) => prefix + k + ': ' + String(v) + ';')
        .join('\n')
      return type === 'CSS'
        ? (!i ? ':root, ' : '') + '[data-theme="' + name + '"] {\n' + body + '\n}'
        : body
    }
    return [name, obj] as const
  })
  if (type === 'CSS' || type === 'SCSS') return { ext: type.toLowerCase(), data: values.join('\n') }
  const map = Object.fromEntries(values as (readonly [string, object])[]),
    result = all ? map : Object.values(map)[0]
  const js = type === 'TypeScript' || type === 'JavaScript',
    tail = type === 'Tailwind'
  return {
    ext: type === 'TypeScript' ? 'ts' : js || tail ? 'js' : 'json',
    data:
      (js ? 'export const colors = ' : tail ? 'export default ' : '') +
      JSON.stringify(tail ? { theme: { extend: { colors: result } } } : result, null, 2) +
      (type === 'TypeScript' ? ' as const' : '') +
      (js || tail ? ';' : ''),
  }
}
export function decode(data: string): Book {
  ensure(data.length < 32 * 1024 ** 2)
  const b = empty()
  const add = (s: string, c: Color) => {
    ensure(b.tokens.length < 10000)
    b.tokens.push(token(s.slice(0, 128), c, 'Primitive'))
  }
  const raw = data.trim()
  if (/^(?:\$|:root|\[data-theme)/.test(raw)) {
    for (const m of raw.matchAll(/(?:--|\$)([\p{L}\d_-]+)\s*:\s*([^;{}]+);/gu))
      if (!m[2]!.includes('gradient(')) add(m[1]!, parse(m[2]!))
  } else {
    const obj: unknown = JSON.parse(
      raw.replace(/^export (?:const colors = |default )/, '').replace(/(?: as const)?;$/, ''),
    )
    ensure(obj && typeof obj === 'object')
    if ('version' in obj && 'book' in obj) return native.parse(obj).book
    const color = z.strictObject({
      colorSpace: z.literal('srgb'),
      components: z.tuple([z.number(), z.number(), z.number()]),
      alpha: z.number().optional(),
    })
    function visit(v: unknown, k: string, depth: number) {
      ensure(depth < 20)
      if (typeof v === 'string') return add(k, parse(v))
      ensure(v && typeof v === 'object' && !Array.isArray(v))
      if ('$value' in v) {
        const c = color.parse(v.$value)
        return add(k, { v: c.components, a: c.alpha ?? 1 })
      }
      for (const [key, p] of Object.entries(v)) visit(p, k ? k + '.' + key : key, depth + 1)
    }
    visit(obj, '', 0)
  }
  ensure(b.tokens.length)
  const name = names([])
  for (const t of b.tokens) t.name = name(t.name)
  return bookSchema.parse(b)
}
