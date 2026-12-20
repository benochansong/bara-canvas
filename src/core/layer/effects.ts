import { z } from 'zod'
export const effectTypes = ['brightness', 'contrast', 'grayscale', 'invert'] as const
export type EffectType = (typeof effectTypes)[number]
export const minimum = (type: EffectType) =>
  type === 'brightness' || type === 'contrast' ? -100 : 0
export const defaultAmount = (type: EffectType) => (minimum(type) ? 0 : 100)
export const effectSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.enum(effectTypes),
    enabled: z.boolean(),
    amount: z.int().min(-100).max(100),
    revision: z.int().nonnegative(),
    version: z.literal(1),
  })
  .refine((e) => e.amount >= minimum(e.type))
export const stackSchema = z
  .array(effectSchema)
  .max(32)
  .refine((s) => new Set(s.map((e) => e.id)).size === s.length)
export type Effect = z.infer<typeof effectSchema>
export function makeEffect(type: EffectType, amount = defaultAmount(type)): Effect {
  return effectSchema.parse({
    id: crypto.randomUUID(),
    type,
    enabled: true,
    amount,
    revision: 0,
    version: 1,
  })
}
export const cloneEffects = (stack: Effect[] | undefined) =>
  stack?.map((e) => ({ ...e, id: crypto.randomUUID() }))
export type EffectEdit =
  | { op: 'addEffect'; type: EffectType }
  | { op: 'clearEffects' | 'disableEffects' }
  | { op: 'changeEffect'; id: string; amount: number }
  | { op: 'reorderEffect'; id: string; index: number }
  | {
      op: 'removeEffect' | 'enableEffect' | 'disableEffect' | 'duplicateEffect' | 'resetEffect'
      id: string
    }
export function editEffects(stack: Effect[], edit: EffectEdit) {
  const result = stack.slice()
  if (edit.op === 'addEffect') result.push(makeEffect(edit.type))
  else if (edit.op === 'clearEffects') return []
  else if (edit.op === 'disableEffects')
    return result.map((e) => (e.enabled ? { ...e, enabled: false, revision: e.revision + 1 } : e))
  else if ('id' in edit) {
    const i = result.findIndex((e) => e.id === edit.id),
      e = result[i]
    if (!e) throw Error('layerError')
    switch (edit.op) {
      case 'removeEffect':
        result.splice(i, 1)
        break
      case 'duplicateEffect':
        result.splice(i + 1, 0, { ...e, id: crypto.randomUUID() })
        break
      case 'reorderEffect':
        if (!Number.isInteger(edit.index) || edit.index < 0 || edit.index >= stack.length)
          throw Error('layerError')
        result.splice(i, 1)
        result.splice(edit.index, 0, e)
        break
      default: {
        const amount =
          edit.op === 'changeEffect'
            ? edit.amount
            : edit.op === 'resetEffect'
              ? defaultAmount(e.type)
              : e.amount
        const enabled =
          edit.op === 'enableEffect' ? true : edit.op === 'disableEffect' ? false : e.enabled
        if (enabled === e.enabled && amount === e.amount) return stack
        result[i] = { ...e, amount, enabled, revision: e.revision + 1 }
      }
    }
  }
  if (!stackSchema.safeParse(result).success) throw Error('layerError')
  return result
}
export const activeEffects = (stack?: Effect[]) =>
  stack?.filter((e) => e.enabled && e.amount !== 0) ?? []
const byte = (x: number) => Math.max(0, Math.min(255, Math.round(x)))
// Fuse consecutive channel curves into one lookup. Grayscale couples RGB, so it is a separate stage.
export function compileEffects(stack: Effect[]) {
  const passes: ((data: Uint8ClampedArray) => void)[] = []
  let table: Uint8Array | undefined
  for (const { type, amount } of activeEffects(stack)) {
    const k = amount / 100
    if (type === 'grayscale') {
      table = undefined
      passes.push((data) => {
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]!,
            g = data[i + 1]!,
            b = data[i + 2]!
          const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
          data[i] = byte(r + (gray - r) * k)
          data[i + 1] = byte(g + (gray - g) * k)
          data[i + 2] = byte(b + (gray - b) * k)
        }
      })
    } else {
      if (!table) {
        const lut = (table = Uint8Array.from({ length: 256 }, (_, i) => i))
        passes.push((data) => {
          for (let i = 0; i < data.length; i += 4) {
            data[i] = lut[data[i]!]!
            data[i + 1] = lut[data[i + 1]!]!
            data[i + 2] = lut[data[i + 2]!]!
          }
        })
      }
      for (let i = 0; i < 256; i++) {
        const x = table[i]!
        table[i] = byte(
          type === 'brightness'
            ? x + 255 * k
            : type === 'contrast'
              ? (x - 127.5) * (1 + k) + 127.5
              : x + (255 - 2 * x) * k,
        )
      }
    }
  }
  return (data: Uint8ClampedArray) => {
    for (const pass of passes) pass(data)
  }
}

export function effectTraits(type: EffectType) {
  return {
    type,
    color: true,
    alpha: false,
    bounds: false,
    coverage: false,
    space: 'source',
    padding: 0,
  } as const
}
