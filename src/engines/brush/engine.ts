import type { PaintSource } from '../clone/mapping'
import { scatter, shader, type Style } from '../library/shader'
import type { RGB } from '../blend/math'
import { erase } from './erase'
import { Pipeline } from './pipeline'
import type { Options } from './dynamics'
import type { Capabilities } from './input'
import { standard } from './pressure'
import { defaults } from './profile'
import { pixel, eraseTool, type Drawing, type Tool } from './drawing'
import type { Gate } from './background'
import type { Bounds, Size } from '../../core/types/geometry'
import { at, edge, key, type Mask } from '../selection/mask'
import { bounds, inverse, mapQuad, rect, type Matrix } from '../transform/matrix'
import { intersection, nonempty, unionBounds } from '../render/regions'
import type { BufferTile } from './raster'
import { accumulate, paint } from './composite'
import { type Dab } from './path'
import type { Settings, Ink } from './settings'
import { cache } from './tip'
export type PaintTarget = Size & {
  effect?: import('../local/stroke').Effect
  minimumStrength?: number
  compose?: ReturnType<typeof paint>
  pressureAmount?: boolean
  coverageOnly?: boolean
  style?: Style
  clone?: PaintSource
  dynamics?: Options
  caps?: Capabilities
  autoErase?: boolean
  tool?: Tool
  settings?: Drawing
  gate?: Gate
  region?: Mask
  doc: Size
  matrix: Matrix
  selection?: Mask
  locked: boolean
  mask: boolean
  read: (key: number, x: number, y: number, width: number, height: number) => Uint8ClampedArray
}
type Tile = {
  pigment?: Uint8ClampedArray
  original: Uint8ClampedArray
  result: BufferTile
  coverage: Float32Array
}
const extent = (s: Size) => ({ x: 0, y: 0, width: s.width, height: s.height })
// The path is independent of frame scheduling. Yield only at tile boundaries.
export class Stroke {
  readonly path: Pipeline
  changed = false
  private cells = false
  readonly tiles = new Map<number, Tile>()
  readonly updated = new Map<number, BufferTile>()
  dirty?: Bounds
  private back: Matrix
  private compose: ReturnType<typeof paint>
  private first?: Dab
  private queue: Dab[] = []
  private index = 0
  private current?: Generator<void>
  private bytes = 0
  constructor(
    readonly target: PaintTarget,
    readonly s: Settings,
    private ink: Ink,
  ) {
    this.back = inverse(target.matrix)
    const k = target.tool ?? 'brush',
      o = target.settings
    this.cells = !!o && pixel(k, o)
    this.compose =
      target.compose ??
      (eraseTool(k) || target.autoErase
        ? erase(s.opacity, target.mask, o?.restore)
        : paint(s, ink, target.locked, target.mask, target.clone?.mode))
    const enqueue = (d: Dab) => {
      if (this.queue.length >= 500000) throw Error('brMemory')
      this.queue.push(d)
    }
    const emit = (d: Dab) => {
      if (target.style && !this.cells) {
        this.first ??= d
        scatter(d, target.style.brush.material, target.dynamics?.seed ?? 1, enqueue)
      } else enqueue(d)
    }
    this.path = new Pipeline(
      s,
      target.dynamics ?? { pressure: standard, d: defaults(), zoom: 1, seed: 1 },
      this.cells ? { ...o!, ...s } : undefined,
      this.back,
      emit,
      () => {
        this.queue = []
        this.index = 0
        this.current = undefined
        this.first = undefined
        target.effect?.reset()
        this.changed = false
        for (const [id, t] of this.tiles) {
          t.result.data.set(t.original)
          t.coverage.fill(0)
          t.pigment?.fill(0)
          this.updated.set(id, t.result)
        }
      },
      target.caps,
    )
  }
  private open(id: number, x: number, y: number) {
    const t = this.target,
      width = Math.min(edge, t.width - x),
      height = Math.min(edge, t.height - y)
    this.bytes += width * height * (t.mask ? 6 : 12)
    if (this.bytes > 512 * 1024 ** 2) throw Error('brMemory')
    const original = t.read(id, x, y, width, height)
    const tile = {
      original,
      coverage: new Float32Array(width * height),
      result: { x, y, width, height, data: original.slice() },
    }
    this.tiles.set(id, tile)
    return tile
  }
  private *stamp(dab: Dab) {
    const t = this.target,
      o = t.settings,
      magic = t.region
    const fx =
      t.style && this.first
        ? shader(t.style, dab, t.dynamics?.seed ?? 1, this.ink, this.first)
        : undefined
    const extra = fx?.custom ? dab.size * 0.708 + 1 : 0
    const pigment =
      !t.effect && !t.compose && !t.clone && fx?.color && !t.mask && !eraseTool(t.tool ?? 'brush')
    const rgb: RGB = [0, 0, 0]
    const tip =
      this.cells || magic
        ? undefined
        : cache.get(
            {
              hardness: this.s.hardness,
              angle: dab.angle ?? this.s.angle,
              roundness: dab.roundness ?? this.s.roundness,
            },
            dab.size,
          )
    const square = o?.rubber === 'drBlock' || o?.shape === 'drSquare' || o?.shape === 'drHardSquare'
    const radius = dab.size / 2
    const box = { x: dab.x - radius, y: dab.y - radius, width: dab.size, height: dab.size }
    const area = intersection(
      extent(t.doc),
      magic
        ? magic.box
        : this.cells
          ? bounds(mapQuad(t.matrix, rect(box, box)))
          : {
              x: dab.x - (extra || tip!.xRadius),
              y: dab.y - (extra || tip!.yRadius),
              width: 2 * (extra || tip!.xRadius),
              height: 2 * (extra || tip!.yRadius),
            },
    )
    if (!nonempty(area) || !this.s.flow || !this.s.opacity) return
    const quad = rect(area, area)
    const horizon = quad.map((p) => p.x * this.back[6] + p.y * this.back[7] + this.back[8])
    const local = this.cells
      ? intersection(extent(t), box)
      : Math.min(...horizon) <= 0 && Math.max(...horizon) >= 0
        ? extent(t)
        : intersection(extent(t), bounds(mapQuad(this.back, quad)))
    if (!nonempty(local) || t.effect?.start(dab) === false) return
    const gate = t.gate && tip ? yield* t.gate(dab, area, tip) : undefined
    if (t.gate && !gate) return
    const [a, b, c, d, e, f, g, h, i] = t.matrix,
      flow =
        (this.s.flow / 100) *
        (dab.flow ?? 1) *
        (o?.strength && !t.dynamics?.d.controls.opacity.enabled && eraseTool(t.tool ?? 'brush')
          ? (dab.pressure ?? 1)
          : 1)
    const minimum = (t.minimumStrength ?? 0) / 100
    const cap =
      (dab.opacity ?? 1) *
      (fx?.opacity ?? 1) *
      (t.pressureAmount ? minimum + (1 - minimum) * (dab.pressure ?? 1) : 1)
    const left = Math.floor(local.x),
      top = Math.floor(local.y),
      right = Math.ceil(local.x + local.width),
      bottom = Math.ceil(local.y + local.height)
    const stride = t.mask ? 1 : 4
    for (let y = top & ~255; y < bottom; y += edge)
      for (let x = left & ~255; x < right; x += edge) {
        const id = key(x, y),
          tile: Tile = this.tiles.get(id) ?? this.open(id, x, y)
        if (pigment && !tile.pigment) {
          this.bytes += tile.coverage.length * 3
          if (this.bytes > 512 * 1024 ** 2) throw Error('brMemory')
          tile.pigment = new Uint8ClampedArray(tile.coverage.length * 3)
        }
        const { original, result, coverage } = tile
        const endX = Math.min(right, x + result.width),
          endY = Math.min(bottom, y + result.height)
        let modified = false
        for (let v = Math.max(top, y); v < endY; v++) {
          const k = v + 0.5,
            bx = b * k + c,
            by = e * k + f,
            bw = h * k + i
          for (let u = Math.max(left, x); u < endX; u++) {
            const j = (v - y) * result.width + u - x,
              prev = coverage[j]!
            if (!cap || (!t.effect?.serial && !pigment && prev >= cap)) continue
            const r = u + 0.5,
              w = g * r + bw,
              px = (a * r + bx) / w,
              py = (d * r + by) / w
            if (!(px >= 0 && py >= 0 && px < t.doc.width && py < t.doc.height)) continue
            let sample = magic
              ? at(magic, Math.floor(px), Math.floor(py)) / 255
              : this.cells
                ? square || (u + 0.5 - dab.x) ** 2 + (v + 0.5 - dab.y) ** 2 <= radius * radius
                  ? 1
                  : 0
                : fx?.custom
                  ? 1
                  : tip!.sample(px - dab.x, py - dab.y) *
                    (gate ? gate(Math.floor(px), Math.floor(py)) : 1)
            if (fx && sample) sample = fx.sample(px, py, sample)
            if (!sample) continue
            const selection = t.selection
              ? at(t.selection, Math.floor(px), Math.floor(py)) / 255
              : 1
            if (!selection) continue
            // A clone transform is fixed for the whole stroke. Only brush coverage builds up.
            const sourceAlpha = t.clone ? t.clone.read(px, py, rgb) : 1
            if (!sourceAlpha) continue
            const value =
              cap === 1
                ? accumulate(prev, sample * flow)
                : prev + Math.max(0, cap - prev) * sample * flow
            coverage[j] = value
            if (t.effect) {
              if (
                t.effect.apply(
                  result.data,
                  original,
                  j * stride,
                  t.effect.serial ? cap * sample * flow : value,
                  selection,
                  px,
                  py,
                )
              )
                modified = true
              continue
            }
            if (t.coverageOnly) {
              modified = true
              continue
            }
            if (tile.pigment && fx?.color && value) {
              const mix = prev ? Math.min(1, (cap * sample * flow) / value) : 1
              for (let channel = 0; channel < 3; channel++) {
                const pos = j * 3 + channel
                tile.pigment[pos] = tile.pigment[pos]! * (1 - mix) + fx.color[channel]! * 255 * mix
                rgb[channel] = tile.pigment[pos]! / 255
              }
            }
            if (
              this.compose(
                result.data,
                original,
                j * stride,
                value * selection * sourceAlpha,
                tile.pigment || t.clone ? rgb : undefined,
              )
            )
              modified = true
          }
        }
        if (modified) {
          this.changed = true
          this.updated.set(id, result)
          this.dirty = this.dirty ? unionBounds([this.dirty, area]) : area
        }
        yield
      }
    t.effect?.finish()
  }
  flush(ms = Infinity) {
    const a = performance.now()
    try {
      return this.drain(ms)
    } finally {
      this.path.metrics.tiles += performance.now() - a
    }
  }
  private drain(ms: number) {
    const end = performance.now() + ms
    do {
      if (!this.current) {
        if (this.index >= this.queue.length) {
          this.index = this.queue.length = 0
          return true
        }
        this.current = this.stamp(this.queue[this.index++]!)
      }
      if (this.current.next().done) this.current = undefined
    } while (performance.now() < end)
    return false
  }
}
