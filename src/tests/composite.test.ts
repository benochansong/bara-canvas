import { it, expect } from 'vitest'
import { chart, draft, pixels, gray, px } from '../../e2e/composite-fixture'
import {
  defaults,
  item,
  replace,
  reorder,
  projections,
  type Options,
} from '../engines/composite/model'
import { canvas, resample, trim, projector, overlap, estimate } from '../engines/composite/geometry'
import { detect, matches, estimateMatrix, robust, register } from '../engines/composite/alignment'
import { warp, identity as zero } from '../engines/luma/exposure'
import {
  translate,
  inverse,
  project,
  pt,
  mapQuad,
  rect,
  homography,
  around,
  rotate,
  mul,
  scale,
  normalized,
  type Matrix,
} from '../engines/transform/matrix'
import {
  focusMap,
  ghostMap,
  path,
  seamCost,
  maps,
  exposureWeight,
} from '../engines/composite/weights'
import { gaussian, laplacian, reconstruct, multiband } from '../engines/composite/pyramid'
import { match, edges, statistics, texture, cdf, histogram } from '../engines/composite/matching'
import { clone, depthField, atmosphere, floorEffects } from '../engines/composite/effects'
import { compose } from '../engines/composite/render'
import { parse, encode, presets } from '../engines/composite/presets'
import { solid } from '../engines/channels/model'
import { decode, png } from '../engines/channels/png'
const v = defaults(),
  s = chart(257, 191),
  f = item(s, 'A'),
  g = item(s, 'B')
it('identity sampling matches the general path including latent RGB, manual mask and opacity', () => {
  const im = pixels(9, 7, (x, y) => [x + 50, y + 30, 200, x * 30])
  const a = { ...item(im, 'sample'), mask: solid(im, 97) }
  a.s.opacity = 0.43
  const p = projector(im, v),
    b = { width: 9, height: 7, x: 0, y: 0 }
  expect(p.unchanged).toBe(true)
  const fast = resample(a, p, b, b)
  expect(fast).toEqual(resample(a, { ...p, unchanged: false }, b, b))
  expect(im.data[0]).toBe(50)
  expect(fast.image.data.buffer).not.toBe(im.data.buffer)
})
const white = pixels(63, 45, () => gray(255)),
  black = pixels(63, 45, () => gray(0)),
  flat = pixels(63, 45, () => gray(96))
const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps)
const equal = (a: Uint8Array, b: Uint8Array) =>
  expect(a.length === b.length && a.every((x, i) => b[i] === x)).toBe(true)
it('01–06 session, insertion, removal, reference and replacement preserve source', () => {
  const d = draft([s]),
    copy = s.data.slice()
  expect(() => canvas(d)).toThrow()
  const pair = reorder(d, [...d.items, g])
  expect(pair.items.length).toBe(2)
  const changed = reorder({ ...pair, reference: g.s.id }, [g, f])
  expect(changed.reference).toBe(g.s.id)
  expect(reorder(changed, [f]).reference).toBe(f.s.id)
  const next = replace(f, flat, 'new')
  near(project(next.s.matrix, pt(flat.width, 0)).x, s.width)
  equal(copy, s.data)
})
it('07–08 16–19 descriptor registration, known integer and half pixel', () => {
  const other = chart(257, 191, 58)
  const points = matches(detect(other), detect(s))
  expect(points.length).toBeGreaterThan(12)
  const fit = robust([...points, { a: pt(25, 1), b: pt(3, 44) }], 'translation', other, s)!
  expect(fit.ratio).toBeLessThan(1)
  near(fit.matrix[2], 58, 0.5)
  near(fit.matrix[5], 0, 0.5)
  expect(fit.confidence).toBeGreaterThan(0.6)
  const im = pixels(8, 3, (x) => gray(x * 30)),
    a = item(im, 'A')
  a.s.matrix = translate(0.5, 0)
  near(px(resample(a, projector(im, v), { ...im, x: 0, y: 0 }, im).image, 3, 0), 75)
  console.log('Translation RMS', fit.error, fit.points, fit.ratio)
})
const matrices: [Options['alignment'], Matrix][] = [
  ['translation', translate(0.34, -2.26)],
  ['similarity', mul(translate(4, 5), mul(rotate(12), scale(1.18)))],
  ['affine', [1, 0.24, 3, -0.2, 1.1, 8, 0, 0, 1]],
  ['perspective', [1.1, 0.07, 4, 0.12, 1.04, 6, 0.00042, -0.00016, 1]],
]
it.each(matrices)('09–14 66–67 %s exact landmarks and inverse', (mode, m) => {
  const pairs = Array.from({ length: 20 }, (_, i) => {
    const a = pt((i % 5) * 40 + 5, Math.floor(i / 5) * 35 + 9)
    return { a, b: project(m, a) }
  })
  const estimate = estimateMatrix(pairs, mode)
  const r = robust([...pairs, { a: pt(5, 8), b: pt(100, 55) }], mode, s, s)!
  expect(r.points).toBe(20)
  for (const candidate of [estimate, r.matrix, homography(rect(s), mapQuad(m, rect(s)))]) {
    for (const { a, b } of pairs) {
      const p = project(candidate, a),
        q = project(inverse(candidate), b)
      near(p.x, b.x)
      near(p.y, b.y)
      near(q.x, a.x)
      near(q.y, a.y)
    }
  }
})
it('09–11 image to image registration with rotation and scale', () => {
  const source = chart(320, 256),
    move = { ...zero(), angle: 6, scale: 1.04, x: 4, y: -2 }
  const other = warp(source, move),
    d = draft([source, other]),
    a = register(d.items, d.reference, 'similarity').sources[1]!
  const known = mul(translate(4, -2), around(pt(160, 128), mul(rotate(6), scale(1.04))))
  const errors = rect(source).map((p) => {
    const q = project(a.matrix, project(known, p))
    return Math.hypot(q.x - p.x, q.y - p.y)
  })
  console.log('Rotation corners', errors, a.confidence, a.points)
  expect(Math.max(...errors)).toBeLessThan(2)
})
it('15,20–23 invalid transform, blank, disjoint, panorama limits', () => {
  expect(() => normalized(scale(0), s)).toThrow()
  expect(() => estimateMatrix([{ a: pt(0, 0), b: pt(1, 1) }], 'perspective')).toThrow()
  expect(detect(flat)).toHaveLength(0)
  const d = draft([flat, white])
  expect(register(d.items, d.reference, 'auto').sources[1]!.confidence).toBe(0)
  expect(overlap({ ...s, x: 0, y: 0 }, { ...s, x: 900, y: 0 }).width).toBe(0)
  d.items[1]!.s.matrix = translate(-40, 10)
  expect(canvas(d)).toEqual({ width: 103, height: 55, x: -40, y: 0 })
  d.items[1]!.s.matrix = translate(12000, 0)
  expect(estimate(d, canvas(d)).ok).toBe(false)
  expect(() => compose(d)).toThrow()
})
it.each(projections)('24–27 %s round trip', (projection) => {
  const p = projector(s, { ...v, projection, horizon: 11, offsetX: 12 })
  for (const a of rect(s)) {
    const b = p.undo(p.forward(a))
    near(a.x, b.x)
    near(a.y, b.y)
  }
})
it('28–32 trim, path costs, protection and brush preference', () => {
  const z = pixels(9, 7, (x, y) => gray(255, x > 2 && y < 5 ? 255 : 0))
  expect(trim(z)).toEqual({ x: 3, y: 0, width: 6, height: 5 })
  expect(seamCost(white, white, 0, 0, 1)).toBeGreaterThan(seamCost(white, black, 0, 0))
  expect([...path(Float32Array.from([0, 2, 3, 4, 0, 5, 9, 4, 0]), 3)]).toEqual([0, 1, 2])
  const selected = new Uint8Array(63 * 45).fill(128)
  selected[0] = 255
  selected[62] = 0
  const m = maps([{ image: flat }, { image: white, manual: selected }], 0, v)
  expect([m.index[0], m.index[62]]).toEqual([1, 0])
})
it('33–40 Gaussian, signed Laplacian and exact odd reconstruction', () => {
  const a = {
    width: 257,
    height: 9,
    data: Float32Array.from({ length: 257 * 9 }, (_, i) => Math.sin(i)),
  }
  const orig = a.data.slice()
  expect(gaussian(a, 4).map((p) => [p.width, p.height])).toEqual([
    [257, 9],
    [129, 5],
    [65, 3],
    [33, 2],
    [17, 1],
  ])
  const bands = laplacian(a, 4)
  expect(bands[0]!.data.some((v) => v < 0)).toBe(true)
  const back = reconstruct(bands)
  const error = Math.max(...orig.map((n, i) => Math.abs(n - back.data[i]!)))
  console.log('Laplacian max', error)
  expect(error).toBeLessThan(1e-6)
  const p = pixels(257, 9, (x) => gray(177, x === 8 ? 0 : 255)),
    w = Float32Array.from(orig, (_, i) => (i % 257 === 8 ? 0 : 3))
  const b = multiband([p, p], [w, w], 4)
  for (let x = 0; x < 257; x++) {
    near(px(b, x, 4, 3), x === 8 ? 0 : 255)
    if (x !== 8) near(px(b, x, 4), 177)
  }
  const u = new Float32Array(63 * 45).fill(1)
  near(multiband([white, black], [u, u], 4).data[0]!, 188)
})
it('41–45 local focus selection under noise and manual override', () => {
  const im = (left: boolean) =>
    pixels(63, 45, (x, y) => gray(x < 31 === left ? (x % 2) * 180 + 35 : 112 + (y % 3)))
  const a = im(true),
    b = im(false)
  const m = focusMap(a, v)
  expect(m[12]!).toBeGreaterThan(m[46]! + 0.1)
  const o = { ...v, mode: 'focusStack' as const }
  const q = maps([{ image: a }, { image: b }], 0, o)
  expect([q.index[12], q.index[46]]).toEqual([0, 1])
  const d = draft([a, b], o)
  const result = compose({ ...d, items: [d.items[0]!, { ...d.items[1]!, mask: solid(b, 255) }] })
  equal(result.image.data, b.data)
})
it('46–53 contrast, saturation, Gaussian exposure and deghosting', () => {
  near(exposureWeight(0.5, 0.5, 0.5, 0, { ...v, contrast: 0, saturation: 0 }), 1.001)
  expect(exposureWeight(0.2, 0.6, 0.7, 1, v)).toBeGreaterThan(exposureWeight(0.5, 0.5, 0.5, 0, v))
  const q = maps([{ image: black }, { image: white }], 0, { ...v, mode: 'exposureFusion' })
  near(q.scores[0]![1]! + q.scores[1]![1]!, 1)
  const none = new Float32Array(63 * 45)
  expect(multiband([white, black], [none, none], 3).data.every((c) => !c)).toBe(true)
  equal(compose(draft([s, s], { mode: 'exposureFusion' })).image.data, s.data)
  const moving = pixels(63, 45, (x) => gray(x > 20 && x < 40 ? 255 : 96))
  expect(Math.max(...ghostMap(flat, moving, v))).toBeGreaterThan(0.2)
  near(Math.max(...ghostMap(flat, white, v)), 0)
  const d = draft([flat, moving], { mode: 'exposureFusion', ghost: 1 })
  d.items[1]!.mask = solid(moving, 255)
  equal(compose(d).image.data, moving.data)
})

it('54–60 statistics, equalization, white balance and lights off', () => {
  const s = statistics(flat)
  near(s.mean[1]!, 96)
  near(s.std[0]!, 0)
  const h = Float64Array.from([1, 2, 1])
  expect([...cdf(h)]).toEqual([0.25, 0.75, 1])
  expect([...histogram(h, h)]).toEqual([0, 1, 2])
  equal(match({ image: flat }, white, { ...v, amount: 1, match: 'statistics' }).data, white.data)
  equal(match({ image: flat }, flat, { ...v, neutral: 1 }).data, flat.data)
  for (const matchMode of ['off', 'luminance', 'rgb'] as const)
    equal(match({ image: f.image }, f.image, { ...v, match: matchMode }).data, f.image.data)
  const red = pixels(63, 45, () => [150, 85, 60, 255])
  const balanced = match({ image: red }, flat, { ...v, neutral: 1 })
  near(px(balanced, 0, 0), px(balanced, 0, 0, 1), 1)
})
const product = pixels(63, 45, (x, y) => gray(40 + y * 6, x > 16 && x < 48 && y < 24 ? 255 : 0))
it('61–63 matte color and feather', () => {
  const a = edges(product, { ...v, feather: 3 })
  expect(px(a, 20, 24, 3)).toBeGreaterThan(0)
  const b = edges(
    pixels(2, 1, (x) => gray(128, x ? 128 : 1)),
    { ...v, matte: 'white', clean: 1 },
  )
  near(px(b, 1, 0), 1, 1)
  near(px(b, 0, 0), 128)
})
it('64–65 Poisson boundary and convergence', () => {
  const r = clone(flat, product, { ...v, clone: 'normal', iterations: 750 })
  near(px(r.image, 17, 14), 96)
  expect(r.residual).toBeLessThan(0.05)
  expect(px(r.image, 28, 20)).toBeGreaterThan(96)
  expect(clone(flat, product, { ...v, clone: 'normal', iterations: 1 }).residual).toBeGreaterThan(
    0.1,
  )
})
it('68–73 light direction, contact, reflection flip and decay', () => {
  const p = { ...v, cast: 1, castAngle: 0, reflect: 1, rough: 0, blur: 0, reach: 1 }
  const a = floorEffects(product, p),
    b = floorEffects(product, { ...p, castAngle: 60 })
  const at = (x: number, y: number, k = 3) => 4 * (y * 63 + x) + k
  expect(a.shadow[at(34, 25)]!).toBeGreaterThan(a.shadow[at(34, 39)]!)
  expect(a.shadow[at(20, 30)]!).toBeGreaterThan(b.shadow[at(20, 30)]!)
  near(a.reflection[at(20, 24, 0)]!, px(product, 20, 23))
  expect(a.reflection[at(20, 24)]!).toBeGreaterThan(a.reflection[at(20, 40)]!)
  const c = floorEffects(product, { ...v, contact: 1, blur: 0 })
  expect(c.shadow[at(32, 24)]!).toBeGreaterThan(c.shadow[at(9, 12)]!)
})
it('74–79 depth, linear attenuation and seed', () => {
  const z = depthField(63, 45, v, solid(flat, 51))
  near(z[0]!, 51)
  near(depthField(63, 45, { ...v, invert: true }, solid(flat, 51))[0]!, 204)
  near(depthField(63, 45, { ...v, near: 0.2, far: 0.5 }, solid(flat, 51))[0]!, 0)
  equal(atmosphere(flat, z, v).data, flat.data)
  expect(px(atmosphere(black, z, { ...v, haze: 1, hazeColor: '#ffffff' }), 0, 0)).toBeGreaterThan(
    100,
  )
  const q = { ...v, grain: 5, seed: 2 }
  equal(match({ image: s }, s, q).data, match({ image: s }, s, q).data)
  expect(texture(s).sharpness).toBeGreaterThan(texture(flat).sharpness)
})
it('80 preset import, bounds and version', () => {
  expect(presets.length).toBe(30)
  expect(parse(encode(presets)).map((p) => p.value)).toEqual(presets.map((p) => p.value))
  expect(() => parse(encode(presets).replace('"levels":5', '"levels":999'))).toThrow()
  expect(() => parse('{}')).toThrow()
})
it('88–90 tiled sampling, preview and alpha', () => {
  const d = draft([s, s]),
    im = compose(d).image
  const pj = projector(s, v)
  for (const x of [0, 256]) {
    const w = Math.min(256, s.width - x)
    const tile = resample(
      f,
      pj,
      { x, y: 0, width: w, height: s.height },
      { width: w, height: s.height },
    ).image
    for (let y = 0; y < s.height; y++)
      equal(
        tile.data.subarray(y * w * 4, (y + 1) * w * 4),
        im.data.subarray((x + y * s.width) * 4, (x + w + y * s.width) * 4),
      )
  }
  equal(
    compose(d, 512, { mode: 'composite', opacity: 0.5, selected: d.reference }).image.data,
    im.data,
  )
  equal(decode(png(product)).data, product.data)
})
