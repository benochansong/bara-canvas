import { it, expect } from 'vitest'
import {
  makeFx,
  makeStyle,
  copyStyle,
  scaled,
  styleSchema,
  patternNames,
  stops,
  sunlight,
  vector,
  margin,
  known,
} from '../engines/styles/model'
import { styleRegistry, processStyle } from '../engines/styles/renderer'
import { paint, gradientAt, pixels, wrap } from '../engines/styles/fills'
import { defaultStyles, gradients, packStyle, readStyle } from '../engines/styles/library'
import { origin } from '../engines/blend/math'
const box = { x: 0, y: 0, width: 100, height: 100 },
  space = { box, page: box, scale: 1 }
function render(style = makeStyle(makeFx('colorOverlay')), fill = 1) {
  const data = new Uint8ClampedArray([0, 0, 0, 128, 0, 0, 0, 0])
  processStyle(
    { data, width: 2, height: 1, inverse: origin, space, light: sunlight, zoom: 1 },
    style,
    fill,
  )
  return [...data]
}
it('retains shape once even at zero Fill', () => {
  expect(render()).toEqual([255, 255, 255, 128, 0, 0, 0, 0])
  expect(render(undefined, 0)).toEqual(render())
  expect(render(makeStyle(makeFx('colorOverlay', { blendMode: 'multiply' })))).toEqual([
    0, 0, 0, 128, 0, 0, 0, 0,
  ])
  expect(render(makeStyle(makeFx('colorOverlay', { enabled: false })), 0.5)[3]).toBe(64)
})
it.each(styleRegistry)('registers and validates $type', (r) => {
  const a = r.defaults()
  expect(r.validate(a)).toBe(true)
  expect(r.validate({ ...a, opacity: NaN })).toBe(false)
  expect(r.validate({ ...a, opacity: Infinity })).toBe(false)
  const first = makeStyle(a),
    b = copyStyle(first)
  expect(b.effects[0]?.id).not.toBe(a.id)
  expect(scaled(first, 1.5)?.scale).toBe(150)
  expect(first.scale).toBe(100)
  expect(r.bounds(a)).toBeGreaterThanOrEqual(0)
})
it('independent angles and shadow margins', () => {
  expect(vector(90, 10).y).toBeCloseTo(10)
  expect(margin(makeFx('dropShadow'))).toBeGreaterThanOrEqual(20)
  expect(sunlight).toEqual({ angle: 120, altitude: 30 })
})
it('packs and validates styles and retains unknown extensions', async () => {
  expect(defaultStyles()).toHaveLength(20)
  for (const { name, value } of defaultStyles()) {
    const copy = await readStyle(new File([packStyle(name, value)], 'example.bstyle'))
    expect(copy.value).toEqual(value)
  }
  const future = { type: 'future', id: crypto.randomUUID(), version: 4, detail: [1, 2, 3] }
  const value = styleSchema.parse({ ...makeStyle(), effects: [future] })
  expect(known(value.effects[0]!)).toBe(false)
  expect(value.effects[0]).toEqual(future)
  const e = makeFx('patternOverlay')
  expect(
    styleSchema.safeParse({ ...value, effects: [{ ...e, pattern: { name: 'missing' } }] }).success,
  ).toBe(false)
  expect(styleSchema.safeParse({ ...value, effects: [e, e] }).success).toBe(false)
})
it('orders equal stops, reverses and keeps both endpoints', () => {
  const c: [number, number, number] = [0, 0, 0]
  const g = stops(['#000000', '#ffffff'])
  gradientAt(g)(0.5, c)
  expect(c[0]).toBe(0.5)
  g.colors.splice(
    1,
    0,
    { at: 50, color: '#ff0000', mid: 50 },
    { at: 50, color: '#00ff00', mid: 50 },
  )
  gradientAt(g)(0.5, c)
  expect(c).toEqual([0, 1, 0])
  g.colors.splice(1, 2)
  paint(makeFx('gradientOverlay', { gradient: g, reverse: true }), space)(0, 0, c)
  expect(c).toEqual([1, 1, 1])
  expect(gradients).toHaveLength(16)
  for (const { value } of gradients)
    for (const t of [0, 0.5, 1]) expect(gradientAt(value)(t, c)).toBeGreaterThanOrEqual(0)
})
it('wraps negative pattern offsets without gaps', () => {
  expect(wrap(-1, 16)).toBe(15)
  for (const pattern of patternNames) {
    expect(new Set(pixels(pattern).data).size).toBeGreaterThan(1)
    const p = paint(makeFx('patternOverlay', { pattern, x: -15 }), space)
    const a: [number, number, number] = [0, 0, 0],
      b: [number, number, number] = [0, 0, 0]
    p(-7, 2, a)
    p(57, 2, b)
    expect(a).toEqual(b)
  }
})
