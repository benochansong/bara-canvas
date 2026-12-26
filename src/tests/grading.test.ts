import { describe, it, expect } from 'vitest'
import {
  grade,
  gradeSchema,
  local,
  windowAt,
  shapes,
  basic,
  channels,
  matching,
  effects,
  qualify,
} from '../core/chroma/grade/model'
import { render, colorTransform, spatialOnly } from '../core/chroma/grade/pipeline'
import { frame } from '../core/chroma/grade/spatial'
import { balance, expose, pow, contrast } from '../core/chroma/grade/primary'
import { analyze, settings, transfer } from '../core/chroma/grade/matching'
import { coverage, hueBand, windows, refine } from '../core/chroma/grade/matte'
import { putPoint, equation } from '../core/chroma/grade/curves'
import { categories, looks, split } from '../core/chroma/grade/looks'
import { serialize, deserialize, formats } from '../core/chroma/grade/files'
import { type V, encode, decode } from '../core/chroma/math'
const size = frame(32, 18)
const data = Uint8ClampedArray.from({ length: 32 * 18 * 4 }, (_, i) =>
  i % 4 === 3 ? (i % 44 === 3 ? 0 : i % 8 === 3 ? 100 : 255) : (i * 31 + (i % 3) * 43) % 256,
)
describe('Color Studio · precision and layer transform', () => {
  it('A C D F · neutral, linear ramp, hidden RGB and alpha', () => {
    const g = grade()
    expect(render(data, g, size)).toEqual(data)
    g.stack[0]!.curves[0]!.points.splice(1, 0, { x: 0.42, y: 0.42, locked: false })
    expect(render(data, g, size)).toEqual(data)
    for (const v of [
      [0, 0, 0],
      [1, 1, 1],
      [-0.1, 0.5, 2],
      [0.1, 0.1001, 0.1],
    ] as V[]) {
      const result = colorTransform(g)(v)
      v.forEach((n, i) => expect(result[i]).toBeCloseTo(n, 10))
    }
    g.stack[0]!.primary[0] = 1
    const out = render(data, g, size)
    expect(out).not.toEqual(data)
    for (let i = 0; i < data.length; i++)
      if (i % 4 === 3 || !data[i - (i % 4) + 3]) expect(out[i]).toBe(data[i])
  })
  it('B · unclipped exposure, WB, signed gamma, contrast pivot', () => {
    const g = grade(),
      s = g.stack[0]!
    for (const ev of [-1, 0, 1, 2, 5]) {
      s.primary[0] = ev
      expect(expose(0.25, ev)).toBe(0.25 * 2 ** ev)
      expect(decode(colorTransform(g)([encode(0.25), 0, 0])[0])).toBeCloseTo(0.25 * 2 ** ev, 10)
    }
    expect(pow(-0.25, 2)).toBe(-0.5)
    expect(pow(-1, 0)).toBe(-1)
    const v: V = [0.28, 0.31, 0.34],
      wb = balance(v),
      gray = v.map((n, i) => decode(n) * wb[i]!)
    expect(gray[0]).toBeCloseTo(gray[2]!, 10)
    expect(contrast(0.18, 0.18, 0.8, s)).toBe(0.18)
  })
  it.each(basic.filter((k) => k !== 'Pivot'))(
    '%s modifies real pixels and supports bypass',
    (name) => {
      const g = grade(),
        s = g.stack[0]!,
        i = basic.indexOf(name)
      s.primary[i] = i === 12 ? 44 : 0.55
      expect(render(data, g, size)).not.toEqual(data)
      s.off = [name]
      expect(render(data, g, size)).toEqual(data)
    },
  )
  it('wheels, split toning, gain black and lift white', () => {
    for (let i = 0; i < 8; i++) {
      const g = grade(),
        w = g.stack[0]!.wheels[i]!
      w.strength = 0.6
      expect(render(data, g, size)).not.toEqual(data)
      w.enabled = false
      expect(render(data, g, size)).toEqual(data)
    }
    const g = grade(),
      s = g.stack[0]!
    s.wheels[2]!.master = 2
    expect(colorTransform(g)([0, 0, 0])).toEqual([0, 0, 0])
    s.wheels[2]!.master = 1
    s.wheels[0]!.master = 0.3
    expect(colorTransform(g)([1, 1, 1])[0]).toBeCloseTo(1)
    split(s, 0)
    expect(render(data, g, size)).not.toEqual(data)
  })
  it.each(channels)('%s curve samples, duplicate positions, RGB and polar paths', (k) => {
    const g = grade(),
      i = channels.indexOf(k),
      c = g.stack[0]!.curves[i]!
    putPoint(c, 0.4, 0.7)
    putPoint(c, 0.4, 0.8)
    expect(c.points.length).toBe(3)
    expect(equation(c)(0.4)).toBeCloseTo(0.8)
    expect(render(data, g, size)).not.toEqual(data)
  })
  it('E · hue across zero, additive and subtractive samples, matte and window paths', () => {
    const q = qualify()
    q.hue = [350, 10, 0]
    expect(hueBand(359, ...q.hue)).toBe(1)
    expect(coverage([1, 0, 0], q)).toBe(1)
    expect(coverage([0, 1, 0], q)).toBe(0)
    q.add = [[0, 1, 0]]
    q.subtract = [[1, 0, 0]]
    expect(coverage([0, 1, 0], q)).toBe(1)
    expect(coverage([1, 0, 0], q)).toBe(0)
    q.blur = 3
    const mask = refine(new Float32Array([0, 0, 1, 1, 1]), 5, q, 1)
    expect(mask[1]).toBeGreaterThan(0)
    expect(mask[1]).toBeLessThan(1)
    for (const shape of shapes) {
      const w = windowAt(shape),
        fn = windows([w], 1)
      expect(fn(0.5, 0.5)).toBeGreaterThan(fn(0, 0))
    }
    const g = grade(),
      s = g.stack[0]!,
      o = local()
    o.exposure = 1
    o.windows = [windowAt()]
    s.secondary.push(o)
    expect(spatialOnly(s)).toBe(true)
    expect(render(data, g, size)).not.toEqual(data)
    s.skin.q = qualify()
    s.skin.amount = 1
    expect(render(data, g, size)).toEqual(data)
  })
  it('G · fixed seed is independent of crop and order', () => {
    const g = grade(),
      s = g.stack[0]!
    s.film.amount[7] = 0.8
    s.film.amount[10] = 0.34
    s.film.color = 0.75
    const all = render(data, g, size)
    expect(all).toEqual(render(data, g, size))
    const area = { ...size, height: 9, f: 9 }
    expect(render(data.slice(32 * 9 * 4), g, area)).toEqual(all.slice(32 * 9 * 4))
    s.film.seed++
    expect(all).not.toEqual(render(data, g, size))
  })
  it('H · identity matching, zero variance, single pixels and color transfer', () => {
    const a = analyze(data),
      b = analyze(new Uint8ClampedArray([125, 90, 60, 255])),
      v: V = [0.4, 0.7, 0.8]
    for (const method of matching) {
      expect(transfer({ ...settings(a, a), method })(v)).toEqual(v)
      expect(transfer({ ...settings(b, a), method })(v).every(Number.isFinite)).toBe(true)
    }
    expect(analyze(new Uint8ClampedArray(4)).luma).toBe(0)
  })
  it.each(effects)('%s is calculated and reversible', (name) => {
    const g = grade(),
      f = g.stack[0]!.film
    f.amount[effects.indexOf(name)] = 0.5
    expect(render(data, g, size)).not.toEqual(data)
    g.intensity = 0
    expect(render(data, g, size)).toEqual(data)
  })
  it('83 real, distinct color transforms, including eight Silent Blade grades', () => {
    expect(looks.length).toBe(83)
    expect(looks.filter((g) => g.category === 'Silent Blade')).toHaveLength(8)
    for (const k of categories)
      expect(looks.filter((g) => g.category === k).length).toBeGreaterThanOrEqual(5)
    const seen = new Set<string>()
    for (const g of looks) {
      expect(gradeSchema.safeParse(g).success).toBe(true)
      const pixels = render(data, g, size)
      expect(pixels).not.toEqual(data)
      seen.add(pixels.join(','))
      expect(render(data, { ...g, intensity: 0 }, size)).toEqual(data)
    }
    expect(seen.size).toBe(83)
  })
  it.each(formats)('%s serialization and forward version rejection', (f) => {
    const items = f === 'blookpack' ? looks : [looks[0]!],
      data = serialize(f, items)
    expect(deserialize(data)).toEqual(items)
    expect(() => deserialize(data.replace('"pipelineVersion":1', '"pipelineVersion":2'))).toThrow()
  })
})
