import { expect, it } from 'vitest'
import { analyzer, circular } from '../core/chroma/extract/engine'
import {
  defaults,
  emptyFilters,
  methods,
  samplers,
  alphas,
  presets,
  generation,
  cacheKey,
  type Settings,
  type Source,
} from '../core/chroma/extract/settings'
import { hex } from '../core/chroma/text'
import { locate, mapping, views } from '../core/chroma/extract/map'
import { summary, csv, templates, report, reportOptions } from '../core/chroma/extract/report'
import {
  combined,
  compare,
  generate,
  harmonyFit,
  percentages,
  toPalette,
  transport,
  masses,
} from '../core/chroma/extract/interpret'
import { paletteSchema } from '../core/chroma/palette/model'
import { collections } from '../core/chroma/palette/collections'
import { harmonyOf } from '../core/chroma/palette/bridge'
import { sampler } from '../core/chroma/extract/sampling'
const red = [255, 0, 0, 255],
  blue = [0, 0, 255, 255],
  green = [0, 255, 0, 255],
  white = [255, 255, 255, 255],
  black = [0, 0, 0, 255],
  clear = [44, 55, 66, 0],
  half = [0, 0, 255, 128]
const four = [red, red, red, red, blue, blue, blue, green, green, white]
const source: Source = {
  width: 1,
  height: 1,
  type: 'External',
  name: 'private.png',
  id: 'private',
  revision: 'rev',
}
function analyze(pixels: number[][], o: Partial<Settings> = {}, coverage?: number[]) {
  const job = analyzer({ ...source, width: pixels.length }, { ...defaults, ...o })
  job.consume({
    y: 0,
    data: Uint8ClampedArray.from(pixels.flat()),
    coverage: coverage && Uint8Array.from(coverage),
  })
  return job.finish()
}
it('A 14 · uniform red', () => {
  const r = analyze([red, red])
  expect(r.full).toBe(true)
  expect(r.extractedColors.map((g) => [g.name, g.percentage])).toEqual([['#FF0000', 100]])
  expect(hex(r.frequent!)).toBe('#FF0000')
})
it('B 15 · linear mean, channel median and weighted mode', () => {
  const r = analyze([red, red, red, blue])
  expect(r.extractedColors.map((g) => g.percentage)).toEqual([75, 25])
  expect(hex(r.average!)).toBe('#E10089')
  expect(hex(r.median!)).toBe('#FF0000')
})
it.each(methods)('C 10–13 · %s percentages and requested count', (method) => {
  const r = analyze(four, { method, count: 64 })
  expect(r.extractedColors.map((g) => [g.name, g.percentage])).toEqual([
    ['#FF0000', 40],
    ['#0000FF', 30],
    ['#00FF00', 20],
    ['#FFFFFF', 10],
  ])
  expect(r.analysisMethod).toBe(method === 'Smart' ? 'Histogram' : method)
  expect(r.converged).toBe(true)
})
it('D · hidden RGB, empty and nonexistent coverage', () => {
  expect(analyze([red, clear]).extractedColors[0]!.percentage).toBe(100)
  expect(analyze([clear]).extractedColors).toEqual([])
  expect(analyze([red], {}, [0]).effectiveWeight).toBe(0)
  expect(analyze([red]).effectiveWeight).toBe(1)
})
it('E 18 · partial alpha and independent 8-bit coverage', () => {
  const r = analyze([red, half])
  expect(r.extractedColors[0]!.percentage).toBeCloseTo(25500 / 383, 9)
  expect(analyze([half], {}, [128]).effectiveWeight).toBeCloseTo((128 / 255) ** 2, 10)
})
it.each(alphas)('alpha · %s excludes hidden RGB', (alpha) => {
  const r = analyze([clear, red], { alpha })
  expect(r.extractedColors.map((g) => g.name)).not.toContain('#2C3742')
  expect(r.alpha.mean).toBe(0.5)
})
it('F 16 · gradient convergence and seeded reproducibility', () => {
  const ramp = Array.from({ length: 256 }, (_, i) => [i, 0, 255 - i, 255])
  const a = analyze(ramp, { method: 'K-Means', pixel: true }),
    b = analyze(ramp, { method: 'K-Means', pixel: true })
  expect(a.lightnessStatistics.sd).toBeGreaterThan(0.04)
  expect(a.extractedColors).toEqual(b.extractedColors)
  expect(a.extractedColors).toHaveLength(8)
  for (const g of a.extractedColors) expect(g.color.v[0]).toBe(g.representativePixel.x / 255)
})
it('G 19–23 · neutral exclusion, light, chroma, RMS and circular wrap', () => {
  const a = analyze([black, white])
  expect(a.fingerprint.neutral).toBe(1)
  expect(a.colorDistribution.dominant).toBeNull()
  expect(a.lightnessStatistics.mean).toBeCloseTo(0.5, 5)
  expect(a.saturationStatistics.mean).toBe(0)
  expect(a.contrastStatistics.rms).toBeCloseTo(0.5, 7)
  expect(a.colorDistribution.tones).toEqual([0.5, 0, 0.5])
  expect(circular(2 * Math.cos(Math.PI / 180), 0)).toBe(0)
  expect(circular(0, 0)).toBeNull()
})
it.each(samplers)(
  '07–09 · %s unique addresses, reproducible, area conserved over stripes',
  (sampling) => {
    const width = 409,
      height = 355
    function run() {
      const s = sampler({ ...source, width, height }, { ...defaults, sampling, quality: 'Quick' })
      const points = new Set<number>()
      let total = 0,
        count = 0,
        left = 0
      for (let y = 0; y < height; y += 128)
        s.feed(
          { data: new Uint8ClampedArray(width * Math.min(128, height - y) * 4), y },
          (_, x, row, w) => {
            total += w
            count++
            if (x < 204) left += w
            points.add(row * width + x)
          },
        )
      expect(points.size).toBe(count)
      expect(count).toBeLessThanOrEqual(sampling === 'Full' ? width * height : 10000)
      expect(total).toBeCloseTo(width * height, 4)
      expect(Math.abs(left / total - 204 / 409)).toBeLessThan(0.02)
      return Array.from(points).slice(0, 200)
    }
    expect(run()).toEqual(run())
  },
)
it('17 · filter preserves untouched raw shares and corrects display residual', () => {
  const r = analyze(four)
  expect(generate(r, { ...emptyFilters, white: true }).other).toBe(10)
  expect(r.extractedColors).toHaveLength(4)
  expect(percentages([1, 1, 1])).toEqual([33.33, 33.34, 33.33])
  for (const kind of generation)
    expect(generate(r, { ...emptyFilters, kind, limit: 3 }).items).toHaveLength(3)
})
it.each(views)('24 · %s coverage and output bounds', (view) => {
  const selected = [analyze([red]).dominantColor!]
  const block = {
    y: 0,
    data: Uint8ClampedArray.from([red, blue, clear].flat()),
    coverage: Uint8Array.of(128, 255, 255),
  }
  const bytes = locate(
    block,
    3,
    defaults,
    { selected, all: selected, map: { ...mapping, view } },
    true,
  )
  if (view === 'Coverage') expect([...bytes]).toEqual([128, 0, 0])
  expect(bytes[2]).toBe(0)
})
it('26–29 · fingerprint comparison, hue bins, order and unequal lengths', () => {
  const r = analyze(four),
    s = analyze([red, blue], { bins: 25, grid: 4 })
  expect(harmonyFit(r.extractedColors)).toHaveLength(9)
  expect(harmonyOf(toPalette(r)).colors).toHaveLength(4)
  expect(r.fingerprint.spatial).toHaveLength(9)
  expect(transport(r.fingerprint.palette, r.fingerprint.palette.slice().reverse())).toBeCloseTo(0)
  expect(compare(r, r).score).toBe(100)
  expect(compare(r, s).score).toBeLessThan(100)
  expect(compare(r, s).score).toBeCloseTo(compare(s, r).score)
})
it('31 · cinematic comparisons reuse builtins', () => {
  const f = analyze(four).fingerprint
  const list = collections.filter((p) => p.category === 'Cinematic')
  expect(list.length).toBeGreaterThanOrEqual(8)
  for (const p of list) expect(transport(f.palette, masses(p))).toBeLessThan(1)
})
it.each(presets)('32–34 · %s roles and palette schema', (preset) => {
  const p = paletteSchema.parse(toPalette(analyze(four, { preset })))
  expect(p.swatches[0]!.role).toBe(
    {
      General: 'Primary',
      Brand: 'Primary',
      Game: 'Main',
      Jewelry: 'Base',
      Cinematic: 'Background',
      Architecture: 'Dominant',
    }[preset],
  )
  expect(p.brand).toBe(preset === 'Brand')
})
it('35 · group weighting', () => {
  const a = analyze([red]),
    b = analyze([blue, blue, blue])
  for (const [mode, pct] of [
    ['Equal', 50],
    ['Pixels', 75],
    ['Custom', 80],
  ] as const)
    expect(combined([a, b], mode, { [a.id]: 4 }, defaults)[0]!.percentage).toBe(pct)
})
it('37 · revision and settings invalidate', () => {
  const k = cacheKey(source, defaults)
  expect(cacheKey({ ...source, revision: 'v2' }, defaults)).not.toBe(k)
  expect(cacheKey(source, { ...defaults, seed: 1 })).not.toBe(k)
})
it('41 42 · redaction, numeric fingerprint, CSV injection', () => {
  const r = analyze(four)
  expect(JSON.stringify(summary(r))).not.toContain('private')
  expect(summary(r, true).source).toMatchObject({ name: 'private.png' })
  expect(csv(r, ' =1+한글')).toContain("' =1+한글")
  expect(csv(r, 'x').charCodeAt(0)).toBe(65279)
})
it.each(templates)('44 · escaped %s report', (template) => {
  const s = report(
    { r: analyze(four) },
    { ...reportOptions, template, title: '한글 <script>&', width: 2480, height: 3508 },
  )
  expect(s).toContain('한글 &lt;script&gt;&amp;')
  expect(s).toContain('Secondary')
  expect(s).not.toMatch(/NaN|Infinity|private/)
})
it('48 · invalid sizes, settings and malformed stripes', () => {
  expect(() => analyzer({ ...source, width: 0 }, defaults)).toThrow()
  expect(() => analyzer(source, { ...defaults, count: 65 })).toThrow()
  expect(() =>
    analyzer(source, defaults).consume({ y: 0, data: new Uint8ClampedArray(3) }),
  ).toThrow()
})
