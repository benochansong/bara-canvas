import { metadata, validMeta } from '../magnetic/model'
import { z } from 'zod'
import { maxPoints, valid, type SavedPath } from './path'
const coordinate = z.number().min(-1e7).max(1e7)
const schema = z
  .strictObject({
    version: z.literal(1),
    id: z.uuid(),
    name: z.string().trim().min(1).max(120),
    revision: z.int().positive(),
    created: z.int().nonnegative(),
    original: z.strictObject({
      x: coordinate,
      y: coordinate,
      width: z.number().positive().max(2e7),
      height: z.number().positive().max(2e7),
    }),
    closed: z.literal(true),
    magnetic: metadata.optional(),
    rule: z.enum(['evenodd', 'nonzero']),
    aa: z.boolean(),
    radius: z.number().min(0).max(1000),
    points: z
      .array(
        z.strictObject({
          x: coordinate,
          y: coordinate,
          k: z.enum(['line', 'free', 'anchor', 'smooth']),
        }),
      )
      .min(3)
      .max(maxPoints),
  })
  .refine((p) => valid(p.points) && (!p.magnetic || validMeta(p.magnetic, p.points.length)))
export const pathBudget = 150000
export function sanitize(paths: unknown): SavedPath[] {
  const seen = new Set<string>(),
    result: SavedPath[] = []
  let n = 0
  if (Array.isArray(paths))
    for (const candidate of paths.slice(0, 64)) {
      if (
        !Array.isArray(candidate?.points) ||
        candidate.points.length > maxPoints ||
        n + candidate.points.length > pathBudget
      )
        continue
      const v = schema.safeParse(candidate)
      if (!v.success || seen.has(v.data.id)) continue
      result.push(v.data)
      seen.add(v.data.id)
      n += v.data.points.length
    }
  return result
}
export const storedPaths = z.custom<SavedPath[]>(
  (p) => Array.isArray(p) && p.length <= 64 && sanitize(p).length === p.length,
)
