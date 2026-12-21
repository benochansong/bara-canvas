import { z } from 'zod'
import { schema } from './settings'
export const tools = ['brush', 'pencil', 'eraser', 'backgroundEraser', 'magicEraser'] as const
export type Tool = (typeof tools)[number]
export const eraseTool = (k: Tool) => k !== 'brush' && k !== 'pencil'
export const shapes = ['drRound', 'drSquare', 'drHardRound', 'drHardSquare'] as const
export const rubbers = ['brush', 'pencil', 'drBlock'] as const
export const targets = ['drPixels', 'smMask', 'drCreate'] as const
export const matching = ['cwMax', 'cwNormalized', 'cw76', 'mgLight', 'cwAlpha'] as const
export const sampling = ['drContinuous', 'drOnce', 'drSwatch'] as const
export const limits = ['drConnected', 'drAll', 'drEdges'] as const
export const snapping = ['drFree', 'drHorizontal', 'drVertical', 'dr45', 'drAngle'] as const
const percent = z.number().min(0).max(100)
export const drawing = schema.extend({
  shape: z.enum(shapes).default('drSquare'),
  rubber: z.enum(rubbers).default('brush'),
  perfect: z.boolean().default(true),
  trim: z.boolean().default(true),
  sharp: z.boolean().default(true),
  continuous: z.boolean().default(true),
  auto: z.boolean().default(false),
  exact: z.boolean().default(true),
  useBackground: z.boolean().default(true),
  target: z.enum(targets).default('drPixels'),
  restore: z.boolean().default(false),
  strength: z.boolean().default(false),
  metric: z.enum(matching).default('cwNormalized'),
  tolerance: z.number().min(0).max(255).default(0),
  sample: z.literal([1, 3, 5, 11]).default(1),
  sampling: z.enum(sampling).default('drContinuous'),
  limit: z.enum(limits).default('drConnected'),
  protect: z.boolean().default(false),
  guard: percent.default(20),
  amount: percent.default(100),
  aa: z.boolean().default(true),
  all: z.boolean().default(false),
  connected: z.boolean().default(true),
  snap: z.enum(snapping).default('drFree'),
  angleStep: z.number().min(1).max(90).default(15),
})
export type Drawing = z.infer<typeof drawing>
export const pixel = (tool: Tool, s: Drawing) =>
  tool === 'pencil' || (tool === 'eraser' && s.rubber !== 'brush')
export function base(tool: Tool) {
  return drawing.parse(
    {
      brush: {},
      pencil: { size: 1, smoothing: 0 },
      eraser: { size: 50 },
      backgroundEraser: { size: 100, hardness: 80, tolerance: 30 },
      magicEraser: { tolerance: 32, metric: 'cwMax' },
    }[tool],
  )
}
export const library = {
  drOne: ['pencil', { size: 1 }],
  drTwo: ['pencil', { size: 2 }],
  drFour: ['pencil', { size: 4 }],
  drHardPencil: ['pencil', { size: 5, shape: 'drHardRound' }],
  drSketch: ['pencil', { size: 3, opacity: 60, shape: 'drRound', smoothing: 30, perfect: false }],
  drHard: ['eraser', {}],
  drSoft: ['eraser', { size: 150, hardness: 0, opacity: 50, flow: 20 }],
  drPixel: ['eraser', { size: 1, rubber: 'pencil', smoothing: 0 }],
  drRemove: ['backgroundEraser', {}],
  drFine: ['backgroundEraser', { size: 30, tolerance: 12, sampling: 'drOnce', limit: 'drEdges' }],
  drMask: ['eraser', { size: 150, hardness: 0, opacity: 50, flow: 20, target: 'drCreate' }],
  drRestore: ['eraser', { target: 'smMask', restore: true }],
} as const satisfies Record<string, [Tool, Partial<Drawing>]>
export type Preset = keyof typeof library
export function preset(k: Preset) {
  const [tool, patch] = library[k]
  return { tool, settings: { ...base(tool), ...patch } }
}
