import { png } from '../../../engines/channels/png'
import { bytes, decode, map } from '../math'
import { format, hex } from '../text'
import { type Harmony } from './model'
import { output, ratios } from './rules'
import { serialize } from './presets'
export const formats = [
  'HEX',
  'rgb',
  'hsl',
  'oklch',
  'CSS',
  'JSON',
  'SVG',
  'PNG',
  'bharmony',
] as const
export type Format = (typeof formats)[number]
export function entries(s: Harmony) {
  const w = ratios(s.colors.map((c) => c.weight))
  return s.colors.map((item, i) => {
    const { role, name } = item,
      c = output(s, item),
      rgb = bytes(c)
    return {
      name,
      role,
      weight: w[i],
      hex: hex(c, c.a !== 1),
      rgb,
      alpha: c.a,
      rgba: [...rgb, Math.round(c.a * 255)],
      normalized: c.v,
      linearRGB: map(c.v, decode),
    }
  })
}
export function paletteImage(s: Harmony, width = 960, height = 160) {
  const data = new Uint8Array(width * height * 4),
    list = entries(s)
  for (let i = 0; i < width * height; i++)
    data.set(list[Math.floor(((i % width) * list.length) / width)]!.rgba, i * 4)
  return png({ width, height, data })
}
const escapeXML = (s: string) =>
  s
    .replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
export function exportText(s: Harmony, f: Exclude<Format, 'PNG'>) {
  const list = entries(s)
  switch (f) {
    case 'JSON':
      return JSON.stringify(
        {
          format: 'BARA_CHROMA_COLORS',
          version: 1,
          name: s.name,
          colorSpace: 'srgb',
          colors: list,
        },
        null,
        2,
      )
    case 'CSS': {
      const counts = new Map<string, number>()
      return (
        ':root {\n' +
        list
          .map(({ role, hex }) => {
            const n = (counts.get(role) ?? 0) + 1
            counts.set(role, n)
            return '  --color-' + role + (n === 1 ? '' : '-' + n) + ': ' + hex + ';'
          })
          .join('\n') +
        '\n}'
      )
    }
    case 'SVG':
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
        list.length * 96 +
        ' 120"><title>' +
        escapeXML(s.name) +
        '</title>' +
        list
          .map(
            ({ name, hex }, i) =>
              '<rect x="' +
              i * 96 +
              '" width="96" height="120" fill="' +
              hex +
              '"><title>' +
              escapeXML(name) +
              '</title></rect>',
          )
          .join('') +
        '</svg>'
      )
    case 'bharmony':
      return serialize(s)
    case 'HEX':
      return list.map((c) => c.hex).join('\n')
    default:
      return s.colors.map((c) => format(output(s, c), f)).join('\n')
  }
}
