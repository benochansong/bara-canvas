import { z } from 'zod'
export const sources = [
  'rendered',
  'visible',
  'current',
  'below',
  'group',
  'smart',
  'channel',
] as const
export const modes = ['weighted', 'mean', 'median', 'linear'] as const
export const sizes = [1, 3, 5, 11, 31, 51, 101] as const
export const config = z.object({
  source: z.enum(sources),
  mode: z.enum(modes),
  size: z.literal(sizes),
  alpha: z.boolean(),
  ignore: z.boolean(),
  before: z.boolean(),
  channel: z.string().max(100),
})
export type Config = z.infer<typeof config>
export const defaults: Config = {
  source: 'rendered',
  mode: 'weighted',
  size: 1,
  alpha: false,
  ignore: true,
  before: false,
  channel: 'R',
}
