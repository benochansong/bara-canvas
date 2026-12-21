import { useLayoutEffect, useRef } from 'react'
import type { Session } from '../../engines/masks/studio'
import { coverage, inDocument } from '../../engines/clipboard/mask'
import { origin } from '../../engines/render/coordinates'
import { composite } from '../../engines/render/compositor'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useMasks } from '../../services/maskSession'
import { rgb } from '../../engines/brush/settings'

type Props = { tab: Tab; s: Session }
function Side({ tab, s, before, clip }: { before: boolean; clip?: string } & Props) {
  const ref = useRef<HTMLCanvasElement>(null),
    area = useWorkspace((w) => w.area)
  const { doc, view } = tab,
    { preview, raw, l } = s,
    m = before ? s.source : s.shown
  const { color, opacity, selected } = useMasks()
  useLayoutEffect(() => {
    const c = ref.current!,
      o = origin(doc, area, view),
      z = view.zoom,
      d = devicePixelRatio
    const left = Math.max(0, Math.round(o.x * d)),
      top = Math.max(0, Math.round(o.y * d))
    c.width = Math.max(
      0,
      Math.min(Math.round((o.x + doc.width * z) * d), Math.ceil(area.width * d)) - left,
    )
    c.height = Math.max(
      0,
      Math.min(Math.round((o.y + doc.height * z) * d), Math.ceil(area.height * d)) - top,
    )
    if (!c.width || !c.height) return
    Object.assign(c.style, {
      left: left / d + 'px',
      top: top / d + 'px',
      width: c.width / d + 'px',
      height: c.height / d + 'px',
    })
    const g = c.getContext('2d', { willReadFrequently: true })!
    const mask = raw ? { ...m, feather: 0, density: 1, enabled: true } : m,
      layer = { ...l, pasteMask: mask }
    const x = o.x * d - left,
      y = o.y * d - top,
      k = z * d
    if (preview !== 'lmOnly') {
      const alone = ['mxOnBlack', 'mxOnWhite', 'mxTransparent'].includes(preview)
      const layers = doc.layers.map((a) => (a === l ? layer : a))
      if (preview === 'mxLayers') {
        // Hide upper siblings along the active branch, preserving parent groups.
        let base: typeof l = layer
        while (true) {
          const i = layers.indexOf(base)
          for (let j = i + 1; j < layers.length; j++)
            if (layers[j]!.parentId === base.parentId) layers[j] = { ...layers[j]!, visible: false }
          const parent = layers.find((v) => v.id === base.parentId)
          if (!parent) break
          base = parent
        }
      }
      g.setTransform(k, 0, 0, k, x, y)
      composite(g, { ...doc, layers }, alone ? layer : undefined)
      g.resetTransform()
    }
    if (preview === 'lmOnly' || preview === 'lmOverlay') {
      const img = g.getImageData(0, 0, c.width, c.height),
        a = img.data
      const read = coverage(inDocument(l, mask)),
        tint = rgb(color)
      for (let j = 0, i = 0; j < c.height; j++)
        for (let u = 0; u < c.width; u++, i += 4) {
          const v = read((u + 0.5 - x) / k, (j + 0.5 - y) / k)
          if (preview === 'lmOnly') {
            a[i] = a[i + 1] = a[i + 2] = v * 255
            a[i + 3] = 255
          } else {
            const alpha = ((selected ? v : 1 - v) * opacity) / 100,
              b = (a[i + 3]! / 255) * (1 - alpha)
            for (let n = 0; n < 3; n++)
              a[i + n] = (a[i + n]! * b + tint[n]! * alpha) / (b + alpha || 1)
            a[i + 3] = 255 * (alpha + b)
          }
        }
      g.putImageData(img, 0, 0)
    }
  }, [area, doc, view, l, m, preview, raw, opacity, color, selected])
  return (
    <div className="mx-screen" style={{ clipPath: clip }}>
      <canvas
        data-side={before ? 'before' : 'after'}
        ref={ref}
        style={{
          backgroundColor:
            preview === 'mxOnBlack' ? 'black' : preview === 'mxOnWhite' ? 'white' : undefined,
        }}
      />
    </div>
  )
}
export function Compare({ tab, s }: Props) {
  const { compare, hold, split } = s,
    v = compare === 'mxVertical',
    both = v || compare === 'mxHorizontal'
  if (!hold && compare === 'mxAfter' && !s.raw && s.preview === 'mxNormal') return null
  return (
    <>
      {!hold && compare !== 'mxBefore' && <Side tab={tab} s={s} before={false} />}
      {(hold || both || compare === 'mxBefore') && (
        <Side
          tab={tab}
          s={s}
          before
          clip={
            both && !hold
              ? v
                ? 'inset(0 ' + (100 - split) + '% 0 0)'
                : 'inset(0 0 ' + (100 - split) + '% 0)'
              : undefined
          }
        />
      )}
    </>
  )
}
