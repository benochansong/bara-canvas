import { blur } from '../styles/masks'
import { compileEffects } from '../../core/layer/effects'
import { compositePixels } from '../blend/math'
import { seedFor } from '../blend/settings'
import type { Filter } from './model'
export function gaussian(data: Uint8ClampedArray, w: number, r: number) {
  if (!r) return
  const n = data.length / 4
  const mask = new Float32Array(n)
  for (let i = 0; i < n; i++) mask[i] = data[i * 4 + 3]! / 255
  const alpha = blur(mask, w, r),
    channel = new Float32Array(n)
  for (let c = 0; c < 3; c++) {
    for (let j = 0; j < n; j++) channel[j] = data[j * 4 + c]! * mask[j]!
    const result = blur(channel, w, r)
    for (let j = 0; j < n; j++) data[j * 4 + c] = alpha[j]! > 1e-6 ? result[j]! / alpha[j]! : 0
  }
  for (let j = 0; j < n; j++) data[j * 4 + 3] = alpha[j]! * 255
}
export function applyFilters(data: Uint8ClampedArray, w: number, stack: Filter[]) {
  for (const f of stack) {
    if (!f.enabled || !f.opacity) continue
    const next = data.slice()
    if (f.type === 'gaussianBlur') gaussian(next, w, f.amount)
    else
      compileEffects([
        {
          id: f.id,
          enabled: true,
          amount: f.amount,
          type: f.type,
          version: 1,
          revision: f.revision,
        },
      ])(next)
    if (f.blendMode !== 'normal') {
      const back = data.slice(),
        top = next.slice()
      for (let i = 3; i < data.length; i += 4) top[i] = 255
      compositePixels(back, top, w, { mode: f.blendMode, seed: seedFor(f.id), opacity: 1 })
      for (let i = 0; i < data.length; i++) if (i % 4 !== 3) next[i] = back[i]!
    }
    const t = f.opacity / 100
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3]! * (1 - t),
        b = next[i + 3]! * t
      for (let c = 0; c < 3; c++)
        data[i + c] = a + b ? (data[i + c]! * a + next[i + c]! * b) / (a + b) : 0
      data[i + 3] = a + b
    }
  }
}
export function filterSurface(g: CanvasRenderingContext2D, stack: Filter[]) {
  const { width, height } = g.canvas
  const pad = stack.reduce((r, f) => r + (f.enabled && f.type === 'gaussianBlur' ? f.amount : 0), 0)
  const row = Math.max(pad, 1, Math.floor(1048576 / width))
  // Delay writes until no later strip needs the original top halo.
  let pending: undefined | (() => void)
  for (let y = 0; y < height; y += row) {
    const start = Math.max(0, y - pad),
      end = Math.min(height, y + row + pad)
    const strip = g.getImageData(0, start, width, end - start)
    pending?.()
    applyFilters(strip.data, width, stack)
    pending = () => g.putImageData(strip, 0, start, 0, y - start, width, Math.min(row, height - y))
  }
  pending?.()
}
