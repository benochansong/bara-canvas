import { it, expect } from 'vitest'
import { blend, compositePixels, type RGB } from '../engines/blend/math'
import { modes } from '../core/layer/blend'
import { defaults } from '../engines/precision/model'
import {
  physicalToDocument,
  documentToPhysical,
  documentToScaledDrawing,
} from '../engines/precision/math'
import { inverse, rotate, scale, translate, pt, project, mul } from '../engines/transform/matrix'
const bytes = [0, 1, 64, 128, 192, 254, 255]
it.each(bytes)('straight source alpha %i and premultiplied output reference', (a) => {
  for (const b of bytes) {
    const src = new Uint8ClampedArray([255, 20, 65, a]),
      dst = new Uint8ClampedArray([4, 250, 10, b])
    const base = dst.slice()
    compositePixels(dst, src, 1, { mode: 'normal', opacity: 1, seed: 1 })
    const alpha = a + b * (1 - a / 255)
    expect(dst[3]).toBe(Math.round(alpha))
    for (let i = 0; i < 3; i++) {
      const premult = src[i]! * a + base[i]! * b * (1 - a / 255)
      if (alpha) expect(Math.abs(dst[i]! - premult / alpha)).toBeLessThanOrEqual(0.50000001)
      else expect(dst[i]! * dst[3]!).toBe(0)
    }
  }
})
it.each(modes)('finite blend boundaries and deterministic alpha · %s', (mode) => {
  const colors: RGB[] = [
    [0, 0, 0],
    [1, 1, 1],
    [0.5, 0.5, 0.5],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  for (const a of colors)
    for (const b of colors) {
      const mix = blend(mode, a, b)
      expect(mix.every((v) => Number.isFinite(v) && v >= 0 && v <= 1)).toBeTruthy()
      const run = () => {
        const v = new Uint8ClampedArray([...a.map((x) => 255 * x), 128])
        compositePixels(v, new Uint8ClampedArray([...b.map((x) => 255 * x), 192]), 1, {
          mode,
          opacity: 0.5,
          seed: 382,
        })
        return v
      }
      const out = run()
      expect(out).toEqual(run())
      if (mode !== 'dissolve') expect(out[3]).toBe(176)
    }
})
it.each([45, 90, 180, 360])('inverse and scale factors at %i°', (degrees) => {
  for (const k of [0.1, 10]) {
    const m = mul(translate(-512.25, 100.375), mul(rotate(degrees), scale(k, -k))),
      p = pt(100.3, 60.45)
    const q = project(inverse(m), project(m, p))
    expect(q.x).toBeCloseTo(p.x, 9)
    expect(q.y).toBeCloseTo(p.y, 9)
  }
  expect(() => inverse(scale(0))).toThrow()
})
it('printing and drawing conversions are independent of display scale', () => {
  const p = defaults({ width: 3000, height: 3000 })
  for (const n of [300, 600, 3000])
    expect(documentToPhysical(n, 'mm', 300)).toBeCloseTo((25.4 * n) / 300, 10)
  for (const [ratio, mm, metres] of [
    [100, 50, 5],
    [50, 20, 1],
  ] as const)
    expect(
      documentToScaledDrawing(
        physicalToDocument(mm, 'mm', 300),
        { ...p, mode: 'drawing', denominator: ratio },
        300,
        'm',
      ),
    ).toBeCloseTo(metres, 10)
  expect(physicalToDocument(72, 'pt', 300)).toBe(physicalToDocument(1, 'in', 300))
  expect(physicalToDocument(12, 'pt', 300)).toBe(physicalToDocument(1, 'pc', 300))
})
