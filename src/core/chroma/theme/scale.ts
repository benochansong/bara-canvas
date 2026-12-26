import { coords, type Color } from '../math'
import { transform, Resolver } from './graph'
import { type Book, type Token, token, uniqueName, ensure } from './model'
export const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
export const standard = { count: 11, at: 5, low: 0.12, high: 0.97, curve: 1, reduce: 0.7 }
export function scale(b: Book, base: Token, o = standard) {
  ensure(
    o.count >= 2 &&
      o.count <= 32 &&
      o.at >= 0 &&
      o.at < o.count &&
      o.curve > 0 &&
      o.low >= 0 &&
      o.high <= 1 &&
      o.low <= o.high,
  )
  const c = new Resolver(b).resolve(base.id).color
  const [l] = coords(c, 'oklch'),
    min = Math.min(o.low, l),
    max = Math.max(o.high, l)
  const list: Token[] = []
  for (let i = 0; i < o.count; i++) {
    const white = i < o.at
    const d = (Math.abs(i - o.at) / (white ? o.at : o.count - 1 - o.at || 1)) ** o.curve
    const derive =
      i === o.at
        ? { base: base.id, op: 'Alias' as const, amount: 0 }
        : {
            base: base.id,
            op: 'Scale' as const,
            amount: l + ((white ? max : min) - l) * d,
            ratio: 1 - o.reduce * d,
          }
    const name = uniqueName(
      base.name + '.' + (o.count === 11 ? steps[i] : i + 1),
      b.tokens.concat(list),
    )
    const item = token(name, transform(c, derive), 'Primitive', base.role)
    list.push({ ...item, category: base.name.slice(0, 96), derive })
  }
  return list
}
export function derived(
  base: Token,
  c: Color,
  name: string,
  op: 'Lighten' | 'Darken' | 'Alpha',
  amount: number,
) {
  const derive = { base: base.id, op, amount }
  return { ...token(name, transform(c, derive), 'Component', base.role), derive }
}
