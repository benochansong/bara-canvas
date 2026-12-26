import { exponent, processRGB } from '../../core/chroma/profile'
import { applyStack } from '../filters/cache'
import { drawAdjustment } from '../adjust/render'
import { applyVector } from '../vector/raster'
import { FilterField } from '../local/filter'
import { applyRetouch } from '../retouch/render'
import { applyMask, inDocument } from '../clipboard/mask'
import { renderStyle } from '../styles/renderer'
import { visibleStyle } from '../styles/model'
import { clipBlocks, stamp } from './clipping'
import { groupBlocks } from './groups'
import { resolveStacks, siblingIndex } from '../../core/layer/clipping'
import { painted, paintColor } from './effects'
import { layerRegistry } from '../../core/layer/registry'
import { corners } from '../transform/matrix'
import { reduced, drawMapped } from '../transform/sampling'
import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { operation, software, blendStats, surface } from '../blend/renderer'
import { isIdentity, modes, type BlendMode } from '../../core/layer/blend'
import type { Bounds } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { intersects, layerBounds, layerRegions } from './regions'

export { operations } from '../../core/layer/blend'
export const panelOrder = (layers: Layer[]) => [...layers].reverse()

export function supportsBlend(mode: BlendMode) {
  return modes.includes(mode)
}

// Isolate group pixels in device space. Block borders use
// integer ownership so nested groups never allocate one full document per level.
export function composite(
  ctx: CanvasRenderingContext2D,
  doc: RasterDocument,
  single?: Layer,
  region?: Bounds,
) {
  const power = exponent(doc.chroma)
  if (power) {
    const { width, height } = ctx.canvas
    const g = surface(width, height)
    ctx.save()
    try {
      g.setTransform(ctx.getTransform())
      g.imageSmoothingEnabled = ctx.imageSmoothingEnabled
      composite(g, { ...doc, chroma: undefined }, single, region)
      for (let y = 0; y < height; y += 128) {
        const pixels = g.getImageData(0, y, width, Math.min(128, height - y))
        processRGB(pixels.data, power)
        g.putImageData(pixels, 0, y)
      }
      if (g.isContextLost?.()) throw Error('canvasError')
      ctx.resetTransform()
      ctx.drawImage(g.canvas, 0, 0)
    } finally {
      ctx.restore()
      g.canvas.width = 0
    }
    return
  }
  const children =
    !single || single.type === 'group'
      ? siblingIndex(doc.layers)
      : new Map<string | null, Layer[]>()
  const contextKey = JSON.stringify([
    doc.width,
    doc.height,
    region,
    doc.globalLight,
    ctx.getContextAttributes?.().willReadFrequently,
  ])
  let mask: CanvasRenderingContext2D | undefined
  const initial = ctx.getTransform()
  const stabilize = !region && ctx.getContextAttributes?.().willReadFrequently === true
  function coverage(g: CanvasRenderingContext2D) {
    if (!mask) mask = surface(ctx.canvas.width, ctx.canvas.height)
    const m = g.getTransform()
    mask.drawImage(g.canvas, Math.round(initial.e - m.e), Math.round(initial.f - m.f))
  }
  let sampling = 0
  function styled(
    out: CanvasRenderingContext2D,
    l: Layer,
    paint: (g: CanvasRenderingContext2D) => void,
  ) {
    const box = l.type === 'group' ? layerRegions(doc, l).transform : layerBounds(l)
    software(
      out,
      {
        ...l,
        fillOpacity: 1,
        ...(l === single ? { blendMode: 'normal' as const, blending: undefined } : {}),
      },
      doc.id,
      (g) => {
        paint(g)
        renderStyle(
          g,
          doc.id + l.id,
          l.style!,
          box,
          { x: 0, y: 0, width: doc.width, height: doc.height },
          l.fillOpacity,
          doc.globalLight,
          (q) => {
            sampling++
            try {
              paint(q)
            } finally {
              sampling--
            }
          },
        )
      },
      coverage,
      undefined,
      l.type === 'group' ? undefined : layerRegions(doc, l).visual,
    )
  }
  const fields = new Map<Layer, FilterField>()
  function drawList(out: CanvasRenderingContext2D, list: Layer[]) {
    for (const { base, items, start: i } of resolveStacks(list)) {
      if (!items.length && !base.clipView) {
        if (base.localFilter) {
          if (base.visible) {
            let field = fields.get(base)
            if (!field) {
              // Reconstruct a document-space patch of the lower stack including its halo.
              const prefix = list.slice(0, i)
              field = new FilterField(
                {
                  size: doc,
                  copy: (b) => {
                    const g = surface(b.width, b.height)
                    g.translate(-b.x, -b.y)
                    sampling++
                    try {
                      drawList(g, prefix)
                      return { ...b, data: g.getImageData(0, 0, b.width, b.height).data }
                    } finally {
                      sampling--
                      g.canvas.width = 0
                    }
                  },
                },
                base.localFilter.settings,
                false,
                24,
                doc.id + '/' + base.id,
              )
              fields.set(base, field)
            }
            applyRetouch(out, base, field)
          }
        } else draw(out, base)
        continue
      }
      const area = base.type === 'group' ? layerRegions(doc, base).transform : layerBounds(base)
      if (
        !sampling &&
        region &&
        !base.clipView &&
        !intersects(region, layerRegions(doc, base).visual)
      )
        continue
      const key = doc.id + stamp(base, children) + contextKey
      if (base.visible && !base.clipView && visibleStyle(base.style)) {
        styled(out, base, (g) =>
          clipBlocks(
            g,
            {
              ...base,
              style: undefined,
              opacity: 1,
              fillOpacity: 1,
              blending: undefined,
              blendView: undefined,
            },
            items,
            key,
            'source-over',
            draw,
            area,
          ),
        )
        continue
      }
      const op = base.clipView ? 'source-over' : operation(base)
      if (op) {
        clipBlocks(out, base, items, key, op, draw, area, doc.width / 2)
      } else if (base.visible) {
        software(
          out,
          base,
          doc.id,
          (g) =>
            clipBlocks(
              g,
              { ...base, opacity: 1, fillOpacity: 1, blending: undefined, blendView: undefined },
              items,
              key,
              'source-over',
              draw,
              area,
            ),
          coverage,
          base.blending?.enabled
            ? (g) => raw(g, { ...base, opacity: 1, fillOpacity: 1 }, 'source-over')
            : undefined,
        )
      }
    }
  }
  function draw(out: CanvasRenderingContext2D, l: Layer) {
    if (l !== single && !l.visible) return
    if (l.type === 'adjustment') return drawAdjustment(out, l, doc)
    if (l.retouch) return applyRetouch(out, l)
    if (visibleStyle(l.style)) {
      if (
        !sampling &&
        region &&
        l.type !== 'group' &&
        !intersects(region, layerRegions(doc, l).visual)
      )
        return
      styled(out, l, (g) => raw(g, { ...l, opacity: 1, fillOpacity: 1 }, 'source-over'))
      return
    }
    const op = l === single || l.composition === 'passThrough' ? 'source-over' : operation(l)
    if (op) {
      blendStats.route = 'Native'
      raw(out, l, op)
    } else {
      if (!l.blendView && (!l.opacity || !l.fillOpacity)) return
      if (
        !sampling &&
        region &&
        !l.blendView &&
        l.type !== 'group' &&
        !intersects(region, layerBounds(l))
      )
        return
      software(
        out,
        l,
        doc.id,
        (g) => {
          const bitmap = l.resourceId && resources.get(l.resourceId, true)
          const m = g.getTransform()
          const resampled =
            bitmap &&
            (bitmap.width !== l.width ||
              bitmap.height !== l.height ||
              !isIdentity(l.transform) ||
              m.a !== 1 ||
              m.d !== 1 ||
              m.b ||
              m.c)
          raw(g, { ...l, opacity: 1, fillOpacity: 1 }, 'source-over', !!resampled)
        },
        coverage,
        undefined,
        l.type === 'group' ? undefined : layerBounds(l),
      )
    }
  }
  function raw(
    out: CanvasRenderingContext2D,
    l: Layer,
    op: GlobalCompositeOperation,
    precise = false,
  ) {
    if ((l !== single && !l.visible) || !l.opacity || !l.fillOpacity) return
    if (!sampling && region && l.type !== 'group' && !intersects(region, layerBounds(l))) return
    out.save()
    try {
      out.globalAlpha = l.opacity * l.fillOpacity
      const kind = layerRegistry[l.type].render(l)
      if (kind === 'empty') return
      out.globalCompositeOperation = op
      if (out.globalCompositeOperation !== op) throw new Error('unsupportedFeature')
      const alpha = l.pasteMask?.enabled === false ? undefined : l.pasteMask
      const vector = l.vectorMask?.enabled
      if (kind === 'children' || alpha || vector) {
        const list = kind === 'children' ? children.get(l.id) : undefined
        if (kind === 'children' && !list) return
        if (list) {
          const key =
            l.composition === 'passThrough' || sampling || l.blendView
              ? undefined
              : doc.id + stamp(l, children) + contextKey
          if (l.filterStack?.enabled) {
            const full = surface(doc.width, doc.height)
            try {
              sampling++
              try {
                drawList(full, list)
              } finally {
                sampling--
              }
              applyStack(
                full,
                'group/' + doc.id + '/' + list.map((c) => stamp(c, children)).join(','),
                l.filterStack,
              )
              groupBlocks(out, doc, l, key, (g) => g.drawImage(full.canvas, 0, 0))
            } finally {
              full.canvas.width = 0
            }
          } else groupBlocks(out, doc, l, key, (g) => drawList(g, list))
          return
        }
        const transform = out.getTransform()
        out.resetTransform()
        for (let y = 0; y < out.canvas.height; y += 1024)
          for (let x = 0; x < out.canvas.width; x += 1024) {
            const w = Math.min(1024, out.canvas.width - x),
              h = Math.min(1024, out.canvas.height - y)
            const temp = document.createElement('canvas')
            try {
              temp.width = w
              temp.height = h
              const inner = temp.getContext('2d', { willReadFrequently: true })
              if (!inner) throw new Error('canvasError')
              inner.imageSmoothingEnabled = out.imageSmoothingEnabled
              inner.imageSmoothingQuality = out.imageSmoothingQuality
              inner.translate(-x, -y)
              inner.transform(
                transform.a,
                transform.b,
                transform.c,
                transform.d,
                transform.e,
                transform.f,
              )
              raw(
                inner,
                {
                  ...l,
                  pasteMask: undefined,
                  vectorMask: undefined,
                  visible: true,
                  opacity: 1,
                  fillOpacity: 1,
                },
                'source-over',
                precise,
              )
              if (vector) applyVector(inner, l, doc)
              else if (alpha) applyMask(inner, inDocument(l, alpha))
              if (inner.isContextLost?.()) throw new Error('canvasError')
              out.drawImage(temp, x, y)
            } finally {
              temp.width = temp.height = 0
            }
          }
      } else {
        if (l.resourceId && l.gradientFill?.anchor === 'Document') {
          out.beginPath()
          for (const p of corners(l)) out.lineTo(p.x, p.y)
          out.closePath()
          out.clip()
          out.drawImage(
            painted(resources.get(l.resourceId, true), l, stabilize),
            0,
            0,
            doc.width,
            doc.height,
          )
          return
        }
        if (l.resourceId && (precise || l.projection || l.interpolation === 'bilinear')) {
          drawMapped(out, l, painted(resources.get(l.resourceId, true), l))
          return
        }
        if (l.interpolation === 'nearest') out.imageSmoothingEnabled = false
        if (l.interpolation === 'highQuality') {
          out.imageSmoothingEnabled = true
          out.imageSmoothingQuality = 'high'
        }
        if (l.type === 'background' && l.color && l.projection) {
          out.beginPath()
          for (const p of corners(l)) out.lineTo(p.x, p.y)
          out.closePath()
          out.fillStyle = paintColor(l.color, l.effects)
          out.fill()
          return
        }
        out.translate(l.x, l.y)
        if (!isIdentity(l.transform)) out.transform(...l.transform)
        if (l.resourceId) {
          const img = painted(resources.get(l.resourceId, true), l, stabilize)
          const { a, b, c, d } = out.getTransform()
          out.drawImage(
            l.smart ? reduced(img, Math.max(Math.hypot(a, b), Math.hypot(c, d)), l) : img,
            0,
            0,
            l.width,
            l.height,
          )
        } else if (l.type === 'background' && l.color) {
          out.fillStyle = paintColor(l.color, l.effects)
          out.fillRect(0, 0, l.width, l.height)
        }
      }
    } finally {
      out.restore()
    }
  }
  ctx.save()
  try {
    ctx.beginPath()
    ctx.rect(0, 0, doc.width, doc.height)
    ctx.clip()
    const solo = !single && doc.layers.find((l) => l.clipView === 'cxVectorView' && l.vectorMask)
    if (solo) {
      const plane: Layer = {
        ...solo,
        pasteMask: undefined,
        vectorMask: { ...solo.vectorMask!, enabled: true },
      }
      ctx.fillStyle = 'black'
      ctx.fillRect(0, 0, doc.width, doc.height)
      const g = surface(ctx.canvas.width, ctx.canvas.height)
      try {
        g.fillStyle = 'white'
        g.fillRect(0, 0, g.canvas.width, g.canvas.height)
        g.setTransform(initial)
        applyVector(g, plane, doc)
        ctx.resetTransform()
        ctx.drawImage(g.canvas, 0, 0)
      } finally {
        g.canvas.width = 0
      }
    } else if (single) draw(ctx, single)
    else drawList(ctx, children.get(null) ?? [])
    if (mask) {
      ctx.resetTransform()
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.drawImage(mask.canvas, 0, 0)
    }
  } finally {
    if (mask) mask.canvas.width = 0
    ctx.restore()
  }
}
