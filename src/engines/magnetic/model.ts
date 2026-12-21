import { z } from 'zod'
import type { Node, Outline } from '../lasso/path'
import { tracking, type Tracking, types } from './settings'
export const anchor = z.strictObject({
  index: z.int().nonnegative(),
  kind: z.enum(['start', 'manual', 'auto', 'corrected']),
  confidence: z.number().min(0).max(1),
  locked: z.boolean(),
  fixed: z.boolean(),
  mode: z.enum(types),
})
export const metadata = z.strictObject({
  version: z.literal(1),
  anchors: z.array(anchor).min(2).max(10000),
  settings: tracking,
  smooth: z.number().min(0).max(100),
})
export type Anchor = z.infer<typeof anchor>
export type Meta = z.infer<typeof metadata>
export type Wire = Outline & { magnetic: Meta }
export const wire = (p: Outline): p is Wire => !!p.magnetic
export function validMeta(m: Meta, n: number) {
  return m.anchors.every(
    (a, i) =>
      a.index < n &&
      (i === 0
        ? a.index === 0 && a.kind === 'start'
        : a.index > m.anchors[i - 1]!.index && a.kind !== 'start'),
  )
}
export function empty(settings: Tracking): Wire {
  return { points: [], closed: false, magnetic: { version: 1, anchors: [], settings, smooth: 0 } }
}
export function pin(
  index: number,
  kind: Anchor['kind'],
  mode: Tracking['mode'],
  confidence = 1,
): Anchor {
  return { index, kind, confidence, mode, locked: false, fixed: false }
}
export type Span = {
  points: Node[]
  confidence: number
  gap: number
  cost: number
  visited: number
  limited: boolean
}
