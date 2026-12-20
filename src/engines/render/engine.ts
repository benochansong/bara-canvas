import { cache } from './cache'
import { diagnostics } from './diagnostics'
import { scheduler } from './scheduler'
import { documentDamage, sameThumbnail } from './regions'
import type { Renderer, Frame, Damage } from './types'

export function releaseRenderSession(session: string) {
  cache.clear(session)
  diagnostics.remove(session)
}

export function compareFrames(old: Frame | undefined, next: Frame): Damage | null {
  if (!old || old.session !== next.session || old.target !== next.target)
    return { kind: 'document' }
  const a = old.settings,
    b = next.settings
  if (
    old.area.width !== next.area.width ||
    old.area.height !== next.area.height ||
    old.dpr !== next.dpr ||
    a.tileSize !== b.tileSize ||
    a.tiles !== b.tiles ||
    a.quality !== b.quality ||
    a.smoothing !== b.smoothing ||
    a.grid !== b.grid ||
    a.checker !== b.checker ||
    a.solid !== b.solid ||
    old.view.zoom !== next.view.zoom ||
    old.view.pan.x !== next.view.pan.x ||
    old.view.pan.y !== next.view.pan.y
  )
    return { kind: 'viewport' }
  if (
    old.layer &&
    next.layer &&
    old.doc.width === next.doc.width &&
    old.doc.height === next.doc.height
  ) {
    if (next.layer.type === 'group' && documentDamage(old.doc, next.doc))
      return { kind: 'viewport' }
    return sameThumbnail(old.layer, next.layer) ? null : { kind: 'viewport' }
  }
  return documentDamage(old.doc, next.doc)
}

export class RenderEngine {
  private previous?: Frame
  private generation = 0
  private disposed = false
  constructor(
    private renderer: Renderer,
    canvas: HTMLCanvasElement,
  ) {
    renderer.initialize(canvas)
  }
  request(next: Frame, complete: (error?: unknown) => void) {
    const generation = ++this.generation
    scheduler.schedule(
      this,
      next.target === 'stage' ? 3 : next.target === 'navigator' ? 2 : 1,
      () => {
        if (this.disposed || generation !== this.generation) return
        try {
          this.draw(next)
          complete()
        } catch (e) {
          this.previous = undefined
          complete(e)
        }
      },
    )
  }
  draw(next: Frame, damage?: Damage) {
    if (this.disposed) return
    const change = damage ?? compareFrames(this.previous, next)
    if (!change) return
    const start = performance.now()
    const { renderer } = this
    const { session, doc, area, dpr, settings } = next
    cache.configure(settings.limit * 1024 ** 2)
    cache.sync(session, doc)
    if (damage) cache.invalidate(session, damage)
    const { hits, misses } = cache
    renderer.resize(area, dpr)
    renderer.setViewport(next.view)
    renderer.invalidate(change)
    const result = renderer.render(next)
    this.previous = next
    if (next.target === 'stage')
      diagnostics.record(
        session,
        renderer.getCapabilities().backend,
        result,
        start,
        cache.hits - hits,
        cache.misses - misses,
      )
    return result
  }
  reset() {
    this.previous = undefined
    this.generation++
    scheduler.cancel(this)
    this.renderer.clear()
  }
  dispose() {
    this.disposed = true
    this.generation++
    scheduler.cancel(this)
    this.previous = undefined
    this.renderer.dispose()
  }
}
