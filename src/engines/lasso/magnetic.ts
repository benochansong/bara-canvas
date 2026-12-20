import type { Point, Bounds } from '../../core/types/geometry'
import type { Node } from './path'
export type EdgeMap = {
  box: Bounds
  magnitude: Float32Array
  direction: Float32Array
  contrast: Float32Array
}
export interface EdgeMapProvider {
  read(box: Bounds, revision: number, signal: AbortSignal): Promise<EdgeMap>
}
export type EdgeCostFunction = (map: EdgeMap, from: Point, to: Point) => number
export interface MagneticPathSolver {
  solve(
    map: EdgeMap,
    start: Node,
    end: Point,
    radius: number,
    cost: EdgeCostFunction,
    signal: AbortSignal,
  ): Promise<{ points: Node[]; cost: number }>
}
export interface MagneticAnchorManager {
  anchors: Node[]
  pin(p: Point, manual: boolean): void
  correct(index: number, p: Point): void
}
export interface MagneticPreviewRenderer {
  preview(run: Node[], revision: number): void
  clear(): void
}
