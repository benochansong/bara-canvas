import { it, expect } from 'vitest'
import { blendRegistry, modes, type BlendMode } from '../core/layer/blend'
import { blend, lum, compositePixels, noise, type RGB } from '../engines/blend/math'
import {
  defaults,
  gray,
  full,
  ramp,
  moveStop,
  split,
  blendingSchema,
  type Blending,
} from '../engines/blend/settings'
import { initialPresets } from '../engines/blend/presets'
import { createDocument } from '../core/document/model'
import { captureComp, materialize } from '../core/layer/comps'
import { resources } from '../services/resources'
import { current, useWorkspace } from '../stores/workspace'
import { setBlending } from '../services/advanced'
import { capture, restore } from '../services/history'
import { requiredFeatures } from '../engines/file/project/migration'
import { documentDamage } from '../engines/render/regions'
const b: RGB = [0.25, 0.5, 0.75],
  s: RGB = [0.75, 0.25, 0.5]
// Hand-calculated straight sRGB swatch. Equal RGB sums intentionally exercise ties.
const swatch: Record<BlendMode, RGB> = {
  normal: s,
  dissolve: s,
  darken: [0.25, 0.25, 0.5],
  multiply: [0.1875, 0.125, 0.375],
  colorBurn: [0, 0, 0.5],
  linearBurn: [0, 0, 0.25],
  darkerColor: b,
  lighten: [0.75, 0.5, 0.75],
  screen: [0.8125, 0.625, 0.875],
  colorDodge: [1, 2 / 3, 1],
  linearDodge: [1, 0.75, 1],
  lighterColor: b,
  overlay: [0.375, 0.25, 0.75],
  softLight: [0.375, 0.375, 0.75],
  hardLight: [0.625, 0.25, 0.75],
  vividLight: [0.5, 0, 0.75],
  linearLight: [0.75, 0, 0.75],
  pinLight: [0.5, 0.5, 0.75],
  hardMix: [1, 0, 1],
  difference: [0.5, 0.25, 0.25],
  exclusion: [0.625, 0.5, 0.5],
  subtract: [0, 0.25, 0.25],
  divide: [1 / 3, 1, 1],
  hue: [0.775, 0.275, 0.525],
  saturation: b,
  color: [0.775, 0.275, 0.525],
  luminosity: [0.225, 0.475, 0.725],
}
const palette: RGB[] = [
  [0, 0, 0],
  [1, 1, 1],
  [0.5, 0.5, 0.5],
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
  [0, 1, 1],
  [1, 0, 1],
  [1, 1, 0],
  [0.01, 0.012, 0.011],
]
let seed = 193
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
for (let k = 0; k < 28; k++) palette.push([random(), random(), random()])
function pixel(mode: BlendMode, d: number[], s: number[], settings?: Blending, opacity = 1) {
  const out = new Uint8ClampedArray(d)
  compositePixels(out, new Uint8ClampedArray(s), 1, { mode, settings, seed: 21, opacity })
  return [...out]
}
it.each(modes)('%s · swatch, endpoints, deterministic colors, zero and partial alpha', (mode) => {
  blend(mode, b, s).forEach((x, k) => expect(x).toBeCloseTo(swatch[mode][k]!, 10))
  for (const x of palette)
    for (const y of palette) {
      const rgb = blend(mode, x, y)
      if (rgb.some((n) => !Number.isFinite(n) || n < 0 || n > 1)) throw Error(mode)
    }
  expect(pixel(mode, [48, 234, 112, 117], [255, 0, 0, 0])).toEqual([48, 234, 112, 117])
  expect(pixel(mode, [0, 0, 0, 0], [255, 42, 53, 255])).toEqual([255, 42, 53, 255])
  const result = pixel(mode, [49, 171, 202, 100], [72, 41, 34, 128])
  if (mode === 'dissolve') expect([100, 255]).toContain(result[3])
  else {
    expect(result[3]).toBe(178)
    expect(pixel(mode, [0, 0, 0, 0], [200, 100, 50, 128])).toEqual([200, 100, 50, 128])
  }
})
it('A–I · fixed byte and normalized examples', () => {
  const pairs: [BlendMode, number[], number[], number[]][] = [
    ['multiply', [128, 128, 128], [128, 128, 128], [64, 64, 64]],
    ['screen', [128, 128, 128], [128, 128, 128], [192, 192, 192]],
    ['difference', [200, 100, 50], [80, 50, 25], [120, 50, 25]],
    ['linearDodge', [100, 120, 180], [100, 160, 100], [200, 255, 255]],
    ['linearBurn', [200, 180, 100], [100, 100, 100], [45, 25, 0]],
    ['subtract', [200, 120, 30], [80, 150, 20], [120, 0, 10]],
  ]
  for (const [m, x, y, z] of pairs) expect(pixel(m, [...x, 255], [...y, 255])).toEqual([...z, 255])
  expect(blend('overlay', b, s)[0]).toBe(0.375)
  expect(blend('hardLight', b, s)[0]).toBe(0.625)
  expect(pixel('multiply', [0, 0, 0, 0], [200, 100, 50, 128])).toEqual([200, 100, 50, 128])
  expect(blend('divide', [0, 0.3, 1], [0, 1e-14, 0])).toEqual([1, 1, 1])
  expect(blend('colorDodge', [0, 1, 0.5], [1, 1, 1])).toEqual([0, 1, 1])
  expect(blend('colorBurn', [1, 0.4, 0], [0, 0, 0])).toEqual([1, 0, 0])
  expect(blend('lighterColor', [1, 0, 0], [0, 0.8, 0.8])).toEqual([0, 0.8, 0.8])
})
it('J–M · endpoints, splits, combined neutral and partial backdrops', () => {
  for (let v = 0; v < 256; v++) {
    expect(gray(v, v, v)).toBe(v)
    expect(ramp(v, full())).toBe(1)
  }
  const low = { ...full(), blackOuter: 50, blackInner: 100 },
    high = { ...full(), whiteInner: 150, whiteOuter: 250 }
  expect([25, 50, 75, 100, 150].map((v) => ramp(v, low))).toEqual([0, 0, 0.5, 1, 1])
  expect([100, 150, 200, 250, 255].map((v) => ramp(v, high))).toEqual([1, 1, 0.5, 0, 0])
  expect(ramp(62.5, low, true)).toBe(0.15625)
  const a = defaults('a')
  a.enabled = true
  a.thisLayer.gray = low
  a.underlying.gray = high
  expect(pixel('normal', [200, 200, 200, 255], [75, 75, 75, 255], a)).toEqual([169, 169, 169, 255])
  expect(pixel('normal', [0, 0, 0, 0], [75, 75, 75, 255], a)).toEqual([75, 75, 75, 128])
  expect(pixel('normal', [255, 255, 255, 128], [75, 75, 75, 255], a)[3]).toBe(160)
  a.thisLayer.gray = { ...low, enabled: false }
  expect(pixel('normal', [0, 0, 0, 0], [30, 30, 30, 255], a)[3]).toBe(255)
  for (const ch of ['red', 'green', 'blue'] as const) a.thisLayer[ch] = low
  expect(pixel('normal', [0, 0, 0, 0], [75, 75, 75, 255], a)[3]).toBe(32)
  a.enabled = false
  a.rgb = [true, false, false]
  expect(pixel('normal', [0, 110, 225, 255], [120, 40, 72, 255], a)).toEqual([120, 110, 225, 255])
  expect(pixel('normal', [199, 110, 225, 0], [120, 40, 72, 255], a)).toEqual([120, 0, 0, 255])
  a.rgb[0] = false
  expect(pixel('normal', [0, 110, 225, 210], [120, 40, 72, 255], a)).toEqual([0, 110, 225, 210])
  expect(moveStop(low, 0, 200).blackOuter).toBe(100)
  expect(split(split(low, true), true).whiteOuter).toBe(split(split(low, true), true).whiteInner)
  expect(blendingSchema.safeParse({ ...a, version: 2 }).success).toBe(false)
  for (const n of [NaN, Infinity, -1, 100.2, 256, 101])
    expect(
      blendingSchema.safeParse({
        ...a,
        thisLayer: { ...a.thisLayer, red: { ...low, blackOuter: n } },
      }).success,
    ).toBe(false)
})
it('N–O · deterministic coverage density, primary colors and independent luminosity constraint', () => {
  for (const density of [0, 0.25, 0.5, 0.75, 1]) {
    let n = 0
    for (let i = 0; i < 65536; i++) n += Number(noise(i % 256, i >>> 8, 193) < density)
    expect(Math.abs(n / 65536 - density)).toBeLessThan(0.008)
  }
  for (const x of palette)
    for (const y of palette.slice(0, 10)) {
      for (const m of ['hue', 'color', 'saturation', 'luminosity'] as const) {
        const out = blend(m, x, y)
        const [r, g, b] = m === 'luminosity' ? y : x
        expect(lum(out)).toBeCloseTo((30 * r + 59 * g + 11 * b) / 100, 8)
      }
    }
  expect(new Set(blendRegistry.map((r) => r.id)).size).toBe(27)
  for (const p of initialPresets((k) => k))
    expect(blendingSchema.safeParse(p.value.blending).success).toBe(true)
})
it('blend drafts, locked edits, versions, history, copies, snapshot and legacy defaults', () => {
  const id = resources.add({ width: 4, height: 4, close() {} } as ImageBitmap)
  const d = createDocument(
    { name: 'Art', width: 4, height: 4, background: 'transparent', color: '' },
    id,
  )
  const state = useWorkspace.getState(),
    tab = () => current(useWorkspace.getState())!
  state.add(d)
  try {
    const snap = capture(tab(), 'before')
    setBlending(tab(), 'advancedBlend', (a) => ({
      ...a,
      blendMode: 'vividLight',
      blending: { ...a.blending, enabled: true, seed: 8 },
    }))
    const changed = tab().doc,
      version = captureComp(changed, 'test')
    expect(requiredFeatures(d.layers, true, true, false, [version])).toContain('advancedBlendV1')
    expect(requiredFeatures(d.layers)).not.toContain('advancedBlendV1')
    expect(version.states[d.activeLayerId]?.appearance?.blending).not.toBe(
      changed.layers[1]!.blending,
    )
    expect(documentDamage(d, changed)).not.toBeNull()
    state.history('undo')
    expect(tab().doc.layers).toBe(d.layers)
    state.history('redo')
    expect(tab().doc.layers).toBe(changed.layers)
    state.duplicate('copy')
    expect(tab().doc.layers[1]!.blending?.seed).toBe(8)
    state.close(tab().doc.id)
    restore(tab(), snap)
    expect(tab().doc.layers[1]!.blending).toBeUndefined()
    expect(materialize(tab().doc, version).layers[1]!.blending?.seed).toBe(8)
    state.perform({ kind: 'lock', key: 'locked', value: true })
    expect(() => setBlending(tab(), 'blendMode', (a) => ({ ...a, blendMode: 'divide' }))).toThrow()
  } finally {
    for (const t of useWorkspace.getState().tabs) state.close(t.doc.id)
  }
})
