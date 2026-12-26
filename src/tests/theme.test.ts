import { describe, it, expect } from 'vitest'
import { createDocument } from '../core/document/model'
import { layerDefaults, type Layer } from '../core/layer/model'
import { makeStyle, makeFx } from '../engines/styles/model'
import {
  type Book,
  type Token,
  theme,
  token,
  key,
  empty,
  overrideValue,
  put,
  uid,
} from '../core/chroma/theme/model'
import {
  presets,
  categories,
  starter,
  install,
  convert,
  conversions,
  readable,
} from '../core/chroma/theme/catalog'
import { validate, Index, Resolver, bookSchema, transform } from '../core/chroma/theme/graph'
import {
  inspect,
  bind,
  project,
  detach,
  removeToken,
  gradientSlots,
  globalValue,
} from '../core/chroma/theme/properties'
import { mapping, start, replace, criteria, adjust, sliders } from '../core/chroma/theme/replace'
import { scale } from '../core/chroma/theme/scale'
import { output, decode, merge, clean, formats } from '../core/chroma/theme/files'
import { create } from '../core/chroma/gradient/model'
import { ratio } from '../core/chroma/harmony/analysis'
import { fromHex, hex } from '../core/chroma/text'
import { coords, inside } from '../core/chroma/math'
const red = fromHex('#f00'),
  blue = fromHex('#00f'),
  green = fromHex('#0f0')
const doc = () =>
  createDocument({ name: 'test', width: 30, height: 20, background: 'white', color: '#ffffff' })
const base = () => starter() as Book
const change = (b: Book, v: Token) => put(b, { ...v, color: red, name: 'Ocean' })
describe('Theme Studio', () => {
  it('A · stable identity and 100 targeted changes', () => {
    const d = doc(),
      b = base(),
      v = b.tokens[0]!
    for (let i = 0; i < 101; i++)
      d.layers.push({
        ...layerDefaults('shape', 4, 4),
        type: 'raster',
        resourceId: null,
        style: { ...makeStyle(), effects: [makeFx('colorOverlay', { color: '#aaaaaa' })] },
      } as Layer)
    const props = inspect(d).slice(1)
    const book = change(bind(d, b, props.slice(0, 100), v), v)
    const affected = new Index(book).affected([v.id])
    expect(affected.layers.size).toBe(100)
    const next = project(d, book, undefined, validate(book), affected.layers)
    expect(next.changed.length).toBe(100)
    expect(inspect(next.doc).filter((p) => hex(p.color) === '#FF0000')).toHaveLength(100)
    expect(next.doc.layers.at(-1)).toBe(d.layers.at(-1))
  })
  it('B C · primitive, semantic and component, blocked active cycle and scoped cycle', () => {
    let b = base()
    const p = b.tokens[0]!,
      s = b.tokens.find((v) => v.kind === 'Semantic')!,
      c = b.tokens.find((v) => v.role === 'Button')!
    b = change(b, p)
    expect(validate(b).resolve(c.id).color).toEqual(red)
    expect(() =>
      validate(put(b, { ...p, derive: { base: c.id, op: 'Alias', amount: 0 } })),
    ).toThrow('cycle')
    expect(() =>
      validate(
        overrideValue(b, b.active!, p.id, {
          color: red,
          derive: { op: 'Alias', base: p.id, amount: 0 },
        }),
      ),
    ).toThrow('cycle')
    const a = theme('Parent'),
      z = theme('Child')
    a.parent = z.id
    z.parent = a.id
    expect(bookSchema.safeParse({ ...b, themes: [...b.themes, a, z] }).success).toBe(false)
    expect(new Index(b).reverse.get(s.id)?.has(c.id)).toBe(true)
  })
  it('D F · scoped precedence, disabled, local, fallback, unlink, replace and delete', () => {
    const d = doc(),
      p = inspect(d)[0]!,
      b = base(),
      v = b.tokens[0]!,
      dark = b.themes[1]!
    const book = bind(d, b, [p], v)
    const one = project(d, book).doc
    const two = project(d, { ...book, active: dark.id }).doc
    expect(one.backgroundColor).not.toEqual(two.backgroundColor)
    expect(one.layers.map((l) => [l.id, l.width, l.x, l.name])).toEqual(
      two.layers.map((l) => [l.id, l.width, l.x, l.name]),
    )
    book.scopes = [{ layer: p.layer, theme: dark.id, kind: 'Layer' }]
    expect(project(d, book).doc.backgroundColor).toBe(two.backgroundColor)
    const a = detach(d, book, new Set([key(p)]))
    expect(project(a.doc, a.book).doc.backgroundColor).toBe(two.backgroundColor)
    const res = removeToken(d, book, v.id)
    expect(project(res.doc, res.book).doc.backgroundColor).toBe(two.backgroundColor)
    expect(removeToken(d, book, v.id, b.tokens[1]!.id).book.refs[0]!.token).toBe(b.tokens[1]!.id)
    const ref = book.refs[0]!
    if (ref.type !== 'color') throw Error('color')
    ref.local = red
    expect(project(d, book).doc.backgroundColor).toBe('#FF0000')
    delete ref.local
    ref.token = uid()
    expect(project(d, book).missing.size).toBe(1)
    expect(project(d, book).doc.backgroundColor).toBe(d.backgroundColor)
    expect(() => bind(d, b, [{ ...p, locked: true }], v)).toThrow('locked')
  })
  it('E · links stop, field and mesh nodes across shared fills', () => {
    const b = base(),
      v = b.tokens[0]!,
      g = create()
    const slots = gradientSlots(g)
    b.gradients.push({
      g,
      stops: slots.map((s) => ({ token: v.id, path: s.path, fallback: s.color })),
    })
    const r = validate(change(b, v)),
      value = globalValue(b.gradients.at(-1)!, r.active(), r)
    expect(gradientSlots(value).every((p) => hex(p.color) === '#FF0000')).toBe(true)
    expect(g.mesh.nodes[0]!.color).not.toEqual(red)
  })
  it('H · overlapping mappings sample the source once and preserve alpha', () => {
    const o = start(red, blue)
    o.pairs.push(mapping(blue, green))
    for (const criteriaName of criteria) {
      o.criteria = criteriaName
      expect(replace({ ...red, a: 0.2 }, o)).toEqual({ ...blue, a: 0.2 })
      expect(replace(blue, o)).toEqual(green)
    }
    o.protected = [blue]
    expect(replace(blue, o)).toEqual(blue)
    for (const k of sliders) expect(inside(adjust(red, k, 0.32, blue))).toBe(true)
  })
  it('preserves exact base step and descending lightness', () => {
    const b = base(),
      v = b.tokens[0]!,
      list = scale(b, v)
    expect(list[5]!.color).toEqual(v.color)
    for (let i = 1; i < list.length; i++)
      expect(coords(list[i]!.color, 'oklch')[0]).toBeLessThan(
        coords(list[i - 1]!.color, 'oklch')[0],
      )
    expect(transform(red, { op: 'Alpha', amount: 0.4 }).a).toBe(0.4)
  })
  it('presets are distinct, validated and render every role', () => {
    expect(presets.length).toBe(75)
    for (const group of categories)
      expect(presets.filter((p) => p.category === group)).toHaveLength(5)
    expect(new Set(presets.map((p) => JSON.stringify(p.colors))).size).toBe(75)
    const b = base()
    for (const preset of presets)
      expect(bookSchema.safeParse(install(b, preset)).success).toBe(true)
    for (const mode of conversions) validate(convert(b, mode))
    expect(ratio(readable(red, red), red)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['btheme', 'bthemepack', 'btokens'] as const)(
    'G · portable %s with collisions and offline brand',
    (type) => {
      const b = base()
      b.tokens[0]!.brand = { palette: uid(), swatch: uid(), snapshot: red }
      const book = decode(output(b, type).data)
      const next = merge(b, book)
      const v = next.tokens[b.tokens.length]!
      expect(v.id).not.toBe(b.tokens[0]!.id)
      expect(next.gradients.at(-1)!.stops[0]!.token).toBe(v.id)
      expect(v.brand?.snapshot).toEqual(red)
      expect(new Resolver(next).resolve(v.id).missing).toBe(false)
      expect(() => decode(JSON.stringify({ format: type, version: 2, book }))).toThrow()
    },
  )
  it.each(['CSS', 'SCSS', 'JSON', 'DTCG', 'JavaScript', 'TypeScript', 'Tailwind'] as const)(
    'static %s roundtrip',
    (type) => {
      const b = base()
      for (const f of formats) {
        const result = decode(output(b, type, f).data)
        expect(result.tokens).toHaveLength(b.tokens.length)
        expect(hex(result.tokens[0]!.color, true)).toBe(hex(b.tokens[0]!.color, true))
      }
    },
  )
  it('sanitizes arbitrary names and rejects executable imports', () => {
    expect(clean('12 파랑!')).toBe('c-12-파랑')
    expect(clean('default')).toBe('c-default')
    expect(() => decode('export const colors = alert(1);')).toThrow()
    const b = empty()
    b.tokens.push(token('a', red), token('a', blue))
    expect(() => validate(b)).toThrow('name')
  })
})
