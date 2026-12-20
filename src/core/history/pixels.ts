import type { Reversible } from '../commands/layers'
import type { Bounds, Size } from '../types/geometry'
import { requireLayer } from '../layer/tree'
import { visibleTiles } from '../../engines/render/tiles'
import { intersection } from '../../engines/render/regions'
import type { TileSize } from '../../engines/render/types'

export interface PixelTarget extends Size {
  documentId: string
  layerId: string
  revision: number
  data: Uint8ClampedArray
  invalidate: (rects: Bounds[]) => void
}
export interface PixelPatch {
  layerId: string
  revision: number
  tile: string
  rect: Bounds
  format: 'rgba8'
  before: Uint8ClampedArray
  after: Uint8ClampedArray
}
function transfer(
  src: Uint8ClampedArray,
  stride: number,
  rect: Bounds,
  bytes: Uint8ClampedArray,
  write: boolean,
) {
  const row = rect.width * 4
  for (let i = 0; i < rect.height; i++) {
    const offset = ((rect.y + i) * stride + rect.x) * 4
    if (write) src.set(bytes.subarray(i * row, (i + 1) * row), offset)
    else bytes.set(src.subarray(offset, offset + row), i * row)
  }
}
// Engine-only command. The caller supplies a private writable RGBA surface.
export class PixelCommand implements Reversible<PixelTarget> {
  readonly id = crypto.randomUUID()
  readonly patches: PixelPatch[] = []
  readonly documentId: string
  private width: number
  private height: number
  constructor(
    target: PixelTarget,
    rect: Bounds,
    after: Uint8ClampedArray,
    size: TileSize | false = 512,
  ) {
    this.width = target.width
    this.height = target.height
    this.documentId = target.documentId
    const { x, y, width, height } = rect
    requireLayer(
      [x, y, width, height].every(Number.isInteger) &&
        x >= 0 &&
        y >= 0 &&
        width > 0 &&
        height > 0 &&
        x + width <= target.width &&
        y + height <= target.height &&
        after.length === width * height * 4,
      'historyError',
    )
    const tiles = size ? visibleTiles(target, rect, size, 0) : [{ rect, id: 'region' }]
    for (const tile of tiles) {
      const area = intersection(tile.rect, rect)
      const a = new Uint8ClampedArray(area.width * area.height * 4),
        b = new Uint8ClampedArray(a.length)
      transfer(target.data, target.width, area, a, false)
      transfer(after, width, { ...area, x: area.x - x, y: area.y - y }, b, false)
      if (a.some((byte, i) => byte !== b[i]))
        this.patches.push({
          tile: tile.id,
          layerId: target.layerId,
          revision: target.revision,
          rect: area,
          format: 'rgba8',
          before: a,
          after: b,
        })
    }
  }
  validate(t: PixelTarget, undo = false) {
    requireLayer(
      this.patches.length &&
        t.documentId === this.documentId &&
        t.width === this.width &&
        t.height === this.height &&
        t.data.length === t.width * t.height * 4 &&
        this.patches.every(
          (p) => p.layerId === t.layerId && p.revision + Number(undo) === t.revision,
        ),
      'historyError',
    )
  }
  private apply(t: PixelTarget, undo: boolean) {
    this.validate(t, undo)
    const paint = (reverse: boolean) => {
      for (const p of this.patches)
        transfer(t.data, t.width, p.rect, reverse ? p.before : p.after, true)
    }
    paint(undo)
    t.revision += undo ? -1 : 1
    try {
      t.invalidate(this.patches.map((p) => p.rect))
    } catch (e) {
      paint(!undo)
      t.revision += undo ? 1 : -1
      throw e
    }
    return t
  }
  execute(t: PixelTarget) {
    return this.apply(t, false)
  }
  undo(t: PixelTarget) {
    return this.apply(t, true)
  }
  redo(t: PixelTarget) {
    return this.apply(t, false)
  }
  estimateMemoryUsage() {
    return this.patches.reduce((n, p) => n + p.before.byteLength + p.after.byteLength + 128, 128)
  }
  dispose() {
    this.patches.length = 0
  }
}

// A writable draft is private to this test/brush session. It never mutates a
// bitmap shared by project layers or snapshots.
export class PixelHistory {
  readonly past: PixelCommand[] = []
  readonly future: PixelCommand[] = []
  bytes = 0
  constructor(
    readonly target: PixelTarget,
    readonly budget: number,
    readonly tileSize: TileSize | false = 512,
  ) {}
  edit(rect: Bounds, bytes: Uint8ClampedArray) {
    const command = new PixelCommand(this.target, rect, bytes, this.tileSize)
    if (!command.patches.length) return
    command.execute(this.target)
    for (const old of this.future.splice(0)) this.release(old)
    const cost = command.estimateMemoryUsage()
    this.past.push(command)
    this.bytes += cost
    while (cost <= this.budget && this.bytes > this.budget && this.past.length > 1)
      this.release(this.past.shift()!)
  }
  private release(command: PixelCommand) {
    this.bytes -= command.estimateMemoryUsage()
    command.dispose()
  }
  travel(undo: boolean) {
    const [from, to] = undo ? [this.past, this.future] : [this.future, this.past]
    const command = from!.at(-1)
    if (!command) return
    if (undo) command.undo(this.target)
    else command.redo(this.target)
    from!.pop()
    to!.push(command)
  }
  clear() {
    for (const c of [...this.past.splice(0), ...this.future.splice(0)]) this.release(c)
  }
}
