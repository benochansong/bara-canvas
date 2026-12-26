import type { RasterDocument } from '../../core/document/model'
import type { Bounds, Size, Point } from '../../core/types/geometry'
import { origin, centered, type View } from './coordinates'
import { bounds, intersection, intersects, nonempty, covers, expand } from './regions'
import { composite } from './compositor'
import { cache } from './cache'
import { visibleTiles } from './tiles'
import { defaults, type Damage, type Frame, type Renderer, type RenderResult } from './types'
import { RenderEngine, releaseRenderSession } from './engine'
import { diagnostics } from './diagnostics'
export { composite }

export function context(canvas: HTMLCanvasElement, willReadFrequently = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently })
  if (!ctx || ctx.isContextLost?.()) throw new Error('canvasError')
  return ctx
}
function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
function background(ctx: CanvasRenderingContext2D, frame: Frame) {
  const { grid, solid, checker } = frame.settings
  if (grid === 'solid') return solid
  const tile = surface(2 * checker, 2 * checker)
  const pen = context(tile)
  pen.fillStyle = grid === 'light' ? '#ddd' : '#555'
  pen.fillRect(0, 0, tile.width, tile.height)
  pen.fillStyle = grid === 'light' ? '#bbb' : '#404040'
  pen.fillRect(0, 0, checker, checker)
  pen.fillRect(checker, checker, checker, checker)
  const pattern = ctx.createPattern(tile, 'repeat')
  tile.width = tile.height = 0
  return pattern ?? solid
}
function clip(ctx: CanvasRenderingContext2D, r: Bounds) {
  ctx.beginPath()
  ctx.rect(r.x, r.y, r.width, r.height)
  ctx.clip()
}
function transform(rect: Bounds, offset: Point, scale: number): Bounds {
  const x = Math.round(offset.x + rect.x * scale),
    y = Math.round(offset.y + rect.y * scale)
  return {
    x,
    y,
    width: Math.round(offset.x + (rect.x + rect.width) * scale) - x,
    height: Math.round(offset.y + (rect.y + rect.height) * scale) - y,
  }
}

function paintedSurface(
  frame: Frame,
  rect: Bounds,
  key: string,
  tile: boolean,
  factor: number,
  stats: RenderResult,
) {
  const { session, doc, layer } = frame
  const id = session + ':' + key
  const cached = cache.get(id)
  if (cached) return { canvas: cached, retained: true }
  const canvas = surface(Math.ceil(rect.width * factor), Math.ceil(rect.height * factor))
  try {
    const ctx = context(canvas)
    ctx.setTransform(factor, 0, 0, factor, -rect.x * factor, -rect.y * factor)
    ctx.imageSmoothingEnabled = frame.settings.quality !== 'pixelated'
    ctx.imageSmoothingQuality = 'high'
    composite(ctx, doc, layer, rect)
    if (ctx.isContextLost?.()) throw new Error('canvasError')
    stats.compositions++
    return {
      canvas,
      retained: cache.put(id, { canvas, session, sample: rect, tile, layer: layer?.id }),
    }
  } catch (error) {
    canvas.width = canvas.height = 0
    throw error
  }
}

interface Geometry {
  offset: Point
  scale: number
}
function geometry(frame: Frame): Geometry {
  const { view, doc, area, dpr } = frame
  const start = origin(doc, area, view)
  const scale = view.zoom * dpr
  const align = (n: number) => (Number.isInteger(scale) ? Math.floor(n * dpr) : n * dpr)
  return { offset: { x: align(start.x), y: align(start.y) }, scale }
}
function panStrips(ctx: CanvasRenderingContext2D, dx: number, dy: number, area: Size): Bounds[] {
  const r: Bounds[] = []
  ctx.save()
  try {
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(ctx.canvas, dx, dy)
  } finally {
    ctx.restore()
  }
  if (dx)
    r.push({ x: dx > 0 ? 0 : area.width + dx, y: 0, width: Math.abs(dx), height: area.height })
  if (dy)
    r.push({
      x: Math.max(0, dx),
      y: dy > 0 ? 0 : area.height + dy,
      width: area.width - Math.abs(dx),
      height: Math.abs(dy),
    })
  return r
}
export class Canvas2DRenderer implements Renderer {
  private canvas!: HTMLCanvasElement
  private previous?: Frame
  private view: View = centered()
  private damage: Damage = { kind: 'document' }
  private pattern?: CanvasPattern | string
  private patternKey = ''
  initialize(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }
  getCapabilities() {
    return { backend: 'Canvas 2D', gpuBackend: false, maxBufferSide: 16384 }
  }
  setViewport(view: View) {
    this.view = view
  }
  resize(area: Size, dpr: number) {
    const w = Math.round(area.width * dpr),
      h = Math.round(area.height * dpr)
    if (
      !Number.isFinite(w * h) ||
      w < 1 ||
      h < 1 ||
      Math.max(w, h) > this.getCapabilities().maxBufferSide ||
      w * h > 67108864
    )
      throw new RangeError('canvasError')
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
  }
  invalidate(damage: Damage) {
    this.damage = damage
  }
  clear() {
    this.previous = undefined
    this.pattern = undefined
    this.canvas.width = this.canvas.height = 0
  }
  dispose() {
    this.clear()
  }
  private regions(ctx: CanvasRenderingContext2D, f: Frame, g: Geometry): Bounds[] {
    const all = bounds(this.canvas)
    if (this.damage.kind === 'region') {
      const dirty = this.damage.rects.map((r) =>
        intersection(
          all,
          expand(transform(r, g.offset, g.scale), Math.ceil(4 * Math.max(1, g.scale))),
        ),
      )
      return dirty.filter(nonempty)
    }
    const old = this.previous
    if (
      this.damage.kind === 'viewport' &&
      old &&
      old.session === f.session &&
      old.doc.chroma === f.doc.chroma &&
      old.doc.layers === f.doc.layers &&
      old.settings === f.settings &&
      old.dpr === f.dpr &&
      old.view.zoom === f.view.zoom &&
      old.area.width === f.area.width &&
      old.area.height === f.area.height &&
      f.target === 'stage'
    ) {
      const start = geometry(old).offset
      const dx = g.offset.x - start.x,
        dy = g.offset.y - start.y
      if (
        Number.isInteger(dx) &&
        Number.isInteger(dy) &&
        (dx || dy) &&
        Math.abs(dx) < all.width / 2 &&
        Math.abs(dy) < all.height / 2
      )
        return panStrips(ctx, dx, dy, all)
    }
    return [all]
  }
  render(frame: Frame): RenderResult {
    const f = { ...frame, view: this.view }
    const ctx = context(this.canvas)
    const g = geometry(f)
    if (![g.scale, g.offset.x, g.offset.y].every(Number.isFinite) || g.scale <= 0)
      throw new Error('canvasError')
    const stats = { partial: false, visibleTiles: 0, fallback: false, compositions: 0 }
    try {
      const dirty = this.regions(ctx, f, g)
      stats.partial = !dirty.some((rect) => covers(rect, bounds(ctx.canvas)))
      this.present(ctx, f, g, stats.partial ? dirty : [bounds(ctx.canvas)], stats, false)
    } catch {
      cache.clear(f.session)
      this.pattern = undefined
      stats.fallback = true
      stats.partial = false
      this.present(ctx, f, g, [bounds(ctx.canvas)], stats, true)
    }
    if (ctx.isContextLost?.()) throw new Error('canvasError')
    this.previous = f
    return stats
  }
  private present(
    ctx: CanvasRenderingContext2D,
    f: Frame,
    g: Geometry,
    dirty: Bounds[],
    stats: RenderResult,
    direct: boolean,
  ) {
    const { doc, settings: s } = f
    const { scale, offset } = g
    const visible = intersection(bounds(doc), {
      x: -offset.x / scale,
      y: -offset.y / scale,
      width: ctx.canvas.width / scale,
      height: ctx.canvas.height / scale,
    })
    if (!dirty.length) return
    const repaint = this.damage.kind === 'region' && !stats.partial && doc.layers.length <= 2
    const auto =
      s.tiles === 'autoTiles' &&
      doc.width * doc.height >= 2_000_000 &&
      scale >= 0.5 &&
      (!f.view.autoFit || scale >= 1) &&
      !repaint
    // Re-evaluate crisp vector edges at screen resolution while inspecting anchors.
    const inspect =
      f.target === 'stage' &&
      scale > 1 &&
      doc.layers.some((l) => l.vectorMask?.enabled && !l.vectorMask.feather)
    const tiled = !direct && !inspect && f.target === 'stage' && (s.tiles === 'alwaysTiles' || auto)
    const list = tiled
      ? visibleTiles(doc, visible, s.tileSize, Math.max(4, Math.ceil(2 / scale)))
      : []
    stats.visibleTiles = list.length
    ctx.save()
    try {
      ctx.beginPath()
      for (const r of dirty) ctx.rect(r.x, r.y, r.width, r.height)
      ctx.clip()
      for (const r of dirty) ctx.clearRect(r.x, r.y, r.width, r.height)
      if (!nonempty(visible)) return
      ctx.imageSmoothingEnabled =
        s.quality === 'smooth' || (s.quality === 'automatic' && f.view.zoom < 3)
      ctx.imageSmoothingQuality = scale < 1 || s.smoothing === 'high' ? 'high' : 'low'
      ctx.save()
      try {
        if (tiled && scale < 1 && doc.width * doc.height <= 4_194_304) {
          // Stitch at native scale before a single minification filter to share its sampling phase.
          const merged = surface(doc.width, doc.height)
          try {
            const pen = context(merged)
            for (const tile of list) {
              const rect = tile.sample,
                b = tile.rect
              const { canvas, retained } = paintedSurface(
                f,
                rect,
                'tile/' + tile.id + '/' + rect.width + '/' + rect.height,
                true,
                1,
                stats,
              )
              pen.drawImage(
                canvas,
                b.x - rect.x,
                b.y - rect.y,
                b.width,
                b.height,
                b.x,
                b.y,
                b.width,
                b.height,
              )
              if (!retained) canvas.width = canvas.height = 0
            }
            ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y)
            clip(ctx, bounds(doc))
            ctx.drawImage(merged, 0, 0)
          } finally {
            merged.width = merged.height = 0
          }
        } else if (tiled) {
          for (const tile of list) {
            const target = transform(tile.rect, offset, scale)
            if (!tile.col) {
              target.width += target.x - Math.floor(offset.x)
              target.x = Math.floor(offset.x)
            }
            if (!tile.row) {
              target.height += target.y - Math.floor(offset.y)
              target.y = Math.floor(offset.y)
            }
            if (tile.rect.x + tile.rect.width === doc.width)
              target.width = Math.ceil(offset.x + scale * doc.width) - target.x
            if (tile.rect.y + tile.rect.height === doc.height)
              target.height = Math.ceil(offset.y + scale * doc.height) - target.y
            if (!nonempty(target) || !dirty.some((r) => intersects(r, target))) continue
            const rect = tile.sample
            const { canvas, retained } = paintedSurface(
              f,
              rect,
              'tile/' + tile.id + '/' + rect.width + '/' + rect.height,
              true,
              1,
              stats,
            )
            ctx.save()
            try {
              clip(ctx, target)
              ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y)
              ctx.drawImage(canvas, rect.x, rect.y)
            } finally {
              ctx.restore()
              if (!retained) canvas.width = canvas.height = 0
            }
          }
        } else {
          ctx.setTransform(scale, 0, 0, scale, offset.x, offset.y)
          const preview = f.target !== 'stage'
          const small = doc.width * doc.height < 2_000_000 && (doc.layers.length > 2 || scale < 1)
          const reduced =
            doc.width * doc.height > 4_194_304 &&
            !f.view.autoFit &&
            scale < 0.5 &&
            doc.width * doc.height * scale * scale <= 2_000_000 &&
            s.quality !== 'pixelated'
          if (!direct && !inspect && (preview || small || reduced)) {
            const factor = preview ? Math.min(1, scale) : reduced ? scale : 1
            const key = [f.target, f.layer?.id ?? 'all', factor, s.quality].join('/')
            const { canvas, retained } = paintedSurface(f, bounds(doc), key, false, factor, stats)
            try {
              clip(ctx, bounds(doc))
              ctx.scale(1 / factor, 1 / factor)
              ctx.drawImage(canvas, 0, 0)
            } finally {
              if (!retained) canvas.width = canvas.height = 0
            }
          } else {
            composite(ctx, doc, f.layer, visible)
            stats.compositions++
          }
        }
      } finally {
        ctx.restore()
      }
      // Add the checker behind already blended transparent artwork.
      const key = [s.checker, s.grid, s.solid].join()
      if (!this.pattern || key !== this.patternKey) {
        this.pattern = background(ctx, f)
        this.patternKey = key
      }
      ctx.setTransform(f.dpr, 0, 0, f.dpr, Math.floor(offset.x), Math.floor(offset.y))
      ctx.globalCompositeOperation = 'destination-over'
      ctx.fillStyle = this.pattern
      ctx.fillRect(
        0,
        0,
        (Math.ceil(offset.x + doc.width * scale) - Math.floor(offset.x)) / f.dpr,
        (Math.ceil(offset.y + doc.height * scale) - Math.floor(offset.y)) / f.dpr,
      )
    } finally {
      ctx.restore()
    }
  }
}

// Synchronous entry point for off-screen clients and repeatable renderer measurements.
export function createBenchmarkRenderer(
  canvas: HTMLCanvasElement,
  session: string,
  settings = defaults,
) {
  const engine = new RenderEngine(new Canvas2DRenderer(), canvas)
  return {
    draw(doc: RasterDocument, view: View, area: Size, dpr = 1) {
      return engine.draw({ session, doc, view, area, dpr, target: 'stage', settings })
    },
    metrics() {
      const data = diagnostics.get(session)!
      return {
        full: data.full,
        partial: data.partials,
        composites: data.composites,
        hits: data.hits,
        misses: data.misses,
        bytes: data.bytes,
      }
    },
    dispose() {
      engine.dispose()
      releaseRenderSession(session)
      return cache.stats(session).bytes
    },
  }
}
