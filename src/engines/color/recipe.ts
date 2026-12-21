import { z } from 'zod'
import { schema } from '../wand/settings'
const byte = z.int().min(0).max(255)
export const recipe = z.strictObject({
  version: z.literal(1),
  kind: z.literal('wand'),
  samples: z
    .array(z.tuple([byte, byte, byte, byte]))
    .min(1)
    .max(8),
  settings: schema,
})
export type Recipe = z.infer<typeof recipe>
