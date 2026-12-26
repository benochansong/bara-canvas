import { z } from 'zod'
import { hex, fromHex } from '../text'
import { clamp, type Color, mapped } from '../math'
import { book, create, kind, schema, uid, type Definition } from './model'
import { sampler } from './curve'
import { matrix } from './geometry'
const single = z.strictObject({
  format: z.literal('BARA_GRADIENT'),
  version: z.literal(1),
  gradient: schema,
})
const pack = z.strictObject({
  format: z.literal('BARA_GRADIENT_PACK'),
  version: z.literal(1),
  items: book,
})
export function native(value: Definition | Definition[]) {
  return JSON.stringify(
    Array.isArray(value)
      ? pack.parse({ format: 'BARA_GRADIENT_PACK', version: 1, items: value })
      : single.parse({ format: 'BARA_GRADIENT', version: 1, gradient: value }),
  )
}
export function flat(g: Definition, n = 64) {
  const sample = sampler(g)
  return Array.from({ length: n + 1 }, (_, i) => ({
    t: i / n,
    c: mapped(sample(g.reverse ? 1 - i / n : i / n)),
  }))
}
const deg = (g: Definition) =>
  (Math.atan2(g.end.y - g.start.y, g.end.x - g.start.x) * 180) / Math.PI
export function css(g: Definition) {
  const type =
    g.type === 'Linear'
      ? 'linear'
      : g.type === 'Radial'
        ? 'radial'
        : g.type === 'Angular' || g.type === 'Conic'
          ? 'conic'
          : ''
  if (!type) throw Error('Use PNG')
  const center = 100 * g.start.x + '% ' + 100 * g.start.y + '%'
  const axis =
    type === 'linear'
      ? 90 + deg(g) + g.transform.rotation + 'deg'
      : type === 'conic'
        ? 'from ' + (90 + deg(g) + g.transform.rotation) + 'deg at ' + center
        : 'circle at ' + center
  return (
    (g.spread === 'Repeat' ? 'repeating-' : '') +
    type +
    '-gradient(' +
    axis +
    ', ' +
    flat(g)
      .map((p) => hex(p.c, true) + ' ' + p.t * 100 + '%')
      .join(', ') +
    ')'
  )
}
export function svg(g: Definition) {
  if (!['Linear', 'Radial'].includes(g.type)) throw Error('Use PNG')
  const tag = g.type === 'Linear' ? 'linearGradient' : 'radialGradient'
  const a = g.start,
    b = g.end,
    [xx, xy, x, yx, yy, y] = matrix(g, { width: 1, height: 1 })
  const attributes =
    g.type === 'Linear'
      ? 'x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"'
      : 'cx="' + a.x + '" cy="' + a.y + '" r="' + Math.hypot(a.x - b.x, a.y - b.y) + '"'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512"><defs><' +
    tag +
    ' id="ramp" ' +
    attributes +
    ' gradientTransform="matrix(' +
    [xx, yx, xy, yy, x, y].join(' ') +
    ')" spreadMethod="' +
    (g.spread === 'Repeat' ? 'repeat' : g.spread === 'Reflect' ? 'reflect' : 'pad') +
    '">' +
    flat(g)
      .map(
        ({ t, c }) =>
          '<stop offset="' + t + '" stop-color="' + hex(c) + '" stop-opacity="' + c.a + '"/>',
      )
      .join('') +
    '</' +
    tag +
    '></defs><rect width="100%" height="100%" fill="url(#ramp)"/></svg>'
  )
}
export function ggr(g: Definition) {
  const list = flat(g)
  return (
    [
      'GIMP Gradient',
      'Name: ' + g.name.replace(/[^ -~]/g, '_'),
      list.length - 1,
      ...list.slice(1).map(({ t, c }, i) => {
        const a = list[i]!
        return [
          a.t,
          (a.t + t) / 2,
          t,
          ...a.c.v.map(clamp01),
          a.c.a,
          ...c.v.map(clamp01),
          c.a,
          0,
          0,
          0,
          0,
        ].join(' ')
      }),
    ].join('\n') + '\n'
  )
}
const clamp01 = (v: number) => clamp(v)
function imported(rows: { c: Color; t: number }[], name = 'Imported') {
  if (rows.length < 2 || rows.length > 256 || rows.some((r, i) => i && rows[i - 1]!.t > r.t))
    throw Error('stops')
  const g = create(
    name,
    rows.map((r) => r.c),
  )
  g.space = 'rgb'
  g.alpha = 'Straight'
  g.colorStops.forEach((s, i) => {
    s.position = rows[i]!.t
  })
  return g
}
export function readGGR(text: string) {
  const [magic, name, count, ...lines] = text.trim().split(/\r?\n/)
  if (
    magic !== 'GIMP Gradient' ||
    !name?.startsWith('Name: ') ||
    lines.length !== Number(count) ||
    lines.length > 128
  )
    throw Error('GGR')
  const rows: { t: number; c: Color }[] = []
  let end = 0
  for (const line of lines) {
    const p = line.trim().split(/\s+/).map(Number)
    if (
      ![13, 15].includes(p.length) ||
      p.some((n, i) => !Number.isFinite(n) || n < 0 || n > 1 || (i >= 11 && n !== 0)) ||
      p[0] !== end ||
      p[2]! <= end ||
      Math.abs(p[1]! - (end + p[2]!) / 2) > 1e-6
    )
      throw Error('GGR · centered fixed linear RGB only')
    const ink = (i: number): Color => ({ v: [p[i]!, p[i + 1]!, p[i + 2]!], a: p[i + 3]! })
    rows.push({ t: end, c: ink(3) }, { t: p[2]!, c: ink(7) })
    end = p[2]!
  }
  if (end !== 1) throw Error('GGR')
  return imported(rows, name.slice(6))
}
function readCSS(s: string) {
  const m = /^(repeating-)?(linear|radial|conic)-gradient\(([^()]+)\);?$/i.exec(s)
  if (!m) throw Error('CSS')
  if (s.length > 65536) throw Error('CSS size')
  const parts = m[3]!.split(',').map((s) => s.trim())
  const first = parts[0]?.startsWith('#') ? '' : parts.shift()!
  const list = parts.map((v, i) => {
    const found = /^(#[a-f0-9]{3,8})(?:\s+([\d.]+)%)?$/i.exec(v)
    if (!found) throw Error('CSS · HEX only')
    return { t: found[2] ? Number(found[2]) / 100 : i / (parts.length - 1), c: fromHex(found[1]!) }
  })
  const g = kind(
    imported(list),
    m[2] === 'linear' ? 'Linear' : m[2] === 'radial' ? 'Radial' : 'Conic',
  )
  if (m[1]) g.spread = 'Repeat'
  const angle = /(?:^|from )(-?[\d.]+)deg/.exec(first)
  if (angle) g.transform = { ...g.transform, rotation: Number(angle[1]) - 90 }
  return g
}
function readSVG(s: string) {
  if (
    /<!|<\?|\bon\w+\s*=|href|style\s*=|<\/?(?!svg\b|defs\b|stop\b|rect\b|(?:linear|radial)Gradient\b)[a-z]/i.test(
      s,
    ) ||
    /url\(\s*[^#]/i.test(s)
  )
    throw Error('Unsafe SVG')
  if (s.length > 262144) throw Error('SVG size')
  const doc = new DOMParser().parseFromString(s, 'image/svg+xml')
  const root = doc.querySelector('linearGradient,radialGradient')
  if (!root || doc.querySelector('parsererror')) throw Error('SVG')
  const value = (s: string) => (s.endsWith('%') ? parseFloat(s) / 100 : Number(s))
  const rows = [...root.querySelectorAll('stop')].map((el) => ({
    c: fromHex(el.getAttribute('stop-color') ?? '', value(el.getAttribute('stop-opacity') ?? '1')),
    t: value(el.getAttribute('offset') ?? '0'),
  }))
  const g = kind(imported(rows), root.localName === 'linearGradient' ? 'Linear' : 'Radial')
  const attr = (k: string, d: number) => value(root.getAttribute(k) ?? String(d))
  if (g.type === 'Linear') {
    g.start = { x: attr('x1', 0), y: attr('y1', 0) }
    g.end = { x: attr('x2', 1), y: attr('y2', 0) }
  } else {
    g.start = { x: attr('cx', 0.5), y: attr('cy', 0.5) }
    g.end = { x: g.start.x + attr('r', 0.5), y: g.start.y }
  }
  g.spread =
    root.getAttribute('spreadMethod') === 'repeat'
      ? 'Repeat'
      : root.getAttribute('spreadMethod') === 'reflect'
        ? 'Reflect'
        : 'Pad'
  return g
}
export function parse(text: string, extension: string): Definition[] {
  if (text.length > 8 * 1024 ** 2) throw Error('size')
  const s = text.trim()
  if (['css', 'ggr', 'svg'].includes(extension))
    return [
      schema.parse(
        extension === 'css' ? readCSS(s) : extension === 'ggr' ? readGGR(s) : readSVG(s),
      ),
    ]
  const value = JSON.parse(s)
  return value.format === 'BARA_GRADIENT' ? [single.parse(value).gradient] : pack.parse(value).items
}
export const duplicate = (g: Definition) => ({
  ...g,
  id: uid(),
  name: (g.name + ' copy').slice(0, 128),
})
