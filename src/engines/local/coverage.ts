import type { Stroke } from '../brush/engine'
import type { Layer } from '../../core/layer/model'
import { inverse, project } from '../transform/matrix'
import { at, build } from '../selection/mask'
// One byte per touched pixel. Do not retain the stroke or its input tiles.
let history = new WeakMap<Layer, (x: number, y: number) => number>()
export const lastCoverage = (layer: Layer) => history.get(layer)
export function remember(layer: Layer, engine: Stroke) {
  const { width, height, matrix, selection } = engine.target
  const mask = build({ width, height }, 0, (id, x, y, w) => {
    const tile = engine.tiles.get(id)
    if (!tile) return
    const bytes = new Uint8Array(tile.coverage.length)
    if (!selection) {
      for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(tile.coverage[i]! * 255)
      return bytes
    }
    for (let i = 0; i < bytes.length; i++) {
      const v = tile.coverage[i]!
      if (!v) continue
      const q = project(matrix, { x: x + (i % w) + 0.5, y: y + Math.floor(i / w) + 0.5 })
      bytes[i] = Math.round(v * at(selection, Math.floor(q.x), Math.floor(q.y)))
    }
    return bytes
  })
  const back = inverse(matrix)
  history = new WeakMap()
  history.set(layer, (x, y) => {
    const q = project(back, { x, y })
    return at(mask, Math.floor(q.x), Math.floor(q.y)) / 255
  })
}
