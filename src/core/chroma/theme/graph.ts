import { clamp, coords, read, mapped, type Color } from '../math'
import { mix } from '../mix'
import { fromHex } from '../text'
import {
  shape,
  key,
  ensure,
  type Book,
  type Change,
  type Value,
  type Ref,
  type Theme,
  type Token,
  type Gradient,
} from './model'
export function transform(c: Color, op?: Change, other?: Color): Color {
  if (!op || op.op === 'Alias') return c
  const t = clamp(op.amount)
  if (op.op === 'Alpha') return { ...c, a: clamp(c.a * op.amount) }
  if (op.op === 'Mix' || op.op === 'Shade' || op.op === 'Tint') {
    const v = op.op === 'Mix' ? other : { ...fromHex(op.op === 'Tint' ? '#fff' : '#000'), a: c.a }
    return v ? mapped(mix(c, v, t)) : c
  }
  let [l, k, h] = coords(c, 'oklch')
  switch (op.op) {
    case 'Lighten':
      l += (1 - l) * t
      break
    case 'Darken':
      l *= 1 - t
      break
    case 'Increase Chroma':
      k += t * 0.3
      break
    case 'Decrease Chroma':
      k *= 1 - t
      break
    case 'Hue Shift':
      h += op.amount
      break
    case 'Scale':
      l = t
      k *= op.ratio ?? 1
  }
  return mapped(read('oklch', [l, k, h], c.a))
}
export const dependencies = (v?: Value) =>
  v?.derive
    ? [v.derive.base, ...(v.derive.op === 'Mix' && v.derive.other ? [v.derive.other] : [])]
    : []
export function family(themes: Map<string, Theme>, ids: string[]) {
  const list: Theme[] = [],
    seen = new Set<string>()
  for (const first of ids) {
    const chain = new Set<string>()
    let id: string | undefined = first
    while (id) {
      ensure(!chain.has(id), 'inheritance')
      if (seen.has(id)) break
      seen.add(id)
      chain.add(id)
      const item: Theme | undefined = themes.get(id)
      ensure(item, 'parent')
      list.push(item)
      id = item.parent
    }
  }
  return list
}
export type Solved = { color: Color; missing: boolean; source: string }
export class Resolver {
  tokens: Map<string, Token>
  themes: Map<string, Theme>
  globals: Map<string, Gradient>
  private sets = new Map<
    string,
    {
      values: Map<string, Value>
      origins: Map<string, string>
      gradients: Map<string, Gradient>
      cache: Map<string, Solved>
    }
  >()
  constructor(readonly book: Book) {
    this.tokens = new Map(book.tokens.map((t) => [t.id, t]))
    this.themes = new Map(book.themes.map((t) => [t.id, t]))
    this.globals = new Map(book.gradients.map((g) => [g.g.id, g]))
  }
  private context(ids: string[]) {
    const k = ids.join(':')
    let s = this.sets.get(k)
    if (!s) {
      const values = new Map<string, Value>(),
        origins = new Map<string, string>(),
        gradients = new Map<string, Gradient>()
      for (const t of family(this.themes, ids)) {
        for (const v of t.values)
          if (!values.has(v.token)) {
            values.set(v.token, v)
            origins.set(v.token, t.name)
          }
        for (const g of t.gradients) if (!gradients.has(g.g.id)) gradients.set(g.g.id, g)
      }
      s = { values, origins, gradients, cache: new Map() }
      this.sets.set(k, s)
    }
    return s
  }
  active() {
    return this.book.active ? [this.book.active] : []
  }
  gradient(id: string, ids = this.active()) {
    return this.context(ids).gradients.get(id) ?? this.globals.get(id)
  }
  value(id: string, ids = this.active()) {
    return this.context(ids).values.get(id) ?? this.tokens.get(id)
  }
  resolve(id: string, ids = this.active(), fallback?: Color): Solved {
    const s = this.context(ids),
      visiting = new Set<string>()
    const visit = (id: string, depth: number): Solved => {
      const existing = s.cache.get(id)
      if (existing) return existing
      ensure(!visiting.has(id), 'cycle')
      ensure(depth < 256, 'depth')
      const t = this.tokens.get(id),
        v = s.values.get(id) ?? t
      if (!t || !v)
        return { color: fallback ?? fromHex('#ff00ff'), missing: true, source: 'Fallback' }
      visiting.add(id)
      const d = v.derive,
        a = d && visit(d.base, depth + 1),
        b = d?.op === 'Mix' && d.other ? visit(d.other, depth + 1) : undefined
      visiting.delete(id)
      const missing = !!(a?.missing || b?.missing || (d?.op === 'Mix' && !b))
      const result = {
        color: d && a && !missing ? transform(a.color, d, b?.color) : v.color,
        source: s.origins.get(id) ?? t.kind,
        missing,
      }
      s.cache.set(id, result)
      return result
    }
    return visit(id, 0)
  }
  reference(r: Extract<Ref, { type: 'color' }>, ids = this.active()) {
    if (r.local) return { color: r.local, source: 'Local', missing: false }
    const a = this.resolve(r.token, ids, r.fallback),
      b = r.transform?.other ? this.resolve(r.transform.other, ids) : undefined
    if (!r.enabled || a.missing || b?.missing)
      return { ...a, color: r.fallback, missing: a.missing || !!b?.missing }
    const c = transform(a.color, r.transform, b?.color)
    return { ...a, color: { ...c, a: c.a * r.opacity } }
  }
}
export class Index {
  reverse = new Map<string, Set<string>>()
  forward = new Map<string, Set<string>>()
  refs = new Map<string, Ref[]>()
  constructor(b: Book, ids?: string[]) {
    const add = (a: string, v: string) => {
      if (!this.reverse.has(a)) this.reverse.set(a, new Set())
      if (!this.forward.has(v)) this.forward.set(v, new Set())
      this.reverse.get(a)!.add(v)
      this.forward.get(v)!.add(a)
    }
    const resolver = new Resolver(b)
    for (const t of b.tokens)
      for (const d of dependencies(ids ? resolver.value(t.id, ids) : t)) add(d, t.id)
    if (!ids)
      for (const t of b.themes)
        for (const v of t.values) for (const d of dependencies(v)) add(d, v.token)
    for (const p of ids
      ? b.gradients.map((g) => resolver.gradient(g.g.id, ids)!)
      : [...b.gradients, ...b.themes.flatMap((t) => t.gradients)])
      for (const s of p.stops) add(s.token, p.g.id)
    for (const r of b.refs) {
      for (const id of [
        r.token,
        ...(r.type === 'color' && r.transform?.other ? [r.transform.other] : []),
      ]) {
        const list = this.refs.get(id) ?? []
        list.push(r)
        this.refs.set(id, list)
      }
    }
  }
  affected(ids: string[]) {
    const nodes = new Set(ids)
    for (const id of nodes) for (const p of this.reverse.get(id) ?? []) nodes.add(p)
    const refs = new Set<Ref>()
    for (const id of nodes) for (const r of this.refs.get(id) ?? []) refs.add(r)
    return { nodes, refs, layers: new Set([...refs].map((r) => r.layer)) }
  }
}
function distinct(items: string[], code = 'duplicate') {
  ensure(items.length === new Set(items).size, code)
}
export function validate(b: Book) {
  distinct([...b.tokens, ...b.themes, ...b.gradients.map((x) => x.g)].map((t) => t.id))
  distinct(
    b.tokens.map((t) => (t.category + '\n' + t.name).toLowerCase()),
    'name',
  )
  distinct(
    b.themes.map((t) => t.name.toLowerCase()),
    'name',
  )
  distinct(b.refs.map(key))
  distinct(b.refs.map((r) => r.id))
  distinct(b.scopes.map((x) => x.layer))
  const r = new Resolver(b)
  ensure(!b.active || r.themes.has(b.active), 'parent')
  ensure(!b.defaultTheme || r.themes.has(b.defaultTheme), 'parent')
  for (const p of b.scopes) ensure(r.themes.has(p.theme), 'parent')
  for (const g of b.gradients) distinct(g.stops.map((p) => p.path))
  // Base DAG first. Only changed definitions can introduce a new cycle.
  for (const t of b.tokens) r.resolve(t.id, [])
  for (const t of b.themes) {
    const ids = [t.id]
    family(r.themes, ids)
    distinct(t.values.map((v) => v.token))
    distinct(t.gradients.map((v) => v.g.id))
    for (const g of t.gradients) {
      ensure(r.globals.has(g.g.id), 'gradient')
      distinct(g.stops.map((p) => p.path))
    }
    for (const v of t.values) {
      ensure(r.tokens.has(v.token), 'missing')
      r.resolve(v.token, ids)
    }
  }
  for (const p of b.scopes)
    if (b.active && p.theme !== b.active) {
      const ids = [p.theme, b.active]
      for (const v of family(r.themes, ids)) for (const a of v.values) r.resolve(a.token, ids)
    }
  return r
}
export const bookSchema = shape.refine((b) => {
  try {
    validate(b)
    return true
  } catch {
    return false
  }
})
