import { type V, clamp, mapped, decode, encode } from '../math'
import { type Grade, type Correction } from './model'
import { primary, secondary, finish, settings, tonal } from './primary'
import { blend, remap } from './curves'
import { type Plane, frame, scale, pos, lens, spatial, get, set } from './spatial'
import { coverage, windows, refine } from './matte'
import { luma } from '../transfer'
export const spatialOnly = (s: Correction) =>
  !!(
    settings(s).slice(13, 15).some(Boolean) ||
    s.film.amount.slice(7).some(Boolean) ||
    s.secondary.some(
      (o) =>
        o.enabled && (o.windows.length || o.q.blur || o.q.feather || o.q.denoise || o.q.expand),
    )
  )
function plan(s: Correction) {
  return {
    s,
    pre: primary(s),
    post: finish(s),
    secs: s.secondary.filter((o) => o.enabled && o.opacity).map((o) => ({ o, fn: secondary(o) })),
  }
}
const cache = new WeakMap<Correction, { key: string; value: ReturnType<typeof plan> }>()
function getPlan(s: Correction) {
  const key = JSON.stringify(s),
    hit = cache.get(s)
  if (hit?.key === key) return hit.value
  const value = plan(s)
  cache.set(s, { key, value })
  return value
}
const output = (v: V, g: Grade) => (g.gamut === 'reduce' ? mapped({ v, a: 1 }).v : v)
// Color-only input and output use normalized encoded sRGB. Spatial effects are excluded.
export function colorTransform(g: Grade) {
  const plans = g.stack.filter((s) => s.enabled && s.opacity).map(getPlan)
  return (input: V) => {
    if (!g.enabled || !g.intensity) return input
    let v = input
    for (const { s, pre, post, secs } of plans) {
      const before = v
      v = pre(v)
      for (const { o, fn } of secs)
        if (!o.windows.length) v = blend(v, fn(v), coverage(v, o.q) * o.opacity)
      v = blend(before, post(before, v), s.opacity)
      if (s.film.amount.some(Boolean)) v = remap(v, (n) => clamp(n, 32, -32))
    }
    return output(blend(input, v, g.intensity), g)
  }
}
export function exposureTable(g: Grade) {
  let ev = 0
  for (const s of g.stack) {
    if (!s.enabled || !s.opacity) continue
    const p = settings(s)
    if (
      s.opacity !== 1 ||
      s.match ||
      s.secondary.length ||
      s.skin.amount ||
      s.balance.some((x) => x !== 1) ||
      s.film.amount.some(Boolean) ||
      p.some((v, i) => i !== 0 && i !== 3 && v) ||
      s.wheels.some(
        (w, i) =>
          w.enabled &&
          (w.strength || w.sat || w.master !== (i === 1 || i === 2 ? 1 : 0) || w.rgb.some(Boolean)),
      ) ||
      s.mixer.some((b) => b.hue || b.sat || b.light) ||
      s.curves.some((c, i) => c.enabled && c.points.some((p) => p.y !== (i >= 5 ? 0.5 : p.x)))
    )
      return
    ev += p[0]!
  }
  return Uint8ClampedArray.from({ length: 256 }, (_, n) =>
    g.enabled ? n + g.intensity * (encode(decode(n / 255) * 2 ** ev) * 255 - n) : n,
  )
}
export type Matte = 'Qualifier' | 'Skin' | 'Shadows' | 'Midtones' | 'Highlights'
export type View = { index: number; secondary: number; mode: Matte }
export function render(data: Uint8ClampedArray, g: Grade, p: Plane, view?: View) {
  const out = data.slice()
  if (!view && (!g.enabled || !g.intensity)) return out
  const table = !view && exposureTable(g)
  if (table) {
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 3]) {
        out[i] = table[data[i]!]!
        out[i + 1] = table[data[i + 1]!]!
        out[i + 2] = table[data[i + 2]!]!
      }
    return out
  }
  const count = out.length / 4,
    a = Float32Array.from(data, (n) => n / 255)
  for (const [index, s] of g.stack.entries()) {
    const show = view?.index === index ? view : undefined
    if (!show && (!s.enabled || !s.opacity)) continue
    const { pre, post, secs } = getPlan(s),
      before = a.slice()
    // The first pass receives byte RGB. Reuse repeated chart, artwork and flat-field colors.
    const colors = index === 0 ? new Map<number, V>() : undefined
    for (let i = 0; i < count; i++)
      if (a[4 * i + 3]) {
        const k = i * 4,
          id = (data[k]! << 16) | (data[k + 1]! << 8) | data[k + 2]!
        let v = colors?.get(id)
        if (!v) {
          v = pre(get(a, i))
          if (colors && colors.size < 4096) colors.set(id, v)
        }
        set(a, i, v)
      }
    if (show && show.mode !== 'Qualifier') {
      const k = ['Shadows', 'Midtones', 'Highlights'].indexOf(show.mode)
      for (let i = 0; i < count; i++) {
        const v = get(before, i),
          w = k < 0 ? coverage(v, s.skin.q) : tonal(s, luma(...v))[k]!
        out[4 * i] = out[4 * i + 1] = out[4 * i + 2] = 255 * w
      }
      return out
    }
    for (const { o, fn } of secs) {
      const win = windows(o.windows, p.docWidth / p.docHeight),
        q = o.q
      const raw = new Float32Array(count)
      for (let i = 0; i < count; i++)
        if (a[i * 4 + 3]) {
          const [x, y] = pos(i, p)
          raw[i] = coverage(get(a, i), q) * win(x / p.docWidth, y / p.docHeight)
        }
      const mask = refine(raw, p.width, q, scale(p)),
        preview = show && o === s.secondary[show.secondary]
      for (let i = 0; i < count; i++) {
        const weight = mask[i]! * o.opacity
        if (preview) {
          out[4 * i] = out[4 * i + 1] = out[4 * i + 2] = 255 * weight
          continue
        }
        if (weight) {
          const v = get(a, i)
          set(a, i, blend(v, fn(v), weight))
        }
      }
      if (preview) return out
    }
    for (let i = 0; i < count; i++) if (a[4 * i + 3]) set(a, i, post(get(before, i), get(a, i)))
    spatial(a, p, s)
    const f = s.film
    if (f.amount[7] || f.amount[10] || f.amount[14])
      for (let i = 0; i < count; i++)
        if (a[4 * i + 3]) {
          const [x, y] = pos(i, p)
          set(a, i, lens(f, get(a, i), x, y, p.docWidth, p.docHeight))
        }
    if (s.opacity !== 1)
      for (let i = 0; i < a.length; i++) a[i] = before[i]! + s.opacity * (a[i]! - before[i]!)
  }
  for (let i = 0; i < count; i++)
    if (a[i * 4 + 3]) {
      const v = output(get(a, i), g)
      for (let j = 0; j < 3; j++) {
        const k = 4 * i + j
        out[k] = data[k]! + g.intensity * (255 * v[j]! - data[k]!)
      }
    }
  return out
}
export function proxy(
  data: Uint8ClampedArray,
  g: Grade,
  w: number,
  h: number,
  width: number,
  height: number,
  view?: View,
) {
  return render(
    data,
    g,
    { ...frame(w, h), docWidth: width, docHeight: height, a: width / w, d: height / h },
    view,
  )
}
