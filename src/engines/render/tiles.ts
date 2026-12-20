import type { Bounds, Size } from '../../core/types/geometry'
import type { TileSize } from './types'
import { bounds, intersection, expand, nonempty } from './regions'

export interface Tile {
  id: string
  col: number
  row: number
  rect: Bounds
  sample: Bounds
  priority: number
}
export function visibleTiles(doc: Size, visible: Bounds, size: TileSize = 512, gutter = 4): Tile[] {
  const area = intersection(visible, bounds(doc))
  if (!nonempty(area)) return []
  const list: Tile[] = []
  const cx = area.x + area.width / 2,
    cy = area.y + area.height / 2
  for (let row = Math.floor(area.y / size); row * size < area.y + area.height; row++) {
    for (let col = Math.floor(area.x / size); col * size < area.x + area.width; col++) {
      const rect = intersection(bounds(doc), {
        x: col * size,
        y: row * size,
        width: size,
        height: size,
      })
      const sample = intersection(expand(rect, gutter), bounds(doc))
      const priority = (rect.x + rect.width / 2 - cx) ** 2 + (rect.y + rect.height / 2 - cy) ** 2
      list.push({ id: [size, col, row].join('/'), col, row, rect, sample, priority })
    }
  }
  return list.sort((a, b) => a.priority - b.priority)
}
