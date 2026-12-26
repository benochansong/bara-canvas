import { type Layer } from '../../layer/model'
import { LayerTree } from '../../layer/tree'
import { known, makeFx, makeStyle } from '../../../engines/styles/model'
import type { RasterDocument } from '../../document/model'
import type { Color } from '../math'
import { fromHex, hex } from '../text'
import { type Definition } from '../gradient/model'
import {
  type Book,
  type Gradient,
  type Ref,
  type Token,
  uid,
  key,
  link,
  ensure,
  putTheme,
} from './model'
import { Resolver, Index } from './graph'
export type Property = {
  layer: string
  name: string
  path: string
  color: Color
  gradient?: Definition
  locked: boolean
  hidden: boolean
}
export const same = (a: Color, b: Color) => a.a === b.a && a.v.every((n, i) => n === b.v[i])
type Paint = (k: string, c: Color) => Color
type Ramp = (k: string, g: Definition) => Definition
// Only these known fields are writable. A file path is a lookup key, never a JS property chain.
export function stops(g: Definition, paint: Paint) {
  for (const s of g.colorStops) s.color = paint('stop:' + s.id, s.color)
  for (const s of g.free) {
    s.color = paint('free:' + s.id, s.color)
    if (s.path) s.path.endColor = paint('end:' + s.id, s.path.endColor)
  }
  for (const s of g.mesh.nodes) s.color = paint('node:' + s.id, s.color)
}
export function gradientSlots(g: Definition) {
  const list: { path: string; color: Color }[] = []
  stops(structuredClone(g), (path, color) => {
    list.push({ path, color })
    return color
  })
  return list
}
function visit(l: Layer, paint: Paint, ramp: Ramp) {
  const literal = (k: string, code: string) => {
    const old = fromHex(code),
      c = paint(k, old)
    return same(old, c) ? code : hex(c)
  }
  const grad = (path: string, g: Definition) => {
    const v = ramp(path, g)
    stops(v, (p, c) => paint(path + ':' + p, c))
    return v
  }
  if (l.type === 'background' && l.color) l.color = literal('Background', l.color)
  if (l.gradientFill) l.gradientFill = grad('Fill', l.gradientFill)
  if (l.type === 'adjustment') {
    const a = l.adjustment
    if (a.kind === 'photoFilter') a.color = literal('Filter', a.color)
    if (a.kind === 'colorReplace') for (const p of a.pairs) p.to = paint('Replace:' + p.id, p.to)
    if (a.kind === 'gradientMap') {
      if (a.chromaGradient) a.chromaGradient = grad('Map', a.chromaGradient)
      else a.stops.forEach((s, i) => (s.color = literal('Map:' + i, s.color)))
    }
  }
  for (const f of l.style?.effects ?? []) {
    if (!known(f)) continue
    const path = f.type + ':' + f.id
    if ('color' in f && (!('fill' in f) || f.fill === 'solid'))
      f.color = literal(path + ':color', f.color)
    if (f.type === 'bevel') {
      f.highlight = literal(path + ':highlight', f.highlight)
      f.shadow = literal(path + ':shadow', f.shadow)
    }
    if ('gradient' in f && (!('fill' in f) || f.fill === 'gradient')) {
      if ('chromaGradient' in f && f.chromaGradient) f.chromaGradient = grad(path, f.chromaGradient)
      else f.gradient.colors.forEach((s, i) => (s.color = literal(path + ':legacy:' + i, s.color)))
    }
  }
}
function copy(l: Layer): Layer {
  return {
    ...l,
    ...(l.style ? { style: structuredClone(l.style) } : {}),
    ...(l.gradientFill ? { gradientFill: structuredClone(l.gradientFill) } : {}),
    ...(l.type === 'adjustment' ? { adjustment: structuredClone(l.adjustment) } : {}),
  } as Layer
}
export function inspect(doc: RasterDocument) {
  const tree = new LayerTree(doc.layers),
    items: Property[] = []
  for (const l of doc.layers) {
    const data = {
      layer: l.id,
      name: l.name,
      locked: !tree.allowed(l, 'effects') || !tree.allowed(l, 'pixels'),
      hidden: !tree.visible(l),
    }
    visit(
      copy(l),
      (path, color) => {
        items.push({ ...data, path, color })
        return color
      },
      (path, gradient) => {
        items.push({ ...data, path, gradient, color: gradient.colorStops[0]!.color })
        return gradient
      },
    )
  }
  return items
}
export function bind(
  d: RasterDocument,
  b: Book,
  items: Property[],
  target: Token | Gradient,
  keep = true,
) {
  const refs: Ref[] = []
  for (const p of items) {
    if (p.locked || !!p.gradient !== 'g' in target) continue
    const base = {
      layer: p.layer,
      path: p.path,
      id: uid(),
      enabled: true,
      sourceDocumentId: d.projectId,
    }
    if ('g' in target && p.gradient)
      refs.push({ ...base, type: 'gradient', token: target.g.id, fallback: p.gradient, keep })
    else if ('color' in target)
      refs.push({ ...base, type: 'color', token: target.id, fallback: p.color, opacity: 1 })
  }
  ensure(refs.length, 'locked')
  return link(b, refs)
}
export function overlay(d: RasterDocument, layers: string[], c: Color) {
  const tree = new LayerTree(d.layers)
  return {
    ...d,
    layers: d.layers.map((l) => {
      if (
        !layers.includes(l.id) ||
        !tree.allowed(l, 'effects') ||
        l.type === 'adjustment' ||
        l.type === 'background' ||
        l.composition === 'passThrough'
      )
        return l
      const style = l.style ?? makeStyle()
      return {
        ...l,
        style: {
          ...style,
          enabled: true,
          effects: [
            ...style.effects,
            makeFx('colorOverlay', { color: hex(c), opacity: 100 * c.a }),
          ],
        },
        contentRevision: l.contentRevision + 1,
        thumbnailRevision: l.thumbnailRevision + 1,
      }
    }),
  }
}
export function scope(b: Book, tree: LayerTree) {
  const m = new Map(b.scopes.map((v) => [v.layer, v.theme]))
  return (l: Layer) =>
    [l, ...tree.ancestors(l)]
      .map((x) => m.get(x.id))
      .concat(b.active)
      .filter((v): v is string => !!v)
}
export function globalValue(v: Gradient, ids: string[], r: Resolver) {
  const g = structuredClone(v.g),
    links = new Map(v.stops.map((s) => [s.path, s]))
  stops(g, (k, c) => {
    const p = links.get(k)
    return p ? r.resolve(p.token, ids, p.fallback).color : c
  })
  return g
}
export function project(
  d: RasterDocument,
  b: Book,
  literals = new Map<string, Color>(),
  resolver = new Resolver(b),
  affected?: Set<string>,
) {
  const tree = new LayerTree(d.layers),
    path = scope(b, tree),
    refs = new Map(b.refs.map((r) => [key(r), r]))
  const owners =
    affected ??
    new Set([...b.refs.map((r) => r.layer), ...[...literals.keys()].map((k) => k.split(':')[0]!)])
  const changed: string[] = [],
    locked: string[] = [],
    missing = new Set<string>(),
    seen = new Set<string>()
  let count = 0
  const layers = d.layers.map((l) => {
    if (!owners.has(l.id)) return l
    const ids = path(l),
      next = copy(l)
    const before = count
    const lookup = (k: string) => {
      const id = l.id + ':' + k
      seen.add(id)
      return refs.get(id)
    }
    visit(
      next,
      (k, c) => {
        const ref = lookup(k),
          local = literals.get(l.id + ':' + k)
        if (local) {
          if (!same(local, c)) count++
          return local
        }
        if (ref?.type !== 'color') return c
        const value = resolver.reference(ref, ids)
        if (value.missing) missing.add(key(ref))
        if (!same(c, value.color)) count++
        return value.color
      },
      (k, g) => {
        const ref = lookup(k)
        if (ref?.type !== 'gradient' || !ref.enabled) return g
        const global = resolver.gradient(ref.token, ids)
        if (!global) missing.add(key(ref))
        const value = global ? globalValue(global, ids, resolver) : structuredClone(ref.fallback)
        if (ref.keep)
          Object.assign(value, {
            start: g.start,
            end: g.end,
            transform: g.transform,
            anchor: g.anchor,
            aspect: g.aspect,
            focal: g.focal,
          })
        if (JSON.stringify(value) !== JSON.stringify(g)) count++
        return value
      },
    )
    if (count === before) return l
    changed.push(l.id)
    if (!tree.allowed(l, 'pixels') || !tree.allowed(l, 'effects')) locked.push(l.id)
    next.modifiedAt = Date.now()
    next.contentRevision++
    next.thumbnailRevision++
    if (next.gradientFill && JSON.stringify(next.gradientFill) === JSON.stringify(l.gradientFill))
      next.gradientFill = l.gradientFill
    return next
  })
  for (const ref of b.refs) if (!affected && !seen.has(key(ref))) missing.add(key(ref))
  const doc = { ...d, layers, themeBook: b }
  if (layers[0]?.type === 'background' && layers[0].color !== d.backgroundColor) {
    doc.backgroundColor = layers[0].color
    doc.background = doc.backgroundColor ? 'customColor' : 'transparent'
  }
  return { doc, count, changed, locked, missing }
}
export function detach(d: RasterDocument, b: Book, keys: Set<string>) {
  const current = project(d, b).doc
  return { doc: current, book: { ...b, refs: b.refs.filter((r) => !keys.has(key(r))) } }
}
export function removeToken(d: RasterDocument, b: Book, id: string, replace?: string) {
  const r = new Resolver(b),
    used = new Index(b).affected([id])
  ensure(
    !r.tokens.get(id)?.locked && (!replace || (r.tokens.has(replace) && !used.nodes.has(replace))),
    'locked',
  )
  const result = project(d, b, new Map(), r)
  const update = <T extends { derive?: Token['derive']; color: Color }>(
    v: T,
    tid: string,
    ids: string[],
  ) => {
    const p = v.derive
    if (!p || (p.base !== id && p.other !== id)) return v
    ensure(!('locked' in v && v.locked), 'locked')
    return replace
      ? {
          ...v,
          derive: {
            ...p,
            base: p.base === id ? replace : p.base,
            other: p.other === id ? replace : p.other,
          },
        }
      : { ...v, color: r.resolve(tid, ids).color, derive: undefined }
  }
  function gradient(g: Gradient, ids: string[]) {
    const value = globalValue(g, ids, r)
    return {
      ...g,
      g: replace ? g.g : value,
      stops: g.stops.flatMap((s) =>
        s.token !== id ? [s] : replace ? [{ ...s, token: replace }] : [],
      ),
    }
  }
  const refs: Ref[] = []
  for (const ref of b.refs) {
    if (ref.token === id && !replace) continue
    if (ref.type === 'color' && ref.transform?.other === id) {
      if (replace) refs.push({ ...ref, transform: { ...ref.transform, other: replace } })
    } else refs.push(ref.token === id ? { ...ref, token: replace! } : ref)
  }
  let book: Book = {
    ...b,
    refs,
    tokens: b.tokens.filter((p) => p.id !== id).map((p) => update(p, p.id, [])),
    gradients: b.gradients.map((g) => gradient(g, [])),
  }
  for (const t of b.themes) {
    const values = t.values.filter((v) => v.token !== id).map((v) => update(v, v.token, [t.id]))
    const gradients = t.gradients.map((g) => gradient(g, [t.id]))
    if (t.locked && JSON.stringify([values, gradients]) !== JSON.stringify([t.values, t.gradients]))
      throw Error('locked')
    book = putTheme(book, { ...t, values, gradients })
  }
  // Freeze references whose active scoped result would otherwise drift after removal.
  if (!replace) {
    const before = new Map(inspect(result.doc).map((p) => [key(p), p]))
    const after = inspect(project(result.doc, book).doc)
    const freeze = new Set(
      after
        .filter((p) => {
          const v = before.get(key(p))
          return (
            v &&
            (p.gradient
              ? JSON.stringify(p.gradient) !== JSON.stringify(v.gradient)
              : !same(v.color, p.color))
          )
        })
        .map(key),
    )
    book = { ...book, refs: book.refs.filter((p) => !freeze.has(key(p))) }
  }
  return { book, doc: result.doc }
}
