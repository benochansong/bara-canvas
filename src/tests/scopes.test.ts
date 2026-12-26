import { it, expect, describe } from 'vitest'
import { defaults as o, look, entire, settings, visuals } from '../core/chroma/scopes/model'
import {
  signal,
  ycc,
  display,
  ire,
  limits,
  zone,
  zebra,
  match,
  chromaticity,
  gamutMatrix,
  targetPoint,
  point,
} from '../core/chroma/scopes/signal'
import { colors, pattern, patterns } from '../core/chroma/scopes/patterns'
import { frameInput, identify, sizes, sampleRows } from '../core/chroma/scopes/sampling'
import { accumulator, bin, roi, weight } from '../core/chroma/scopes/engine'
import { encode, type V } from '../core/chroma/math'
it.each(['601', '709', '2020'] as const)(
  'six centered vectorscope targets coincide with bars · %s',
  (matrix) => {
    for (const bar of [0.75, 1]) {
      const opts = { ...o, matrix, bar }
      for (const c of colors) {
        const target = targetPoint(c, opts)
        const s = signal(c.map((x) => x * bar) as V, 1, opts)
        expect(target).toEqual(point(s, 0, { plot: 'Vectorscope', channel: 'Signal' }))
        expect(target.every((x) => x > 0 && x < 1)).toBe(true)
      }
    }
  },
)
function measure(data: number[], coverage?: number[]) {
  const f = { width: data.length / 4, height: 1, data: Uint8ClampedArray.from(data) }
  const a = accumulator(identify(frameInput(f, 't'), 'Final'), o, f.width, 1)
  a.push({ ...f, y: 0, coverage: coverage && Uint8Array.from(coverage) })
  return a.finish()
}
describe('scope references A–L', () => {
  it.each([0, 1])('A B neutral endpoint %s', (x) => {
    const v = 255 * x,
      r = measure([v, v, v, 255]),
      n = o.resolution
    expect(r.statistics.Signal.mean).toBe(x)
    expect(r.data.Signal[x * (n - 1) * n]).toBe(1)
    expect(r.data.vector[bin(0.5, n) * (n + 1)]).toBe(1)
    expect(r.hist.Signal.counts[x * (o.bins - 1)]).toBe(1)
    expect(r.undefinedXY).toBe(1 - x)
  })
  it('C encoded gray and linear 18%', () => {
    expect(ycc([0.5, 0.5, 0.5], '709')).toEqual([0.5, 0, 0])
    expect(display(0.5, o)).toBe(50)
    expect(signal([0.5, 0.5, 0.5], 1, o).channels.Y).toBeCloseTo(0.214041, 5)
    expect(encode(0.18)).toBeCloseTo(0.461356, 5)
    const r = measure([128, 128, 128, 255])
    expect(r.data.R.every((v, i) => v === r.data.G[i] && v === r.data.B[i])).toBe(true)
  })
  it.each([
    [1, 0, 0, 0.2126, 0.299, 0.2627],
    [0, 1, 0, 0.7152, 0.587, 0.678],
    [0, 0, 1, 0.0722, 0.114, 0.0593],
  ])('D E F %s %s %s', (r, g, b, l, s, t) => {
    const v: V = [r, g, b]
    expect(ycc(v, '709')[0]).toBe(l)
    expect(display(l, o)).toBeCloseTo(l * 100)
    expect(ycc(v, '601')[0]).toBe(s)
    expect(ycc(v, '2020')[0]).toBe(t)
  })
  it('G ramp and separated stripes', () => {
    const r = measure([...pattern('Ramp', 256, 1).data])
    for (let i = 0; i < 256; i++) expect(r.data.Signal[i * 257]).toBe(1)
    const bars = measure([...pattern('RGB', 3, 1).data])
    expect(bars.data.G[255 * 256 + 128]).toBe(1)
    expect(bars.data.B[65535]).toBe(1)
  })
  it.each([8, 10, 12, 16])('H %s bit', (bits) => {
    const k = 2 ** (bits - 8),
      p = { ...o, limited: true, unit: String(bits) as typeof o.unit }
    expect(limits(bits, true)).toEqual([16 * k, 235 * k])
    expect(limits(bits, true, true)).toEqual([16 * k, 240 * k])
    expect(display(0.5, p, true)).toBe(128 * k)
    for (const x of [-1, 0, 1, 2]) expect(ire(display(x, p), bits, true)).toBeCloseTo(x * 100)
    expect(display(1, { ...p, limited: false })).toBe(2 ** bits - 1)
  })
  it('I soft coverage preserves integer counts', () => {
    const r = measure([10, 10, 10, 128, 20, 20, 20, 255, 0, 0, 0, 0], [128, 255, 128])
    expect(r.validSampleCount).toBe(2)
    expect(r.effectiveWeight).toBeCloseTo(1 + (128 / 255) ** 2)
    for (const d of Object.values(r.hist)) {
      expect(d.counts.reduce((a, b) => a + b)).toBe(2)
      expect(d.weights.reduce((a, b) => a + b)).toBeCloseTo(r.effectiveWeight)
    }
    expect(weight(0, 1, { ...o, alpha: 'All' })).toBe(1)
  })
  it.each([
    [1, 0, 0, 0.64, 0.33],
    [0, 1, 0, 0.3, 0.6],
    [0, 0, 1, 0.15, 0.06],
    [1, 1, 1, 0.3127, 0.329],
  ])('J primaries %s %s %s', (r, g, b, x, y) => {
    const s = signal([r, g, b], 1, o)
    expect(s.xy![0]).toBeCloseTo(x, 6)
    expect(s.xy![1]).toBeCloseTo(y, 6)
    expect(chromaticity(s.X, true)![0]).toBeCloseTo((4 * x) / (-2 * x + 12 * y + 3), 6)
    expect(s.flags.Gamut).toBe(false)
  })
  it('K clipping, undefined chroma, empty', () => {
    const r = measure([...pattern('Clip', 8, 1).data])
    expect(r.flags.Black).toBe(2)
    expect(r.flags.White).toBe(2)
    expect(r.flags.Clipping).toBe(4)
    expect(chromaticity([0, 0, 0])).toBeUndefined()
    const t = measure([0, 0, 0, 0])
    expect(t.warnings).toContain('Empty')
    expect(t.stops).toBeNull()
    expect(t.statistics.Y.mean).toBe(0)
  })
  it('L exact thresholds', () => {
    look.bands.forEach(({ end }, i) => {
      expect(zone(end - 1e-6, look.bands)).toBe(i)
      expect(zone(end, look.bands)).toBe(Math.min(i + 1, 7))
      expect(zone(end + 1e-6, look.bands)).toBe(i === 7 ? -1 : i + 1)
    })
    expect([0.94999, 0.95, 0.95001].map((n) => zebra(n, look.z1))).toEqual([false, true, true])
    expect([0.04999, 0.05, 0.05001].map((n) => zebra(n, look.z2))).toEqual([true, true, false])
  })
})
it('extended RGB, unbounded gamut, xy and invalid primaries', () => {
  const s = signal([1.2, -0.5, 0], 1, o)
  expect(s.flags.Above && s.flags.Negative && s.flags.Chromaticity).toBe(true)
  expect(() => gamutMatrix({ ...o, target: 'Custom', custom: [0, 0, 0, 0, 0, 0] })).toThrow()
  expect(visuals.parse(look)).toEqual(look)
  expect(settings.parse(o)).toEqual(o)
  expect(
    signal([1, 0, 0], 1, { ...o, target: 'Custom', custom: [0.55, 0.35, 0.31, 0.53, 0.2, 0.12] })
      .flags.Gamut,
  ).toBe(true)
})
it('spatial and vector ranges', () => {
  const s = signal([0.4, 0.4, 0.4], 1, o),
    r = { plot: 'Waveform', channel: 'Signal', x: 0.1, x2: 0.5, y: 0.3, y2: 0.6 } as const
  expect(match(s, 0.3, r)).toBe(true)
  expect(match(s, 0.8, r)).toBe(false)
  expect(match(s, 0.8, { ...r, plot: 'Vectorscope' })).toBe(true)
  expect(roi({ ...entire, shape: 'Ellipse' }, 0.15, 0.15, 1)).toBe(false)
  expect(
    roi(
      {
        ...entire,
        shape: 'Polygon',
        points: [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
      },
      0.2,
      0.2,
      2,
    ),
  ).toBe(true)
})
it.each(patterns)('reference %s', (p) => {
  const f = frameInput(pattern(p, 16, 8), p)
  const s = identify(f, 'Pattern')
  expect(sizes(s, 'Full')).toEqual({ width: 16, height: 8 })
  expect(sampleRows(f, 0, 4, 2).data.length).toBe(32)
  expect(measure([...f.read(0, 1).data]).validSampleCount).toBeGreaterThan(0)
})
