import { describe, it, expect } from 'vitest'
import { type V } from '../core/chroma/math'
import {
  generate,
  type Fn,
  index,
  pixels,
  stack,
  instance,
  meta,
  fork,
  identity,
} from '../core/chroma/lut/model'
import { sampler, render, shaper, transform, convert, resample } from '../core/chroma/lut/sample'
import {
  bake,
  prepare,
  reference,
  estimate,
  edit,
  change,
  combineStacks,
} from '../core/chroma/lut/bake'
import { inspect, errors } from '../core/chroma/lut/validation'
import { fromHald, hald } from '../core/chroma/lut/hald'
import { pack, unpack, external, write, cube, portable } from '../core/chroma/lut/file'
import { presets, preset } from '../core/chroma/lut/collection'
import { grade } from '../core/chroma/grade/model'
import { colorTransform } from '../core/chroma/grade/pipeline'
import { projectTables } from '../core/chroma/lut/project'
import { type Entries } from '../engines/file/project/limits'
const v: V = [0.2, 0.4, 0.8],
  inv: Fn = ([r, g, b]) => [1 - r, 1 - g, 1 - b],
  swap: Fn = ([r, g, b]) => [b, g, r]
const A = generate('Invert', 17, inv),
  B = generate('Swap', 9, swap)
const near = (v: V, w: V, p = 6) => v.forEach((x, i) => expect(x).toBeCloseTo(w[i]!, p))
const chart: V[] = Array.from({ length: 1024 }, (_, i) => [
  (i % 37) / 36,
  ((i * 11) % 87) / 86,
  ((i * 67) % 251) / 250,
])
describe('LUT Studio', () => {
  it.each([17, 33, 65, 129])('A · identity %i', (n) => {
    const t = generate('Id', n)
    expect(t.data.byteLength).toBe(12 * n ** 3)
    for (const method of ['Trilinear', 'Tetrahedral'] as const) {
      const fn = sampler({ ...t, method })
      for (const x of [...chart.slice(0, 70), [0, 0, 0] as V, [1, 1, 1] as V]) near(fn(x), x)
    }
  })
  it('B C D E · fastest red, swap, invert, exposure and mix', () => {
    near(sampler(B)(v), [0.8, 0.4, 0.2])
    near(sampler(A)(v), [0.8, 0.6, 0.2])
    expect(pixels(B)[index(8, 0, 0, 9) + 2]).toBe(1)
    const t = generate('EV', 33, (x) => x.map((a) => a * 2) as V)
    near(sampler(t)([0.25, 0.5, 1]), [0.5, 1, 2])
    for (const intensity of [0, 0.5, 1]) {
      const s = stack(A)
      s.stack[0]!.intensity = intensity
      near(transform(s)(v), v.map((x) => x * (1 - intensity) + (1 - x) * intensity) as V)
    }
  })
  it('F · independent 8-corner product and 6 tetrahedra, ties, boundaries', () => {
    const t = generate('Product', 2, ([x, y, z]) => [x * y, y * z, z * x])
    const tri = sampler({ ...t, method: 'Trilinear' }),
      tet = sampler(t)
    for (const [x, y, z] of [
      [0.2, 0.4, 0.8],
      [0.2, 0.8, 0.4],
      [0.8, 0.2, 0.4],
      [0.4, 0.2, 0.8],
      [0.8, 0.4, 0.2],
      [0.4, 0.8, 0.2],
      [0.4, 0.4, 0.4],
      [1, 1, 1],
      [1, 0, 0],
      [0, 0, 0],
    ] as V[]) {
      near(tri([x, y, z]), [x * y, y * z, z * x])
      near(tet([x, y, z]), [Math.min(x, y), Math.min(y, z), Math.min(z, x)])
    }
    expect(tet(v)).not.toEqual(tri(v))
  })
  it('1D domain, 3D nearest and outside policy', () => {
    for (const method of ['Nearest', 'Monotone', 'Linear'] as const) {
      const t = generate('1D', 17, (x) => x, '1D', [-1, 0, 1], [1, 2, 3])
      near(sampler({ ...t, method })([0, 1, 1]), [0, 1, 1])
    }
    near(sampler({ ...B, method: 'Nearest' })([0.5, 1, 0.06]), [0, 1, 0.5])
    near(sampler({ ...A, boundary: 'Bypass' })([-1, 0, 1]), [-1, 0, 1])
    near(sampler({ ...A, boundary: 'Extrapolate' })([-1, 0, 1]), [2, 1, 0])
    let flag = false
    near(sampler({ ...A, boundary: 'Warn' }, () => (flag = true))([-1, 0, 1]), [1, 1, 0])
    expect(flag).toBe(true)
  })
  it('1D shaper, calibration, order and weighting', () => {
    const shape = shaper('Log', 1024, -1, 3, 7)
    const s = stack(B)
    s.stack[0]!.shaper = shape
    near(transform(s)(v), swap(sampler(shape)(v)))
    const gain = generate('Gain', 17, (x) => x.map((k) => k * 0.25) as V)
    expect(transform(stack(gain, A))(v)).not.toEqual(transform(stack(A, gain))(v))
    near(sampler(combineStacks(stack(A), stack(B), 17, 0.4, 'Normal'))(v), [0.8, 0.52, 0.2])
    near(transform(stack(convert('TRC', 1024, 'linear-srgb', 'srgb', '1D')))(v), v, 4)
    near(transform(stack(convert('P3', 33, 'display-p3', 'srgb')))(v), v, 2)
    for (const n of [17, 33, 65, 129]) near(sampler(resample(A, n))(v), inv(v))
  })
  it('G · independent CUBE fixture, domains, values, precision', () => {
    const raw =
      '# origin\nTITLE "Test"\nLUT_3D_SIZE 2\nDOMAIN_MIN -1 0 0\nDOMAIN_MAX 1 1 1\n0 0 0\n0 0 1e0\n0 1 0\n0 1 1\n1 0 0\n1 0 1\n1 1 0\n1 1 1\n'
    const t = cube(raw)
    near(sampler(t)([0, 0.3, 0.9]), [0.9, 0.3, 0.5])
    const a = generate(
      'Headroom',
      17,
      ([x, y, z]) => [x * 0.741 - 1, y ** 2, 1 + z / 3],
      '3D',
      [-1, 0, 0.2],
      [1, 2, 1],
    )
    const b = cube(write(a))
    expect(b.min).toEqual(a.min)
    const bytes = Uint8ClampedArray.from({ length: 4096 }, (_, i) => i % 256)
    expect(render(bytes, stack(b))).toEqual(render(bytes, stack(a)))
    const m = pixels(b)
    const error = pixels(a).reduce((e, v, i) => Math.max(e, Math.abs(v - m[i]!)), 0)
    console.log('LUT CUBE', error)
    expect(error).toBeLessThan(1e-7)
  })
  it('H · fixed off-grid colors compare against grade at 17,33,65', () => {
    const g = grade(),
      s = g.stack[0]!
    s.primary[0] = 0.65
    s.primary[2] = 0.12
    s.primary[10] = 0.13
    s.wheels[4]!.strength = 0.13
    s.wheels[4]!.hue = 188
    const f = colorTransform(g)
    for (const n of [17, 33, 65]) {
      const measure = errors(chart, f, sampler(bake(g, n)))
      console.log('LUT BAKE', n, JSON.stringify(measure))
      expect(measure.MAE).toBeLessThan(0.012)
    }
    s.film.amount[7] = 0.6
    expect(prepare(g).excluded).toContain('Grain')
    expect(() => bake(g, 17)).toThrow()
    expect(bake(g, 17, true).notes).toContain('Grain')
  }, 30000)
  it.each([4, 8])('I · HALD L%i', (l) => {
    const p = hald(identity(), l),
      t = fromHald(p)
    expect(t.size).toBe(l * l)
    near(sampler(t)([1, 0, 0]), [1, 0, 0])
    expect(hald(stack(t), l)).toEqual(p)
  })
  it('J · alpha, selection, calibration and estimation', () => {
    const data = new Uint8ClampedArray([12, 200, 16, 0, 234, 123, 10, 99, 20, 10, 40, 255]),
      res = render(data, stack(A))
    expect(res).toEqual(
      new Uint8ClampedArray([12, 200, 16, 0, 21, 132, 245, 99, 235, 245, 215, 255]),
    )
    const a = { data, width: 3, height: 1 }
    expect(estimate(a, { ...a, data: res }, 17).samples).toBe(2)
    expect(() => estimate(a, { ...a, width: 1 }, 17)).toThrow()
    near(sampler(reference(data, data, 'Lab', 17))(v), v)
    const x = change(A, 0, [0, 0, 0])
    expect(pixels(A)[0]).toBe(1)
    expect(pixels(x)[0]).toBe(0)
    const t = edit(A, {
      method: 'RGB',
      from: [1, 0, 0],
      to: [1, 0, 0],
      radius: 10,
      neutral: true,
      target: true,
      hue: 0,
      sat: 0,
      light: 0,
      feather: 0.5,
      strength: 1,
    })
    near(sampler(t)([1, 0, 0]), [1, 0, 0])
    expect(inspect(t).jumps).toBeGreaterThan(0)
  })
  it.each(portable)('%s and binary project reuse', (fmt) => {
    const s = stack(A)
    s.stack[0]!.shaper = shaper('Log', 64, 0, 1, 4)
    if (fmt === 'blutstack') s.stack.push(instance(B))
    const a = fmt === 'blutpack' ? [s, stack(B)] : [s]
    const file = pack(fmt, a)
    expect(unpack(file)).toEqual(a)
    expect(() => unpack(file.slice(0, -1))).toThrow()
    const files: Entries = {},
      p = projectTables(files)
    const layers = JSON.parse(
      JSON.stringify([{ adjustment: s }, { adjustment: structuredClone(s) }], (_, v) =>
        v instanceof ArrayBuffer ? p.save(v) : v,
      ),
    )
    expect(projectTables(files).restore(layers)).toBe(s.stack.length + 1)
    expect(layers[0].adjustment.stack[0].table.data).toBe(layers[1].adjustment.stack[0].table.data)
  })
  it('SPI, 3DL, bad records and bounds', () => {
    const t = generate('1D', 32, (x) => x, '1D')
    near(sampler(external(write(t, 'spi1d'), 'spi1d'))(v), v)
    const uniform = write(A, '3dl', 9, 12, true)
    expect(uniform.split('\n')[0]).toBe(Array.from({ length: 17 }, (_, i) => 63 * i).join(' '))
    near(sampler(external(uniform, '3dl'))(v), inv(v), 3)
    for (const fmt of ['spi3d', '3dl'] as const)
      near(sampler(external(write(B, fmt), fmt))(v), swap(v), 3)
    for (const s of [
      'LUT_3D_SIZE 4000',
      'LUT_1D_SIZE 2\nNaN 0 0\n1 1 1',
      'LUT_3D_SIZE 2\n1 1 1',
      'LUT_1D_SIZE 2\nLUT_3D_SIZE 2',
      'DOMAIN_MIN 0 0 1\nLUT_1D_SIZE 2\n0 0 0\n1 1 1',
    ])
      expect(() => cube(s)).toThrow()
    expect(() => generate('x', 1e9)).toThrow()
    expect(() =>
      meta.parse(fork(t, { data: new Float32Array(96).fill(Infinity).buffer })),
    ).toThrow()
  })
  it('20 collections, signature transforms and Silent Blade', () => {
    const unique = new Set(
      presets.map((p) =>
        render(
          new Uint8ClampedArray([10, 41, 185, 255, 215, 221, 45, 255, 55, 111, 45, 255]),
          stack(preset(p, 9)),
        ).join(','),
      ),
    )
    expect(presets.filter((x) => x.i === 20)).toHaveLength(8)
    expect(unique.size).toBe(presets.length)
    console.log('LUT PRESETS', unique.size)
  })
})
