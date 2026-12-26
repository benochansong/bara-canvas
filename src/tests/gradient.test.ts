import { describe, it, expect } from 'vitest'
import {
  create,
  kind,
  schema,
  types,
  curves,
  dithers,
  spaces,
  criteria,
  falloffs,
  field,
  uid,
} from '../core/chroma/gradient/model'
import { bytes, coords, read, color } from '../core/chroma/math'
import { fromHex } from '../core/chroma/text'
import { sampler, lookup, mapPixel, spread, sorted } from '../core/chroma/gradient/curve'
import { local, matrix, parameter } from '../core/chroma/gradient/geometry'
import { renderer, shader } from '../core/chroma/gradient/render'
import {
  grid,
  at,
  patch,
  validMesh,
  handle,
  resize,
  meshSampler,
} from '../core/chroma/gradient/mesh'
import { pathDistance, freeform } from '../core/chroma/gradient/field'
import { native, parse, css, svg, ggr } from '../core/chroma/gradient/files'
import { fromRows, line } from '../core/chroma/gradient/bridge'
import { presets } from '../core/chroma/gradient/presets'
import { project, pt } from '../engines/transform/matrix'
const bw = () => create('Ramp', [fromHex('#000'), fromHex('#fff')])
const size = { width: 64, height: 36 }
const render = (g = create()) => renderer(g, size)(0, size.height)
describe('A–E · independent curves and color accuracy', () => {
  it('A · encoded and linear sRGB', () => {
    const g = bw()
    expect(bytes(sampler({ ...g, space: 'rgb' })(0.5))).toEqual([128, 128, 128])
    expect(bytes(sampler({ ...g, space: 'linear' })(0.5))).toEqual([188, 188, 188])
  })
  it('B · colored edges, independent opacity and zero alpha', () => {
    const g = create('Edge', [fromHex('#f00'), fromHex('#0000')])
    g.opacityStops[1]!.opacity = 0
    const v = sampler(g)(0.8)
    expect(bytes(v)).toEqual([255, 0, 0])
    expect(v.a).toBeCloseTo(0.04, 10)
    expect(sampler({ ...g, alpha: 'Straight' })(0.8).v[0]).toBeLessThan(0.5)
    g.colorStops[0]!.color.a = 0
    expect(sampler(g)(0.5)).toEqual(color([0, 0, 0], 0))
  })
  it('C · 350 → 10, undefined hue and longer arc', () => {
    const g = create(
      'Hue',
      [350, 10].map((v) => read('hsl', [v, 100, 50])),
    )
    g.space = 'hsl'
    const h = coords(sampler(g)(0.5), 'hsl')[0]
    expect(Math.min(h, 360 - h)).toBeLessThan(0.00001)
    expect(coords(sampler({ ...g, hue: 'longer' })(0.5), 'hsl')[0]).toBeCloseTo(180)
    g.colorStops[0]!.color = fromHex('#555')
    expect(coords(sampler(g)(0.5), 'hsl')[0]).toBeCloseTo(10)
  })
  it('D · quarter midpoint and endpoints', () => {
    const g = bw()
    g.space = 'rgb'
    g.colorStops[0]!.midpoint = 0.25
    const get = sampler(g)
    expect([0, 0.25, 1].map((v) => get(v).v[0])).toEqual([0, 0.5, 1])
  })
  it('E · negative and positive', () => {
    const g = bw(),
      xs = [-1.25, -0.25, 0.25, 1.25]
    expect(xs.map((x) => spread(x, { ...g, spread: 'Repeat' }))).toEqual([0.75, 0.75, 0.25, 0.25])
    expect(xs.map((x) => spread(x, { ...g, spread: 'Reflect' }))).toEqual([0.75, 0.25, 0.25, 0.75])
    expect(spread(-0.01, { ...g, spread: 'Transparent Outside' })).toBeNull()
    expect(
      spread(0.32, { ...g, spread: 'Custom Repeat', repeat: { ...g.repeat, gap: 0.1 } }),
    ).toBeNull()
  })
  it('13 · sharp edges through lookup, ordered and right-continuous', () => {
    const g = create(
      'Hard',
      ['#000', '#f00', '#00f', '#fff'].map((v) => fromHex(v)),
    )
    g.colorStops[1]!.position = g.colorStops[2]!.position = 0.5555
    g.colorStops.reverse()
    const get = lookup(g)
    expect(bytes(get(0.5555 - 1e-9))).toEqual([255, 0, 0])
    expect(bytes(get(0.5555))).toEqual([0, 0, 255])
  })
  it.each(spaces)('18 · %s', (space) => {
    const get = sampler({ ...create(), space })
    for (const n of [0, 0.125, 0.5, 1]) expect(get(n).v.every(Number.isFinite)).toBe(true)
  })
  it.each(curves)('21 · %s', (easing) => {
    const g = bw()
    g.space = 'rgb'
    g.colorStops[0]!.easing = easing
    const a = [0, 0.1, 0.25, 0.35, 0.5, 0.6, 0.8, 1].map((x) => sampler(g)(x).v[0])
    expect([a[0], a.at(-1)]).toEqual([0, 1])
    expect(a).toEqual(a.slice().sort((x, y) => x - y))
  })
})
describe('02–10, 23–27, 35, 38 · fields and transforms', () => {
  it.each(types)('%s renders a spatially varying, finite image', (type) => {
    const g = kind(create(), type),
      get = shader(g, size)
    expect(get(32, 18).v.every(Number.isFinite)).toBe(true)
    const data = render(g)
    expect(new Set(data.filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(4)
    expect(parameter({ ...g, end: g.start }, size)(pt(0, 0))).toBe(0)
  })
  it('focal radius, signed sweep, axis distance and transform inverse', () => {
    const s = { width: 100, height: 100 },
      g = kind(bw(), 'Radial')
    g.focal = pt(0.5, 0)
    expect(parameter(g, s)(pt(75, 50))).toBe(0)
    expect(parameter(g, s)(pt(0, 50))).toBe(1)
    expect(parameter(kind(g, 'Angular'), s)(pt(50, 100))).toBeCloseTo(0.25)
    expect(parameter(kind(g, 'Diamond'), s)(pt(25, 25))).toBeCloseTo(1)
    g.transform = {
      ...g.transform,
      x: 2,
      y: 0.75,
      skew: 0.2,
      flipY: true,
      rotation: 61,
      offset: pt(-0.1, 0.7),
    }
    const q = project(matrix(g, s), pt(22, 13))
    expect(local(g, s)(q.x, q.y).x).toBeCloseTo(22, 9)
    expect(local(g, s)(q.x, q.y).y).toBeCloseTo(13, 9)
    expect(() => schema.parse({ ...g, transform: { ...g.transform, x: 0 } })).toThrow()
  })
  it.each(dithers)('23 · %s is stable across stripe boundaries', (method) => {
    const g = bw()
    g.dither.method = method
    g.dither.color = true
    const run = renderer(g, size)
    expect([...run(0, 15), ...run(15, 21)]).toEqual([...render(g)])
  })
  it.each(['Value', 'Perlin', 'Fractal'] as const)('24 · %s seed', (method) => {
    const g = kind(bw(), 'Noise')
    g.noise.method = method
    expect(render(g)).toEqual(render(structuredClone(g)))
    expect(render(g)).not.toEqual(render({ ...g, noise: { ...g.noise, seed: 1234 } }))
  })
  it.each(falloffs)('25 · %s zero and coincident weights', (weight) => {
    const g = kind(create(), 'Freeform')
    g.weight = weight
    const p = field(0.3, 0.4, fromHex('#f00'))
    g.free = [p, { ...p, id: uid(), color: fromHex('#00f') }]
    expect(freeform(g)(p).a).toBe(1)
    g.free.forEach((v) => (v.strength = 0))
    expect(freeform(g)(p).a).toBe(0)
  })
  it('27 · cubic line, endpoint and cumulative length', () => {
    const g = kind(bw(), 'Freeform'),
      p = field(0, 0, fromHex('#f00'))
    p.path = {
      c1: pt(1, 0),
      c2: pt(0, 1),
      end: pt(1, 1),
      endColor: fromHex('#00f'),
      closed: false,
      straight: false,
    }
    g.free = [p]
    expect(bytes(freeform(g)(p.path.end))).toEqual([0, 0, 255])
    expect(pathDistance([pt(0, 0), pt(2, 0), pt(2, 6)])(pt(2, 2))).toEqual({ d: 0, t: 0.5 })
  })
  it.each(criteria)('38 · map %s', (basis) => {
    const g = bw()
    g.map.basis = basis
    expect(mapPixel(g)([0, 0, 0])[0]).toBeCloseTo(0)
    expect(mapPixel(g)([1, 1, 1])[2]).toBeCloseTo(1)
    expect(mapPixel({ ...g, reverse: true })([1, 1, 1])[0]).toBeCloseTo(0)
  })
})
it('reuses geometry-only ramps, handles 256 stops and invalidates on opacity or space', () => {
  const g = create(
    'Dense',
    Array.from({ length: 256 }, (_, i) => color([i / 255, 0.1, 0.2])),
  )
  const get = lookup(g)
  expect(lookup({ ...g, reverse: true, start: pt(0.2, 0.3) })).toBe(get)
  expect(lookup({ ...g, space: 'rgb' })).not.toBe(get)
  expect(lookup({ ...g, opacityStops: g.opacityStops.slice() })).not.toBe(get)
  expect(parse(native(g), 'bgradient')[0]).toEqual(g)
})
describe('F · curved Coons patches', () => {
  it.each([2, 3, 4, 5, 8, 10, 16])('28 · grid of %i nodes per axis', (n) =>
    expect(validMesh(grid(n, n, [fromHex('#000'), fromHex('#fff')]))).toBe(true),
  )
  it('29–33 · shared cubic edge, actual tessellation coverage and split shape', () => {
    const m = bw().mesh
    m.nodes[4] = handle(m.nodes[4]!, 'up', pt(0.14, -0.15))
    const a = patch(m, 0, 0),
      b = patch(m, 1, 0),
      get = meshSampler(m, size)
    expect(a.point(1, 0.5).x).toBeGreaterThan(0.51)
    const m2 = resize(m, true, 0),
      m3 = resize(m2, false, 0)
    for (let i = 0; i <= 100; i++) {
      const t = i / 100,
        p = a.point(1, t)
      expect(p).toEqual(b.point(0, t))
      expect(a.color(1, t)).toEqual(b.color(0, t))
      expect(get(p).a).toBeCloseTo(1, 7)
      expect(patch(m3, 0, 0).point(t, t).x).toBeCloseTo(a.point(t / 2, t / 2).x, 9)
    }
    expect(resize(m3, false, 1, true).cols).toBe(3)
    expect(
      render({ ...create(), type: 'Mesh', mesh: m })
        .filter((_, i) => i % 4 === 3)
        .every((x) => x === 255),
    ).toBe(true)
    at(m, 1, 1).x = -0.5
    expect(validMesh(m)).toBe(false)
  })
})
describe('G · sources, files and collection', () => {
  it('42–44 · line simplification, detached colors, weighted roles', () => {
    const data = {
      width: 2,
      height: 1,
      data: Uint8ClampedArray.from([255, 0, 0, 255, 0, 0, 255, 255]),
    } as ImageData
    const v = line(data, 'Horizontal', bw(), 0.001)
    expect(v.worst).toBeLessThan(0.001)
    expect(v.g.colorStops).toHaveLength(4)
    const rows = create().colorStops.map((s, i) => ({
      color: s.color,
      role: 'Role ' + i,
      weight: i === 1 ? 20 : 1,
    }))
    const g = fromRows('Ordered', rows, 'Weight')
    expect(g.colorStops[2]!.position).toBeGreaterThan(0.8)
    expect(sorted(g.colorStops)[1]!.role).toBe('Role 1')
    rows[1]!.color.a = 0.1
    expect(g.colorStops[1]!.color.a).toBe(1)
  })
  it('45 · every preset validates and gives a distinct pixel buffer', () => {
    const counts = new Map<string, number>()
    const set = new Set(
      presets.map((p) => {
        counts.set(p.folder, (counts.get(p.folder) ?? 0) + 1)
        return render(schema.parse(p)).join(',')
      }),
    )
    expect(counts.size).toBe(20)
    expect(Math.min(...counts.values())).toBeGreaterThanOrEqual(8)
    expect(set.size).toBe(presets.length)
    expect(presets.length).toBe(171)
  })
  it('49–50 · exact pack and single round trip', () => {
    const items = types.map((k) => kind(create(), k))
    expect(parse(native(items), 'bgradientpack')).toEqual(items)
    for (const g of items) {
      const v = parse(native(g), 'bgradient')[0]!
      expect(v).toEqual(g)
      expect(render(v)).toEqual(render(g))
    }
  })
  it('51–54 · bounded subset and invalid imports', () => {
    const g = create()
    g.spread = 'Repeat'
    expect(parse(css(g), 'css')[0]!.spread).toBe('Repeat')
    expect(svg(g)).toContain('gradientTransform=')
    expect(parse(ggr(g), 'ggr')[0]!.colorStops).toHaveLength(128)
    expect(() => parse(ggr(g).replace('0 0 0 0\n', '2 0 0 0\n'), 'ggr')).toThrow()
    expect(() => parse(native(g).replace('"version":1', '"version":2'), 'json')).toThrow()
    expect(() => schema.parse({ ...g, free: [{ ...g.free[0], path: {} }] })).toThrow()
    expect(() => schema.parse({ ...g, colorStops: Array(257).fill(g.colorStops[0]) })).toThrow()
    expect(() => schema.parse({ ...g, space: 'bad' })).toThrow()
    expect(() => schema.parse({ ...g, sweep: Infinity })).toThrow()
    expect(() => schema.parse({ ...g, mesh: { ...g.mesh, nodes: [g.mesh.nodes[0]] } })).toThrow()
  })
})
