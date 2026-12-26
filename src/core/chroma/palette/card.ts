import { visible, check, type Palette } from './model'
import { hex, format } from '../text'
import { luminance, mapped } from '../math'
export const designs = [
  'Minimal',
  'Professional',
  'Horizontal',
  'Vertical',
  'Grid',
  'Brand Guide',
  'Color Strip',
  'Material Board',
] as const
export const options = {
  design: 'Professional' as (typeof designs)[number],
  width: 1920,
  height: 1080,
  names: true,
  codes: true,
  alpha: true,
}
const escape = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replace(/\s+/g, ' ')
export function card(p: Palette, o = options) {
  const { width: w, height: h, design: d } = o,
    list = visible(p)
  const strip = d === 'Color Strip',
    clean = strip || d === 'Minimal',
    board = d === 'Material Board',
    brand = d === 'Brand Guide'
  check(
    list.length &&
      list.length <= 1024 &&
      [w, h].every((n) => Number.isInteger(n) && n >= 64 && n <= 8192) &&
      w * h <= 33554432,
  )
  const pad = strip ? 0 : Math.min(w, h) * 0.035,
    top = clean ? pad : pad * 4
  const cols =
    strip || d === 'Horizontal'
      ? list.length
      : d === 'Vertical'
        ? 1
        : Math.min(
            list.length,
            Math.max(1, Math.round(Math.sqrt(((list.length * w) / h) * (brand ? 0.58 : 1)))),
          )
  const rows = Math.ceil(list.length / cols),
    cw = (w - 2 * pad) / cols,
    ch = (h - top - pad) / rows
  const gap = strip ? 0 : Math.min(pad * 0.38, cw * 0.12, ch * 0.12)
  const text = (
    x: number,
    y: number,
    s: string,
    n: number,
    fill = '#1e242d',
    max = w - 2 * pad,
  ) => {
    const fit = Array.from(s).reduce((a, b) => a + (b.charCodeAt(0) > 255 ? 1.1 : 0.68), 0) * n
    return (
      '<text x="' +
      x +
      '" y="' +
      y +
      '" fill="' +
      fill +
      '" font-size="' +
      n +
      '" ' +
      (fit > max ? 'textLength="' + max + '" lengthAdjust="spacingAndGlyphs"' : '') +
      '>' +
      escape(s) +
      '</text>'
    )
  }
  const shapes = list
    .map((c, i) => {
      const x = pad + (i % cols) * cw,
        y = top + Math.floor(i / cols) * ch,
        v = mapped(c.color),
        ink = luminance(v) > 0.25 ? '#07121d' : 'white',
        bg = hex(v, o.alpha && v.a !== 1)
      const lines = [
        o.names ? c.name : '',
        o.codes ? hex(v, o.alpha && v.a !== 1) : '',
        clean ? '' : c.role,
        ...(!clean && o.codes && d !== 'Grid'
          ? [format(v, 'rgb'), format(v, 'hsl'), format(v, 'oklch')]
          : []),
        brand ? c.description : '',
      ].filter(Boolean)
      const size = Math.min(cw * 0.07, (ch * 0.38) / (lines.length || 1)),
        inset = cw * 0.04
      const bh = clean || board ? ch - gap : ch - gap - 1.4 * lines.length * size
      const label = strip
        ? ''
        : lines
            .map((line, k) =>
              text(
                x + inset,
                y +
                  (clean || board ? ch - gap - 1.4 * size * lines.length : bh) +
                  (k + 1) * 1.3 * size,
                line,
                size,
                clean || board ? ink : '#1b2733',
                cw - gap - inset * 2,
              ),
            )
            .join('')
      return (
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        (cw - gap) +
        '" height="' +
        bh +
        '" rx="' +
        (board ? gap * 2 : 0) +
        '" fill="' +
        bg +
        '"/>' +
        label
      )
    })
    .join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" font-family="sans-serif">' +
    (strip ? '' : '<rect width="100%" height="100%" fill="#f5f5f5"/>') +
    (clean
      ? ''
      : text(pad, pad * 1.9, p.name, pad * 1.1) +
        text(pad, pad * 3, brand ? p.guide : p.description || p.category, pad * 0.56)) +
    shapes +
    '</svg>'
  )
}
export async function pngCard(svg: string, width: number, height: number) {
  const image = new Image(),
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    image.src = url
    await image.decode()
    const el = document.createElement('canvas')
    el.width = width
    el.height = height
    el.getContext('2d')!.drawImage(image, 0, 0)
    const blob = await new Promise<Blob>((ok, fail) =>
      el.toBlob((b) => (b ? ok(b) : fail(Error()))),
    )
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}
