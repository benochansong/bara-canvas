import { z } from 'zod'
export const tools = ['lasso', 'lpPolygon', 'lpHybrid', 'lpMagnetic'] as const
const flag = z.boolean(),
  num = (a: number, b: number) => z.number().min(a).max(b)
export const schema = z.object({
  type: z.enum(tools),
  mode: z.enum(['replace', 'add', 'subtract', 'intersect']),
  rule: z.enum(['evenodd', 'nonzero']),
  amount: num(0, 100),
  smooth: num(0, 100),
  sample: num(0, 20),
  delay: num(0, 200),
  corner: num(0, 180),
  deviation: num(0, 100),
  simplify: num(0, 20),
  aa: flag,
  radius: num(0, 1000),
  angle: num(0.1, 180),
  close: num(3, 30),
  auto: flag,
  margin: num(8, 100),
  speed: num(10, 3000),
  edit: flag,
  snap: flag,
  snapPixel: flag,
  snapGrid: flag,
  snapGuide: flag,
  objects: flag,
  points: flag,
  tolerance: num(1, 40),
  path: flag,
  showPoints: flag,
  closing: flag,
  fill: flag,
  opacity: num(0, 100),
  length: flag,
  degrees: flag,
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
})
export type Options = z.infer<typeof schema>
export const defaults: Options = {
  type: 'lasso',
  mode: 'replace',
  rule: 'evenodd',
  amount: 20,
  smooth: 0,
  sample: 0.6,
  delay: 24,
  corner: 55,
  deviation: 1,
  simplify: 0,
  aa: true,
  radius: 0,
  angle: 15,
  close: 8,
  auto: true,
  margin: 32,
  speed: 600,
  edit: false,
  snap: false,
  snapPixel: false,
  snapGrid: true,
  snapGuide: true,
  objects: true,
  points: true,
  tolerance: 6,
  path: true,
  showPoints: true,
  closing: true,
  fill: true,
  opacity: 16,
  length: true,
  degrees: true,
  color: '#54c8ff',
}
export const builtins: Partial<Options>[] = [
  {},
  { sample: 0.15, amount: 8, edit: true },
  { amount: 70, smooth: 60, corner: 65 },
  { sample: 3, amount: 5, simplify: 1 },
  { type: 'lpPolygon', aa: false },
  { type: 'lpPolygon', snap: true, angle: 45, edit: true },
  { type: 'lpHybrid', angle: 30, edit: true, smooth: 20 },
  { type: 'lpHybrid', sample: 0.1, close: 4, amount: 12, edit: true },
  { sample: 0.35, smooth: 45, amount: 38 },
  { radius: 4, smooth: 30 },
  { aa: false, amount: 0 },
  {
    type: 'lpPolygon',
    aa: false,
    snap: true,
    snapPixel: true,
    objects: false,
    snapGrid: false,
    snapGuide: false,
    points: false,
  },
  { sample: 0.3, simplify: 0.25, amount: 30 },
  { type: 'lpHybrid', sample: 0.2, edit: true, amount: 12, close: 5 },
  { delay: 0, amount: 0, sample: 1.2 },
]
export const preset = z.object({ name: z.string().trim().min(1).max(80), value: schema })
export type Preset = z.infer<typeof preset>
const storage = z.object({ options: schema, custom: z.array(preset).max(64) })
export const storageKey = 'bara.lasso.1'
export function restore(): z.infer<typeof storage> {
  try {
    return storage.parse(JSON.parse(localStorage.getItem(storageKey) ?? ''))
  } catch {
    return { options: defaults, custom: [] }
  }
}
