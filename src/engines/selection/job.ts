import type { Mask } from './mask'
import type { Method } from './filters'
import { feather, resample } from './filters'
import type { Matrix } from '../transform/matrix'
export type Job = { mask: Mask; radius: number } | { mask: Mask; matrix: Matrix; method: Method }
export const processSelection = (j: Job) =>
  'matrix' in j ? resample(j.mask, j.mask, j.matrix, j.method) : feather(j.mask, j.radius)
