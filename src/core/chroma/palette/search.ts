import { coords, mapped, luminance, type Color } from '../math'
import { hex, parse, fromHex } from '../text'
import { distance } from '../mix'
import { angular } from '../harmony/model'
import { over } from '../harmony/analysis'
import { ancestors, protectedItem, visible, type Palette, type Swatch } from './model'
import { type Data, type Preferences } from './storage'
export const families = [
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Cyan',
  'Blue',
  'Purple',
  'Magenta',
  'Brown',
  'White',
  'Gray',
  'Black',
] as const
const korean = [
  '빨강 빨간색',
  '주황',
  '노랑 노란색',
  '초록 녹색',
  '청록 하늘색',
  '파랑 파란색 하늘색',
  '보라',
  '자홍 분홍',
  '갈색',
  '하양 흰색',
  '회색',
  '검정 검은색',
]
export function classify(c: Color) {
  const [l, k, h] = coords(c, 'oklch')
  const neutral = k < 0.023
  const family = neutral
    ? l < 0.2
      ? 'Black'
      : l > 0.92
        ? 'White'
        : 'Gray'
    : h >= 350 || h < 35
      ? 'Red'
      : h < 85 && l < 0.62 && k < 0.16
        ? 'Brown'
        : h < 73
          ? 'Orange'
          : h < 116
            ? 'Yellow'
            : h < 171
              ? 'Green'
              : h < 222
                ? 'Cyan'
                : h < 275
                  ? 'Blue'
                  : h < 318
                    ? 'Purple'
                    : 'Magenta'
  const temp = neutral ? 'Neutral 중립' : h < 110 || h >= 335 ? 'Warm 따뜻한 색' : 'Cool 차가운 색'
  return {
    family,
    l,
    k,
    h: neutral ? 0 : h,
    tags: [
      temp,
      l < 0.45 ? 'Dark 어두운' : l > 0.74 ? 'Bright 밝은' : '',
      k > 0.16 ? 'Vivid 선명한' : k < 0.075 ? 'Muted 저채도' : '',
      l > 0.76 && k >= 0.023 && k < 0.13 ? 'Pastel 파스텔' : '',
      l < 0.48 && k > 0.09 ? 'Deep 깊은' : '',
      korean[families.indexOf(family)]!,
    ],
  }
}
export const normalize = (x: string) =>
  x.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
const cache = new WeakMap<Swatch, ReturnType<typeof describe>>()
function describe(c: Swatch) {
  const v = mapped(c.color),
    a = classify(c.color),
    code = hex(v),
    family = c.family ?? a.family
  const text = normalize(
    [
      c.name,
      c.description,
      c.role,
      ...c.tags,
      family,
      ...a.tags,
      c.colorSpace,
      code,
      hex(v, true),
    ].join(' '),
  )
  return { ...a, family, code, text, v, y: luminance(v) }
}
export function describeColor(c: Swatch) {
  let info = cache.get(c)
  if (!info) {
    info = describe(c)
    cache.set(c, info)
  }
  return info
}
export const metrics = ['00', '76', 'ok', 'rgb', 'L', 'C', 'H'] as const
export type Metric = (typeof metrics)[number]
export const thresholds = { '00': 5, '76': 8, ok: 0.055, rgb: 0.12, L: 0.08, C: 0.04, H: 15 }
export function difference(a: Color, b: Color, m: Metric, ground?: Color) {
  if (ground) {
    a = over(mapped(a), ground)
    b = over(mapped(b), ground)
  }
  if (m === 'L' || m === 'C' || m === 'H') {
    const x = classify(a),
      y = classify(b)
    return m === 'L'
      ? Math.abs(x.l - y.l)
      : m === 'C'
        ? Math.abs(x.k - y.k)
        : x.k < 0.023 || y.k < 0.023
          ? Infinity
          : Math.abs(angular(x.h, y.h))
  }
  return distance(a, b, m)
}
export type Row = { p: Palette; c: Swatch; text: string; locked: boolean; favorite: boolean }
export function index(palettes: Palette[], stars: string[] = []): Row[] {
  const set = new Set(stars)
  return palettes
    .filter((p) => !p.deleted)
    .flatMap((p) => {
      const label =
        normalize([p.name, p.description, p.guide, p.category, ...p.tags].join(' ')) +
        (p.name.includes('Gold') ? ' 금색' : '')
      const groups = new Map(
        p.groups.map((g) => [
          g.id,
          normalize(
            ancestors(p, g.id)
              .map((g) => g.name)
              .join(' '),
          ),
        ]),
      )
      return visible(p).map((c) => ({
        p,
        c,
        text: label + ' ' + (groups.get(c.groupId ?? '') ?? ''),
        locked: protectedItem(p, c),
        favorite: c.favorite || set.has(c.id),
      }))
    })
}
export const basic = {
  q: '',
  role: '',
  tag: '',
  family: '',
  category: '',
  scope: '',
  fav: false,
  locked: false,
  minL: 0,
  maxL: 1,
  minC: 0,
  maxC: 1,
  minA: 0,
  maxA: 1,
}
export function filter(rows: Row[], f: typeof basic) {
  const text = normalize(f.q),
    terms = text.split(' ').filter(Boolean)
  let code = ''
  if (/^#?[a-f0-9]{6}$/i.test(text)) code = '#' + text.replace('#', '').toUpperCase()
  else if (/^(#|rgb|hsl|oklch)/i.test(text)) {
    try {
      const c = parse(text)
      code = hex(c, c.a !== 1)
    } catch {
      /* partial input */
    }
  }
  return rows.filter((row) => {
    const { c, p } = row
    if (
      (f.fav && !row.favorite) ||
      (f.locked && !row.locked) ||
      (f.role && normalize(c.role) !== normalize(f.role)) ||
      (f.scope && p.scope !== f.scope) ||
      (f.category && p.category !== f.category) ||
      (f.tag && ![...c.tags, ...p.tags].some((tag) => normalize(tag).includes(normalize(f.tag)))) ||
      c.color.a < f.minA ||
      c.color.a > f.maxA
    )
      return false
    const v = describeColor(c)
    if (
      (f.family && v.family !== f.family) ||
      v.l < f.minL ||
      v.l > f.maxL ||
      v.k < f.minC ||
      v.k > f.maxC
    )
      return false
    return code
      ? code === (code.length > 7 ? hex(v.v, true) : v.code)
      : terms.every((q) => v.text.includes(q) || row.text.includes(q))
  })
}
export function sort(
  rows: Row[],
  prefs: Pick<Preferences, 'sort' | 'reverse'>,
  usage: Data['usage'] = {},
  scores: Map<string, number> = new Map(),
) {
  const value = ({ c }: Row) => {
    const a = describeColor(c)
    switch (prefs.sort) {
      case 'Name':
        return normalize(c.name)
      case 'Created':
        return c.createdAt
      case 'Recent':
        return usage[c.id]?.[0] ?? 0
      case 'Frequency':
        return usage[c.id]?.[1] ?? 0
      case 'Hue':
        return a.h
      case 'Lightness':
        return a.l
      case 'Chroma':
        return a.k
      case 'Brightness':
        return a.y
      case 'Alpha':
        return c.color.a
      case 'Space':
        return c.colorSpace
      case 'Role':
        return c.role
      case 'Distance':
        return scores.get(c.id) ?? Infinity
      default:
        return c.order
    }
  }
  if (prefs.sort === 'Manual') return prefs.reverse ? rows.slice().reverse() : rows
  return rows.slice().sort((a, b) => {
    const x = value(a),
      y = value(b)
    return (x === y ? 0 : x < y ? -1 : 1) * (prefs.reverse ? -1 : 1)
  })
}
export function duplicates(list: Swatch[], target: Swatch) {
  const ref = describeColor(target)
  return list
    .filter((c) => c !== target)
    .map((c) => {
      const out = describeColor(c),
        matches = []
      if (
        c.colorSpace === target.colorSpace &&
        c.color.a === target.color.a &&
        c.color.v.every((x, i) => x === target.color.v[i])
      )
        matches.push('Exact')
      else if (hex(out.v, true) === hex(ref.v, true)) matches.push('Display')
      else if (distance(out.v, ref.v) < 2 && Math.abs(c.color.a - target.color.a) < 0.05)
        matches.push('Similar')
      if (normalize(c.name) === normalize(target.name)) matches.push('Name')
      if (c.role === target.role) matches.push('Role')
      return { c, matches }
    })
    .filter((r) => r.matches.length)
}
export function compare(colors: Color[], ref: Color, metric: Metric, ground: string) {
  const bg = ground ? fromHex(ground) : undefined
  return Float64Array.from(colors, (c) => difference(ref, c, metric, bg))
}
