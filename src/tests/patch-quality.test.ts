import { expect, test } from 'vitest'
import { Snapshot } from '../engines/clone/sampler'
import { defaults } from '../engines/patch/model'
import { execute } from '../engines/patch/engine'
import { prepare } from '../engines/patch/geometry'
import { pixels } from '../engines/selection/mask'
import { index } from '../engines/healing/model'
const w = 128
const round = (v: number) => Number(v.toFixed(4))
function measure(a: Uint8ClampedArray, b: Uint8ClampedArray, area: Set<number>) {
  let mad = 0,
    sq = 0,
    sumA = 0,
    sumB = 0,
    sumAA = 0,
    sumBB = 0,
    sumAB = 0,
    edges = 0,
    delta = 0,
    grad = 0,
    textureA = 0,
    textureB = 0
  for (const i of area) {
    let l = 0,
      r = 0
    for (let k = 0; k < 3; k++) {
      const p = i * 4 + k,
        x = a[p]!,
        y = b[p]!
      mad += Math.abs(x - y)
      sq += (x - y) ** 2
      l += x / 3
      r += y / 3
      for (const j of [i - 1, i + 1, i - w, i + w]) {
        if (j < 0 || j >= w * w || Math.abs((i % w) - (j % w)) > 1) continue
        const q = j * 4 + k,
          u = x - a[q]!,
          v = y - b[q]!
        textureA += Math.abs(u)
        textureB += Math.abs(v)
        if (!area.has(j)) {
          edges++
          grad += Math.abs(u - v)
          delta += Math.abs(x - y)
        }
      }
    }
    sumA += l
    sumB += r
    sumAA += l * l
    sumBB += r * r
    sumAB += l * r
  }
  const n = area.size,
    mse = sq / (3 * n),
    x = sumA / n,
    y = sumB / n
  const ssim =
    ((2 * x * y + 6.5025) * (2 * (sumAB / n - x * y) + 58.5225)) /
    ((x * x + y * y + 6.5025) * (sumAA / n - x * x + sumBB / n - y * y + 58.5225))
  return {
    mae: round(mad / (3 * n)),
    mse: round(mse),
    psnr: mse ? round(10 * Math.log10(65025 / mse)) : 'inf',
    ssim: round(ssim),
    boundary: round(delta / (edges || 1)),
    gradient: round(grad / (edges || 1)),
    texture: round((Math.min(textureA, textureB) + 1) / (Math.max(textureA, textureB) + 1)),
  }
}

const names = [
  'uniform',
  'ramp',
  'brick',
  'grid',
  'line',
  'diagonal',
  'grass',
  'fabric',
  'noise',
] as const
function pixel(scene: (typeof names)[number], x: number, y: number) {
  const n = (a: number, b: number) => {
    const k = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return k - Math.floor(k) - 0.5
  }
  switch (scene) {
    case 'ramp':
      return [38 + x * 1.25, 40 + x * 0.9 + y * 0.46, 125 + y * 0.75]
    case 'brick':
      return y % 9 === 0 || (x + (Math.floor(y / 9) % 2) * 9) % 18 === 0
        ? [211, 188, 167]
        : [148, 68, 46]
    case 'grid':
      return x % 9 === 0 || y % 9 === 0 ? [22, 33, 44] : [240, 240, 240]
    case 'line':
      return x === 64 || y === 64 ? [22, 33, 44] : [240, 240, 240]
    case 'diagonal':
      return Math.abs(x - y) < 2 ? [210, 202, 144] : [43, 32, 17]
    case 'grass':
      return [55, 108, 37].map(
        (v) => v + n(x, y) * 35 + n(x >> 1, y >> 2) * 31 + Math.sin(y * 0.35) * 12,
      )
    case 'fabric':
      return [132, 65, 93].map(
        (v) => v + 20 * Math.cos((x * Math.PI) / 3) + 15 * Math.sin((y * Math.PI) / 2),
      )
    case 'noise':
      return [160, 122, 120].map((v) => v + n(x, y) * 23)
    default:
      return [120, 150, 180]
  }
}
test.each(names)('Patch truth · %s', async (name) => {
  const size = { width: w, height: w },
    box = { ...size, x: 0, y: 0 },
    data = new Uint8ClampedArray(w * w * 4),
    all = new Set<number>(),
    area = new Set<number>()
  for (let i = 0; i < w * w; i++) {
    all.add(i)
    data.set([...pixel(name, i % w, Math.floor(i / w)), 255], i * 4)
  }
  const truth = data.slice()
  const selection = pixels(size, box, (x, y) => {
    const a = x - 64,
      b = y - 64
    const hole =
      name === 'ramp'
        ? a * a + b * b < 144
        : name === 'grass'
          ? Math.hypot(a, b) < 18 + 6 * Math.cos(Math.atan2(a, b) * 5)
          : name === 'grid'
            ? x < 16 && Math.abs(b) < 9
            : name === 'fabric'
              ? Math.abs(a + 6 * Math.sin(b * 0.3)) < 6 && Math.abs(b) < 16
              : name === 'diagonal'
                ? Math.abs(a) < 3 && Math.abs(b) < 16
                : Math.abs(a) <= 10 && Math.abs(b) <= 10
    if (hole) {
      area.add(y * w + x)
      data.set([0, 0, 0], 4 * (y * w + x))
    }
    return hole ? 255 : 0
  })
  const s = new Snapshot(size, () => ({ ...size, data })),
    input = prepare(s, { selection, o: { ...defaults(), auto: true, grow: 0, quality: 'hlHigh' } })
  const r = await execute(input, () => {}),
    out = data.slice(),
    clone = data.slice(),
    mean = data.slice()
  const avg = [0, 1, 2].map(
    (c) => Array.from(all).reduce((sum, i) => sum + data[4 * i + c]!, 0) / (all.size - area.size),
  )
  let outside = 0
  for (const i of all) {
    const x = i % w,
      y = Math.floor(i / w),
      j = index(r.box, x, y)
    if (r.coverage[j]) {
      if (!area.has(i)) outside++
      for (let c = 0; c < 3; c++) out[4 * i + c] = r.rgb[3 * j + c]!
    }
    if (!area.has(i)) continue
    for (let c = 0; c < 3; c++) {
      mean[i * 4 + c] = avg[c]!
      const step = name === 'grass' ? 48 : 32,
        source = i + (x < 64 ? step : -step)
      if (area.has(source)) throw Error('Damaged clone reference')
      clone[i * 4 + c] = data[4 * source + c]!
    }
  }
  const inside = measure(truth, out, area),
    full = measure(truth, out, all),
    repeat = 1 - r.usage.filter(Boolean).length / area.size
  console.log(
    'PATCHQUALITY ' +
      JSON.stringify({
        name,
        inside,
        full,
        repeat: round(repeat),
        outside,
        clone: measure(truth, clone, area).mae,
        mean: measure(truth, mean, area).mae,
      }),
  )
  expect(r.missing).toBe(0)
  expect(outside).toBe(0)
  expect(inside.mae).toBeLessThan(measure(truth, data, area).mae)
  if (['uniform', 'grid', 'brick', 'diagonal', 'fabric'].includes(name))
    expect(inside.mae).toBeLessThan(1)
  if (name === 'line') expect(inside.mae).toBeLessThan(8)
})
