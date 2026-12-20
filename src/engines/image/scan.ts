import type { RasterDocument } from '../../core/document/model'
import { LayerTree } from '../../core/layer/tree'
import type { Bounds, Point, Size } from '../../core/types/geometry'
import { resources } from '../../services/resources'
import { composite } from '../render/compositor'
import { corners, rect, translate } from '../transform/matrix'
import { reframe, unionCanvas } from './geometry'
import type { Progress } from './processing'
export const trimDefaults = {
  mode: 'alphaTrim' as 'alphaTrim' | 'topColor' | 'bottomColor' | 'customColor',
  color: '#ffffff',
  threshold: 1,
  tolerance: 0,
  padding: 0,
  top: true,
  bottom: true,
  left: true,
  right: true,
}
export type Trim = typeof trimDefaults
const pause = () => new Promise((r) => setTimeout(r, 0))
export function scanner(s: Size, opts: Trim, reference: number[]) {
  let x0 = s.width,
    y0 = s.height,
    x1 = 0,
    y1 = 0
  const alpha = opts.mode === 'alphaTrim'
  function visit(data: Uint8ClampedArray, start: number) {
    for (let i = 0; i < data.length; i += 4) {
      if (
        alpha
          ? data[i + 3]! < opts.threshold
          : Math.max(
              Math.abs(data[i]! - reference[0]!),
              Math.abs(data[i + 1]! - reference[1]!),
              Math.abs(data[i + 2]! - reference[2]!),
              Math.abs(data[i + 3]! - reference[3]!),
            ) <= opts.tolerance
      )
        continue
      const x = (i / 4) % s.width,
        y = start + Math.floor(i / 4 / s.width)
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x + 1)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y + 1)
    }
  }
  function result() {
    if (x1 === 0) return
    const p = Math.round(opts.padding),
      x = opts.left ? Math.max(0, x0 - p) : 0,
      y = opts.top ? Math.max(0, y0 - p) : 0
    return {
      x,
      y,
      width: (opts.right ? Math.min(s.width, x1 + p) : s.width) - x,
      height: (opts.bottom ? Math.min(s.height, y1 + p) : s.height) - y,
    }
  }
  return { visit, result }
}
function context(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw Error('canvasError')
  return ctx
}
export async function trim(
  doc: RasterDocument,
  opts: Trim,
  signal: AbortSignal,
  progress: Progress,
) {
  const { width, height } = doc
  const rows = Math.min(128, height)
  const ctx = context(width, rows)
  function sample(y: number) {
    ctx.resetTransform()
    ctx.clearRect(0, 0, width, rows)
    ctx.translate(0, -y)
    composite(ctx, doc, undefined, { x: 0, y, width, height: rows })
    if (ctx.isContextLost?.()) throw Error('canvasError')
    return ctx.getImageData(0, 0, width, Math.min(height - y, rows)).data
  }
  try {
    const color =
      opts.mode === 'customColor'
        ? [
            ...opts.color
              .slice(1)
              .match(/../g)!
              .map((x) => parseInt(x, 16)),
            255,
          ]
        : opts.mode === 'topColor'
          ? Array.from(sample(0).slice(0, 4))
          : opts.mode === 'bottomColor'
            ? Array.from(sample(height - 1).slice(-4))
            : []
    const scan = scanner(doc, opts, color)
    for (let y = 0; y < height; y += rows) {
      signal.throwIfAborted()
      scan.visit(sample(y), y)
      progress(Math.min(1, (y + rows) / height))
      if (y % (rows * 4) === 0) await pause()
    }
    return scan.result()
  } finally {
    ctx.canvas.width = 0
  }
}
export function framed(doc: RasterDocument, b: Bounds) {
  return reframe(doc, b, translate(-b.x, -b.y))
}
export async function reveal(
  doc: RasterDocument,
  hidden: boolean,
  signal: AbortSignal,
  progress: Progress,
) {
  const tree = new LayerTree(doc.layers),
    points: Point[] = [],
    known = new Map<string, boolean>()
  const layers = tree.layers.filter((l) => l.resourceId || (l.type === 'background' && l.color))
  for (const [index, l] of layers.entries()) {
    signal.throwIfAborted()
    if (
      !hidden &&
      (!tree.visible(l) ||
        !l.opacity ||
        !l.fillOpacity ||
        tree.ancestors(l).some((p) => !p.opacity || !p.fillOpacity))
    )
      continue
    if (l.resourceId) {
      const id = l.resourceId
      if (!known.has(id)) {
        const source = resources.get(id),
          ctx = context(l.width, 128)
        let visible = false
        try {
          for (let y = 0; y < l.height && !visible; y += 128) {
            signal.throwIfAborted()
            ctx.drawImage(source, 0, y, l.width, 128, 0, 0, l.width, 128)
            const data = ctx.getImageData(0, 0, l.width, 128).data
            if (ctx.isContextLost?.()) throw Error('canvasError')
            for (let i = 3; i < data.length; i += 4)
              if (data[i]) {
                visible = true
                break
              }
            if (y % 512 === 0) await pause()
          }
        } finally {
          ctx.canvas.width = 0
        }
        known.set(id, visible)
      }
      if (!known.get(id)) continue
    }
    points.push(...corners(l))
    progress((index + 1) / layers.length)
  }
  return unionCanvas(doc, points.length ? points : rect(doc))
}
