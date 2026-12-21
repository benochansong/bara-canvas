import type { Matrix } from '../transform/matrix'
import type { Settings } from './settings'
import type { Drawing } from './drawing'
import { PixelPath } from './pencil'
import { StrokePath } from './path'
import { Tracker, type Sample, type Capabilities } from './input'
import { Stabilizer, sampler, taper, type Options, type Dab } from './dynamics'

export class Pipeline {
  readonly tracker: Tracker
  readonly stabilizer: Stabilizer
  private path: StrokePath | PixelPath
  private replay?: Dab[]
  private finished = false
  last?: Dab
  current?: Sample
  metrics = {
    received: 0,
    samples: 0,
    processing: 0,
    dynamics: 0,
    dabs: 0,
    generated: 0,
    evaluated: 0,
    tiles: 0,
    request: 0,
    commit: 0,
    lag: 0,
  }
  constructor(
    private s: Settings,
    private opts: Options,
    private cells: Drawing | undefined,
    back: Matrix,
    private emit: (d: Dab) => void,
    private reset: () => void,
    caps?: Capabilities,
  ) {
    this.tracker = new Tracker(opts.pressure, opts.d, caps)
    this.stabilizer = new Stabilizer(s, opts)
    if (opts.d.end && opts.d.unit !== 'pressure') this.replay = []
    const stamp = (dab: Dab) => {
      this.last = dab
      if (this.replay) {
        if (this.replay.length >= 500000) throw Error('brMemory')
        this.replay.push(dab)
      }
      this.metrics.dabs++
      this.emit(dab)
    }
    const measured = { ...opts, timing: this.metrics }
    this.path = cells
      ? new PixelPath(cells, back, stamp, measured)
      : new StrokePath(s, stamp, measured)
  }
  add(src: Sample) {
    if (
      this.finished ||
      !Number.isFinite(src.x + src.y) ||
      Math.max(Math.abs(src.x), Math.abs(src.y)) > 1e6
    )
      return
    const a = performance.now(),
      m = this.metrics
    if (!m.samples) m.received = a
    const p = (this.current = this.tracker.next(src))
    const b = performance.now()
    const v = this.stabilizer.add(p)
    m.lag = Math.max(m.lag, Math.hypot(p.x - v.x, p.y - v.y) * this.opts.zoom)
    const start = performance.now()
    this.path.add(v)
    const end = performance.now()
    m.samples++
    m.processing += b - a
    m.dynamics += start - b
    m.generated += end - start
  }
  chase(force = false) {
    if (this.finished || (!force && !this.opts.d.catchUp)) return false
    const v = this.stabilizer.chase()
    if (!v) return false
    this.path.add(v)
    return true
  }
  finish() {
    if (this.finished) return
    const d = this.opts.d
    if (d.release === 'catch')
      for (let i = 0; i < 64 && this.chase(true); i++) {
        /* converge at release */
      }
    if (d.release !== 'preserve' && this.stabilizer.raw) {
      this.stabilizer.center = this.stabilizer.raw
      this.path.add(this.stabilizer.raw)
    }
    this.finished = true
    this.path.finish()
    // A tap has no path to taper. Preserve pressure, jitter and the original seed,
    // and replace any live preview instead of compositing over it.
    if (
      !this.cells &&
      this.metrics.dabs === 1 &&
      d.start &&
      d.unit !== 'pressure' &&
      this.current
    ) {
      this.reset()
      this.replay = undefined
      this.last = sampler(this.s, { ...this.opts, d: { ...d, start: 0 } })(this.current)
      this.emit(this.last)
      return
    }
    // A live tail is provisional. Replay against original tiles only, never over its preview.
    const list = this.replay
    if (!list || list.length < 2) return
    this.reset()
    const last = list.at(-1)!
    for (const dab of list) {
      const remaining =
        d.unit === 'dabs' ? last.index! - dab.index! : last.distance! - dab.distance!
      if (remaining < d.end) {
        const old = dab.size
        taper(d, dab, remaining / d.end, !!this.cells)
        if (this.cells) {
          const delta = ((dab.size % 2) - (old % 2)) / 2
          dab.x += delta
          dab.y += delta
        }
      }
      this.emit(dab)
    }
    this.replay = undefined
  }
}
