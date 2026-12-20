import { surface, snapshot } from './surface'
import { header } from './registry'
import { check, MiB } from './project/limits'
import { supported, valid } from './binary'
import type { Size } from '../../core/types/geometry'

const allowed = new Set(
  'svg g defs path rect circle ellipse line polyline polygon linearGradient radialGradient stop clipPath text tspan title desc'.split(
    ' ',
  ),
)
const attributes = new Set(
  'xmlns viewBox width height id x y x1 x2 y1 y2 cx cy r rx ry fx fy d points transform gradientTransform gradientUnits spreadMethod offset stop-color stop-opacity opacity fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit clip-path clip-rule clipPathUnits font-family font-size font-weight font-style text-anchor dominant-baseline letter-spacing preserveAspectRatio color'.split(
    ' ',
  ),
)
export function vector(text: string) {
  check(text.length <= 2 * MiB, 'tooLarge')
  const xml = text.trim().replace(/^<\?xml\s+[^?]*\?>/, '')
  check(!/<!DOCTYPE|<!ENTITY|<\?|<!\[CDATA/i.test(xml), 'unsafeSvg')
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement
  valid(root.localName === 'svg' && root.namespaceURI === 'http://www.w3.org/2000/svg')
  let count = 0
  function scan(e: Element, level: number, clip: boolean) {
    check(level < 32 && ++count <= 10000, 'tooLarge')
    check(e.namespaceURI === root.namespaceURI && allowed.has(e.tagName), 'unsafeSvg')
    for (const { name, value } of e.attributes) {
      check(attributes.has(name) && !/[\\@]|\/\*|javascript:|data:/i.test(value), 'unsafeSvg')
      if (/url\s*\(/i.test(value))
        check(
          ['fill', 'stroke', 'clip-path'].includes(name) &&
            !(clip && name === 'clip-path') &&
            /^url\(#[\w.-]+\)$/.test(value),
          'unsafeSvg',
        )
    }
    for (const child of e.children) scan(child, level + 1, clip || e.tagName === 'clipPath')
  }
  scan(root, 0, false)
  const view = root.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
  if (view) valid(view.length === 4 && view.every(Number.isFinite) && view[2]! > 0 && view[3]! > 0)
  const read = (key: string) => {
    const s = root.getAttribute(key)
    if (!s || s.endsWith('%')) return
    supported(/^[\d.]+(px)?$/.test(s))
    return Number.parseFloat(s)
  }
  const w = read('width'),
    h = read('height')
  const width = w ?? (h && view ? (h * view[2]!) / view[3]! : (view?.[2] ?? 300))
  const height = h ?? (w && view ? (w * view[3]!) / view[2]! : (view?.[3] ?? 150))
  const info = header('svg', Math.round(width), Math.round(height))
  if (!view) root.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
  return {
    info,
    async raster(size: Size, matte?: string) {
      header('svg', size.width, size.height)
      root.setAttribute('width', String(size.width))
      root.setAttribute('height', String(size.height))
      const url = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }),
      )
      try {
        const img = new Image()
        img.src = url
        await img.decode()
        const c = surface(size.width, size.height),
          ctx = c.getContext('2d')!
        if (matte) {
          ctx.fillStyle = matte
          ctx.fillRect(0, 0, size.width, size.height)
        }
        ctx.drawImage(img, 0, 0)
        return await snapshot(c)
      } finally {
        URL.revokeObjectURL(url)
      }
    },
  }
}
