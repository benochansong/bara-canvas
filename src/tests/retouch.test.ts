import { expect, test } from 'vitest'
import {
  defaults,
  direction,
  adjustment,
  retouchLayer,
  type Adjustment,
} from '../engines/retouch/model'
import { clipping, warning, statistics } from '../engines/retouch/analysis'
import { tone, operator, gain, protection, transfer } from '../engines/retouch/color'
import { encode, luminance, linear } from '../engines/healing/model'
import { identity } from '../engines/transform/matrix'
import { linear as decode, lab, de76 } from '../engines/color/space'
import { arc, polar, relative } from '../engines/color/polar'
import { build } from '../engines/selection/mask'
import { Stroke } from '../engines/brush/engine'
import { point } from '../engines/brush/input'
import { defaults as tip } from '../engines/brush/settings'
import { separate } from '../engines/blend/math'

type RGB = [number, number, number]
const dodge = defaults('rtDodge').settings,
  burn = defaults('rtBurn').settings,
  sponge = defaults('rtSponge').settings
const ev: Adjustment = { ...dodge, protect: false, range: 'rtAll', exposure: 50 }
function apply(s: Adjustment, rgb: RGB, weight = 1, alpha = 128, gray = false) {
  const a = new Uint8ClampedArray([...rgb, alpha])
  operator(s, 1, gray)(a, a, 0, weight)
  if (a[3] !== alpha) throw Error('alpha')
  return Array.from(a.slice(0, 3)) as RGB
}
const spread = (rgb: RGB) => Math.max(...rgb) - Math.min(...rgb)
test('IEC sRGB LUT and inverse including the knee', () => {
  for (let i = 0; i < 256; i++) {
    expect(linear[i]).toBeCloseTo(decode(i), 7)
    expect(Math.round(encode(linear[i]!))).toBe(i)
  }
})
test('interpolated transfer stays within 0.001 encoded steps', () => {
  let worst = 0
  for (let i = 0; i <= 100000; i++)
    worst = Math.max(worst, Math.abs(transfer(i / 1e5) - encode(i / 1e5)))
  expect(worst).toBeLessThan(0.001)
})
test('Y of primaries and perceived middle gray', () => {
  expect(luminance(1, 0, 0)).toBe(0.2126)
  expect(luminance(0, 1, 0)).toBe(0.7152)
  expect(luminance(0, 0, 1)).toBe(0.0722)
  expect(relative(128, 128, 128)).toBeCloseTo(0.21586, 5)
})
test('A · +1 stop exactly doubles linear 0.25', () =>
  expect(0.25 * gain(ev, 0.25, 0.25, 1)).toBe(0.5))
test('B · −1 stop halves linear 0.5', () =>
  expect(0.5 * gain({ ...ev, tool: 'rtBurn' }, 0.5, 0.5, -1)).toBe(0.25))
test('C · zero adjustment leaves every byte intact', () => {
  for (const s of [dodge, burn, sponge])
    expect(apply({ ...s, exposure: 0, strength: 0 }, [230, 10, 1])).toEqual([230, 10, 1])
})
test('D · no coverage', () => expect(apply(ev, [64, 20, 10], 0)).toEqual([64, 20, 10]))
test('E · transparent skips and 128 remains 128', () => {
  for (const s of [dodge, burn, sponge]) {
    expect(apply(s, [120, 130, 155], 1, 0)).toEqual([120, 130, 155])
    expect(apply(s, [120, 130, 155])).not.toEqual([120, 130, 155])
  }
})
test('F · achromatic input has no hue', () => {
  for (let i = 0; i < 256; i++) expect(apply(sponge, [i, i, i])).toEqual([i, i, i])
})
test('G · full desaturation neutralizes at same Y', () => {
  const rgb: RGB = [88, 141, 180],
    v = Math.round(encode(relative(...rgb)))
  expect(apply({ ...sponge, mode: 'rtDesaturate', strength: 100 }, rgb)).toEqual([v, v, v])
})
test('H · neutral Soft Light evaluates exactly at 0.5', () => {
  for (let i = 0; i < 256; i++) expect(separate.softLight!(i / 255, 0.5)).toBeCloseTo(i / 255, 10)
  expect(apply(dodge, [81, 122, 193], 0, 128, true)).toEqual([81, 122, 193])
  expect(apply(dodge, [81, 122, 193], 1, 128, true)[0]).toBeGreaterThan(81)
  expect(apply(burn, [81, 122, 193], 1, 128, true)[0]).toBeLessThan(81)
})
function draw(step: boolean, selection?: number, pressure?: number) {
  const size = { width: 340, height: 32 }
  const a = new Stroke(
    {
      ...size,
      doc: size,
      selection: selection === undefined ? undefined : build(size, selection),
      mask: false,
      matrix: identity,
      locked: true,
      compose: operator(ev, 0.8),
      pressureAmount: true,
      read: (_key, _x, _y, w, h) => new Uint8ClampedArray(w * h * 4).fill(100),
    },
    { ...tip, size: 28, flow: 50, smoothing: 0, opacity: 80 },
    { hex: '#ffffff', alpha: 100 },
  )
  for (const x of [4, 45, 114, 191, 237, 319]) {
    a.path.add({
      ...point({ x, y: 16 }),
      time: x,
      ...(pressure === undefined ? {} : { raw: pressure, pressure, pointerType: 'pen' as const }),
    })
    if (step) a.flush()
  }
  a.path.finish()
  a.flush()
  return a
}
const center = (s: Stroke) => s.tiles.get(0)!.result.data[4 * (16 * 256 + 80)]!
test('I · frames do not move dabs or change tiles', () => {
  const a = draw(true),
    b = draw(false)
  expect(a.path.metrics.dabs).toBe(b.path.metrics.dabs)
  expect(a.tiles).toEqual(b.tiles)
})
test('selection gates the accumulated amount once including empty vs absent', () => {
  for (const q of [0, 64, 128, 255]) {
    const s = draw(false, q)
    const coverage = s.tiles.get(0)!.coverage[16 * 256 + 80]!
    expect(center(s)).toBe(apply(ev, [100, 100, 100], (coverage * 0.8 * q) / 255)[0])
    expect(s.changed).toBe(q > 0)
  }
  expect(center(draw(false))).toBe(center(draw(false, 255)))
})
test('pen amount caps overlapping tip buildup', () => {
  const v = center(draw(true, 255, 0.25)),
    full = center(draw(true, 255, 1))
  expect(v).toBeGreaterThan(100)
  expect(v).toBeLessThan(full)
  expect(full).toBeLessThanOrEqual(apply(ev, [100, 100, 100], 0.8)[0])
})
test('shadows exclude highlights', () => {
  const s = { ...dodge, range: 'rtShadows' as const }
  expect(tone(s, 0.1)).toBe(1)
  expect(tone(s, 0.75)).toBe(0)
})
test('highlights exclude shadows', () => {
  const s = { ...dodge, range: 'rtHighlights' as const }
  expect(tone(s, 0.9)).toBe(1)
  expect(tone(s, 0.25)).toBe(0)
})
test('midtones are smooth with editable center and width', () => {
  expect(tone(dodge, 0.5)).toBe(1)
  expect(tone({ ...dodge, center: 25, width: 20 }, 0.35)).toBeCloseTo(0.5)
  expect(tone(dodge, 0.99)).toBe(0)
})
test('shoulder and shadow toe stay ordered for a constant exposure', () => {
  for (const s of [dodge, burn]) {
    let last = 0
    for (let i = 0; i <= 255; i++) {
      const v = apply({ ...s, range: 'rtAll', exposure: 100, maxEV: 4 }, [i, i, i])[0]
      expect(v).toBeGreaterThanOrEqual(last)
      last = v
    }
  }
  expect(gain(burn, 0.001, 0.001, -2)).toBeGreaterThan(0.9)
  expect(gain(dodge, 0.97, 0.97, 2)).toBeLessThan(1.04)
})
test('hue protected by a single linear scale', () => {
  const [r, g, b] = apply({ ...ev, exposure: 100 }, [227, 118, 57])
  expect(r).toBe(255)
  expect(decode(g) / decode(r)).toBeCloseTo(decode(118) / decode(227), 2)
  expect(decode(b) / decode(r)).toBeCloseTo(decode(57) / decode(227), 2)
})
test('vibrance limits stronger colors', () => {
  const rgb: RGB = [75, 145, 174],
    s = { ...sponge, strength: 100, saturated: false }
  expect(spread(apply(s, rgb))).toBeGreaterThan(spread(rgb))
  expect(spread(apply(s, rgb))).toBeLessThan(spread(apply({ ...s, vibrance: false }, rgb)))
})
test('skin protection accepts multiple samples and strength', () => {
  const s = { ...sponge, skin: true, skinStrength: 100, samples: ['#a17a51', '#6688aa'] }
  expect(protection(s)(161, 122, 81)).toBe(1)
  expect(apply(s, [102, 136, 170])).toEqual([102, 136, 170])
  expect(protection(s)(12, 242, 20)).toBe(0)
})
test('new channel warning despite an existing clipped channel', () => {
  const s = { high: true, low: true, newOnly: true, rgb: true, threshold: 0 }
  expect(warning(s, clipping(255, 33, 79), 1)).toBeUndefined()
  expect(warning(s, clipping(255, 255, 79), 1)).toBe('#ff4040')
  expect(warning(s, clipping(255, 33, 0), 1)).toBe('#4080ff')
  expect(clipping(253, 128, 3)).toBe(0)
  expect(clipping(253, 128, 3, 3)).toBe(33)
})
test('histogram respects coverage, alpha and threshold', () => {
  const data = new Uint8ClampedArray([0, 0, 0, 255, 253, 253, 253, 255, 120, 80, 115, 0])
  const s = statistics({ data, width: 3, height: 1 }, 2)
  expect([s.mean, s.sd, s.high, s.low, s.count]).toEqual([126.5, 126.5, 50, 50, 2])
})
test('schema and alt direction', () => {
  expect(direction('rtBurn', true)).toBe('rtDodge')
  expect(direction('rtSponge', true)).toBe('rtSponge')
  expect(retouchLayer.safeParse({ target: 'a', gray: false, settings: sponge }).success).toBe(true)
  expect(adjustment.safeParse({ ...dodge, maxEV: 4.01 }).success).toBe(false)
  expect(adjustment.safeParse({ ...sponge, samples: ['url()'] }).success).toBe(false)
})
test('synthetic gray, color, skin, low chroma, texture and alpha charts', () => {
  const chart: RGB[] = []
  for (let i = 0; i < 256; i++) {
    const v = 120 + (i % 2 ? 5 : -5)
    chart.push(
      [i, i, i],
      [i, 255 - i, 100],
      [255, i, 0],
      [i, 255, 255 - i],
      [75 + (i % 100), 112, 121],
      [v, v - 2, v + 1],
      [196, 135, 103],
      [v, v, v],
      [i % 40, i % 50, i % 38],
      [220 + (i % 36), 229 + (i % 23), 228 + (i % 22)],
    )
  }
  chart.push(
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [0, 255, 255],
    [255, 0, 255],
    [255, 255, 0],
    [255, 127, 0],
  )
  const rows = []
  for (const s of [
    dodge,
    burn,
    sponge,
    { ...sponge, mode: 'rtDesaturate' as const },
    { ...ev, protect: false, exposure: 100, maxEV: 4, gamut: false },
    { ...ev, protect: true, exposure: 100, maxEV: 4, gamut: false },
  ]) {
    let mean = 0,
      max = 0,
      sat = 0,
      hue = 0,
      chromatic = 0,
      clip = 0,
      de = 0,
      texture = 0
    for (const [i, inRGB] of chart.entries()) {
      const out = apply(s, inRGB, 1, 1 + (i % 255))
      const diff = relative(...out) - relative(...inRGB)
      if ((s.tool === 'rtDodge' && diff < 0) || (s.tool === 'rtBurn' && diff > 0))
        throw Error('exposure direction')
      if (
        s.tool === 'rtSponge' &&
        (s.mode === 'rtSaturate' ? spread(out) < spread(inRGB) : spread(out) > spread(inRGB))
      )
        throw Error('saturation direction')
      mean += diff
      max = Math.max(max, Math.abs(diff))
      sat += spread(out) - spread(inRGB)
      const a = polar(...inRGB),
        b = polar(...out)
      if (a.h !== null && b.h !== null && Math.min(spread(inRGB), spread(out)) >= 20) {
        hue += arc(a.h, b.h)
        chromatic++
      }
      if (clipping(...out) & ~clipping(...inRGB)) clip++
      de += de76(lab(...inRGB), lab(...out))
      if (i % 10 === 7 && i < 2560) texture += (i % 20 === 7 ? -1 : 1) * out[0]
    }
    const n = chart.length
    rows.push({
      tool: s.tool,
      n,
      mean: mean / n,
      max,
      sat: sat / n,
      hue: hue / chromatic,
      chromatic,
      clip,
      de: de / n,
      contrast: texture / 128,
    })
  }
  console.log('retouch-metrics', JSON.stringify(rows))
  expect(rows[5]!.clip).toBeLessThan(rows[4]!.clip)
})
