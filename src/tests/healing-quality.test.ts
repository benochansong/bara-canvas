import { expect, test } from 'vitest'
import { processRegion } from '../engines/healing/engine'
import { defaults, offset, preset, type Region, type Task } from '../engines/healing/model'
const w = 128,
  mid = 64
const names = ['uniform', 'ramp', 'brick', 'skin', 'scratch', 'edge', 'fabric', 'grass'] as const
type Scene = (typeof names)[number]
const noise = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n) - 0.5
}
function pixel(scene: Scene, x: number, y: number) {
  const n = noise(x, y)
  switch (scene) {
    case 'ramp':
      return [38 + x * 1.25, 40 + x * 0.9 + y * 0.46, 125 + y * 0.75]
    case 'brick':
      return y % 9 === 0 || (x + (Math.floor(y / 9) % 2) * 9) % 18 === 0
        ? [211, 188, 167]
        : [148, 68, 46]
    case 'skin':
      return [166 + x * 0.45 + n * 13, 109 + x * 0.4 + n * 14, 90 + x * 0.3 + n * 12]
    case 'scratch':
      return [100 + x * 0.4, 120 + x * 0.4, 130 + x * 0.4].map((v) => (y === 65 ? v - 60 : v))
    case 'edge':
      return x < 65 ? [32, 89, 123] : [228, 200, 93]
    case 'fabric':
      return [132, 65, 93].map(
        (v) => v + 20 * Math.cos((x * Math.PI) / 3) + 15 * Math.sin((y * Math.PI) / 2),
      )
    case 'grass':
      return [55, 108, 37].map(
        (v) => v + n * 35 + noise(x >> 1, y >> 2) * 31 + Math.sin(y * 0.35) * 12,
      )
    default:
      return [100, 150, 200]
  }
}
function scene(name: Scene) {
  const scratch = name === 'scratch',
    data = new Uint8ClampedArray(4 * w * w)
  const box = { x: 42, y: 42, width: 45, height: 45 },
    mask = new Float32Array(45 * 45)
  for (let i = 0; i < w * w; i++) data.set([...pixel(name, i % w, Math.floor(i / w)), 255], i * 4)
  const truth = data.slice(),
    task: Task =
      name === 'skin'
        ? 'hlSkin'
        : name === 'uniform'
          ? 'hlDust'
          : scratch
            ? 'hlScratch'
            : name === 'grass'
              ? 'hlObject'
              : 'hlStandard'
  const region: Region = {
    box,
    mask,
    settings: { ...defaults(), ...preset(task), quality: 'hlHigh' },
    field: { x: 0, y: 0, width: w, height: w, data },
    search: 48,
  }
  for (let i = 0; i < mask.length; i++) {
    const j = offset(region, i, region.field),
      x = (j % w) - mid,
      y = Math.floor(j / w) - mid
    if (scratch ? Math.abs(x) <= 1 && Math.abs(y) <= 15 : x * x + y * y <= 64) mask[i] = 1
    const bad = scratch
      ? x === 0 && Math.abs(y) <= 14
      : name === 'brick' || name === 'grass'
        ? Math.abs(x) <= 4 && Math.abs(y) <= 4
        : x * x + y * y <= (name === 'uniform' ? 1 : 20)
    if (bad)
      data.set(
        name === 'skin'
          ? [112, 50, 53]
          : name === 'ramp' || scratch || name === 'fabric'
            ? [255, 255, 255]
            : [0, 0, 0],
        j * 4,
      )
  }
  return { truth, region }
}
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
test.each(names)('Ground truth %s · compare RGB with a clone and 5×5 mean', (name) => {
  const { region: r, truth } = scene(name),
    { mask, field } = r
  const job = processRegion(r)
  let step = job.next()
  while (!step.done) step = job.next()
  const result = step.value.repairs[0]!,
    { dx, dy } = result.candidate
  const out = field.data.slice(),
    copy = out.slice(),
    blur = out.slice()
  const area = new Set<number>(),
    all = new Set(Array.from({ length: w * w }, (_, i) => i))
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      const j = offset(r, i, field)
      area.add(j)
      for (let k = 0; k < 3; k++) {
        const p = j * 4 + k
        out[p] =
          field.data[p]! * (1 - result.coverage[i]!) + result.coverage[i]! * result.rgb[i * 3 + k]!
        copy[p] = field.data[p + 4 * (dy * w + dx)]!
        let sum = 0
        for (let v = -2; v <= 2; v++)
          for (let u = -2; u <= 2; u++) sum += field.data[p + 4 * (v * w + u)]!
        blur[p] = sum / 25
      }
    }
  const inside = measure(truth, out, area),
    original = measure(truth, field.data, area),
    outside = out.reduce((n, x, i) => n + Number(!area.has(i >> 2) && field.data[i] !== x), 0)
  console.log(
    'QUALITY36 ' +
      JSON.stringify({
        name,
        original: original.mae,
        inside,
        whole: measure(truth, out, all),
        copy: measure(truth, copy, area).mae,
        blur: measure(truth, blur, area).mae,
        outside,
        iterations: result.iterations,
        fallback: result.fallback,
        dx,
        dy,
      }),
  )
  expect(outside).toBe(0)
  expect(inside.mae).toBeLessThan(original.mae)
  if (['uniform', 'brick', 'fabric'].includes(name)) expect(inside.mae).toBe(0)
  if (name === 'edge') expect(inside.mae).toBeLessThan(5)
  if (name === 'ramp') expect(inside.mae).toBeLessThan(2)
})
