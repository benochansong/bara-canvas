import { trace, merge, type Trace } from './contours'
import { type Path, type Vector } from './model'
import { type Matrix } from '../transform/matrix'
import { selection } from './raster'
import type { Size } from '../../core/types/geometry'
import type { Mask } from '../selection/mask'
import { projectedMask } from '../masks/raster'
import type { Layer } from '../../core/layer/model'
import { build, tile, at } from '../selection/mask'
export type Job =
  | { kind: 'trace'; mask: Mask; options: Trace; name: string }
  | { kind: 'merge'; path: Path }
  | {
      kind: 'coverage'
      size: Size
      v: Vector
      m: Matrix
      effective: boolean
      aa: boolean
      extra: number
      multiply?: Layer
    }
export function compute(j: Job): { path?: Path; error?: number; pixels?: Mask } {
  if (j.kind === 'trace') return trace(j.mask, j.options, j.name)
  if (j.kind === 'merge') return { path: merge(j.path) }
  const pixels = selection(j.v, j.m, j.size, j.effective, j.aa, j.extra)
  if (!j.multiply?.pasteMask) return { pixels }
  const r = projectedMask(j.size, j.multiply, j.multiply.pasteMask, true)
  return {
    pixels: build(j.size, 0, (_, x, y, w, h) =>
      tile(x, y, w, h, (u, v) => Math.round((at(r, u, v) * at(pixels, u, v)) / 255)),
    ),
  }
}
