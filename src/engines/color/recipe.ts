import { z } from 'zod'
import { schema } from '../wand/settings'
import { saved } from '../quick/settings'
import { saved as range } from '../range/settings'
const byte = z.int().min(0).max(255)
const wandRecipe = z.strictObject({
  version: z.literal(1),
  kind: z.literal('wand'),
  samples: z
    .array(z.tuple([byte, byte, byte, byte]))
    .min(1)
    .max(8),
  settings: schema,
})
export const recipe = z.union([wandRecipe, saved, range])
export type Recipe = z.infer<typeof recipe>
