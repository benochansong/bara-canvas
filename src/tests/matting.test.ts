import { expect, test } from 'vitest'
import { linear } from '../engines/color/space'
import { gamma, projection } from '../engines/matting/sampling'
import { solve, colorizer } from '../engines/matting/solve'
import { unit, u8, type Input } from '../engines/matting/features'
import {
  base,
  preset,
  normalize,
  profiles,
  readPreset,
  type Profile,
} from '../engines/matting/settings'
import { maps } from '../engines/refine/analysis'
import { paint } from '../engines/refine/brush'
import {
  defaults,
  brushDefaults,
  mark,
  type Frame,
  type Job,
  type Tool,
} from '../engines/refine/model'
import { alpha, createEngine } from '../engines/refine/engine'
import { build, at, pixels } from '../engines/selection/mask'
import { readPlane } from '../engines/selection/filters'
const modes: Profile[] = [
  'mtHair',
  'mtHair',
  'mtHair',
  'mtFur',
  'mtPortrait',
  'mtGlass',
  'mtFine',
  'mtGame',
  'mtArchitecture',
  'mtFine',
  'mtGeneral',
]
function fixture(kind: number, w = 144, h = 88) {
  const n = w * h,
    data = new Uint8ClampedArray(4 * n),
    empty = () => new Uint8Array(n),
    prior = empty(),
    truth = new Float32Array(n),
    fore = new Uint8Array(n * 3),
    back = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w),
      u = x - w / 2
    let a = Number(u < 0),
      m = a
    if (kind < 4) {
      const k = kind === 3 ? 4 : 11,
        path = (y + 4 * Math.sin(u / 6 + y * 0.03) + h) % k
      if (u >= 0 && u < 14) a = unit(1.65 - Math.abs(path - k / 2)) * (1 - u / 16)
      if (kind === 2 && y % 8 === 4 && u >= 0 && u < 18) a = 0.65
    } else if (kind === 4) a = unit(0.55 - u / 6)
    else if (kind === 5) {
      a = unit(0.55 - u / 24)
      if (Math.abs(u) < 10 && y % 6 < 2 && x % 4 === 1) a = 0
      m = unit(0.5 - u / 12)
    } else if (kind === 6) {
      if (u >= 0 && u < 8 && y % 9 < 3) a = 1
      if (u < 0 && u >= -3 && y % 5 === 1) a = 0
    } else if (kind === 7) {
      if (u >= 0 && u <= 10 && y % 14 < 2) a = 0.42
    } else if (kind === 8) {
      if (u === 1 || u === 2 || (u === 3 && y % 12 === 0)) a = 1
      if (u === -2 && y % 7 < 5) a = 0
    } else if (kind === 9) {
      if ((u === 1 || u === 2) && y % 8 < 7) a = 0.9
    } else if (kind === 10) a = unit(0.5 - u / 4)
    else if (kind === 11) {
      const r = Math.hypot(u, y - h / 2)
      a = unit(0.5 + (29 - r) / 7)
      m = Number(r < 29)
    }
    const f =
      kind === 1
        ? [249, 237, 211]
        : kind === 4
          ? [192, 78, 44]
          : kind === 9
            ? [236, 180, 69]
            : kind === 10
              ? [123, 121, 119]
              : [26, 42, 60]
    const b =
      kind === 1
        ? [20, 18, 28]
        : kind === 4
          ? [12, 213, 29]
          : kind === 10
            ? [125, 121, 120]
            : kind === 6
              ? y < h / 2
                ? [146, 197, 248]
                : [242, 207, 159]
              : [230, 237, 245]
    truth[i] = a
    prior[i] = u8(m)
    for (let c = 0; c < 3; c++) {
      fore[3 * i + c] = f[c]!
      back[3 * i + c] = b[c]!
      data[i * 4 + c] = gamma(linear(f[c]!) * a + linear(b[c]!) * (1 - a))
    }
    data[4 * i + 3] = 255
  }
  const input: Input = {
    src: { width: w, height: h, data },
    prior,
    fg: empty(),
    bg: empty(),
    unknown: empty(),
    protect: empty(),
  }
  return { input, truth, fore, back }
}
function quality(kind: number) {
  const { input: p, truth, fore, back } = fixture(kind),
    mode = modes[kind] ?? 'mtGlass'
  const s = {
    ...preset(mode),
    quality: 'mtHigh' as const,
    color: 100,
    spill: true,
    highlights: false,
    shadows: false,
    skin: false,
    original: false,
  }
  const result = solve(p, s),
    correct = colorizer(p, result, s),
    data = p.src.data.slice()
  const previous = maps(p.src, p.prior, { ...defaults, radius: s.radius }, p.fg, p.bg)
  let mixed = 0
  for (let i = 0; i < truth.length; i++) {
    correct(i, data, 4 * i)
    const value = result.alpha[i]!
    if (!Number.isFinite(value) || value < 0 || value > 1) throw Error('invalid alpha')
    if (result.t.labels[i] !== 128 && value !== result.t.labels[i]! / 255)
      throw Error('known area changed')
    if (value > 0 && value < 1) mixed++
  }
  function score(part: boolean) {
    let sad = 0,
      mse = 0,
      ge = 0,
      before = 0,
      after = 0,
      old = 0,
      n = 0
    for (let i = 0; i < truth.length; i++) {
      if (part && result.t.labels[i] !== 128) continue
      const a = result.alpha[i]!,
        delta = a - truth[i]!
      sad += Math.abs(delta)
      mse += delta * delta
      n++
      old += Math.abs(previous.estimate[i]! / 255 - truth[i]!)
      const w = p.src.width
      ge += Math.hypot(
        i % w ? delta - (result.alpha[i - 1]! - truth[i - 1]!) : 0,
        i >= w ? delta - (result.alpha[i - w]! - truth[i - w]!) : 0,
      )
      for (let c = 0; c < 3; c++) {
        const b = linear(back[i * 3 + c]!),
          f = linear(fore[i * 3 + c]!),
          target = truth[i]! * f + (1 - truth[i]!) * b
        const measure = (color: number) => Math.abs(a * linear(color) + (1 - a) * b - target) / 3
        before += measure(p.src.data[4 * i + c]!)
        after += measure(data[4 * i + c]!)
      }
    }
    return [n, sad / n, mse / n, sad, ge / n, before / n, after / n, old / n].map(
      (v) => +v.toFixed(6),
    )
  }
  return { kind, mixed, full: score(false), unknown: score(true) }
}
test('matting metrics for twelve linear-light composites', () => {
  const rows = Array.from({ length: 12 }, (_, i) => quality(i))
  console.log('QUALITY29 ' + JSON.stringify(rows))
  expect(rows[5]!.mixed).toBeGreaterThan(500)
  expect(rows[4]!.unknown[6]!).toBeLessThan(rows[4]!.unknown[5]!)
  expect(rows[0]!.unknown[1]!).toBeLessThan(0.2)
  expect(rows[10]!.unknown[1]!).toBeGreaterThan(0)
}, 30000)
test('linear projection, gamma round trip and existing source opacity', () => {
  for (let i = 0; i < 256; i++) expect(gamma(linear(i))).toBe(i)
  const a = new Uint8ClampedArray([188, 188, 188, 255, 255, 255, 255, 255, 0, 0, 0, 255])
  expect(projection(a, 0, 1, 2).a).toBeCloseTo(0.5, 2)
  expect(projection(a, 0, 1, 1).a).toBe(0)
  expect(alpha(128, 128, true)).toBe(128)
  expect(alpha(128, 128, false)).toBe(64)
})
test('identical colors and unavailable foreground retain the prior, hints override classification', () => {
  const { input: p } = fixture(5)
  p.src.data.fill(155)
  const middle = 72
  p.fg[middle] = 255
  p.bg[middle + 1] = 255
  p.unknown[0] = 255
  p.protect[middle + 2] = 255
  const r = solve(p, base)
  expect(r.alpha[middle]).toBe(1)
  expect(r.alpha[middle + 1]).toBe(0)
  expect(r.t.labels[0]).toBe(128)
  expect(r.confidence[72 + 144]).toBe(0)
  expect(r.alpha[middle + 2]).toBeCloseTo(p.prior[middle + 2]! / 255)
  p.src.data.fill(0)
  p.prior.fill(0)
  p.fg.fill(0)
  expect(solve(p, base).alpha.every((v) => !v)).toBe(true)
  p.src.data.fill(255)
  p.prior.fill(255)
  p.bg.fill(0)
  expect(solve(p, base).alpha.every((v) => v === 1)).toBe(true)
})
test('matting presets persist bounded controls and reject missing fields', () => {
  for (const name of profiles)
    expect(readPreset(JSON.stringify(preset(name)))).toEqual(preset(name))
  expect(normalize({ min: 33, max: 5 }).max).toBe(33)
  expect(normalize({ min: 33, max: 5 }, 'max').min).toBe(5)
  expect(() => readPreset('{}')).toThrow()
})
test('last explicit hint wins and a brush footprint localizes matting', () => {
  const m = build({ width: 128, height: 64 })
  let f: Frame = { working: m, fg: m, bg: m, settings: defaults }
  const pen = (tool: Tool) =>
    (f = paint(f, { tool, brush: brushDefaults, points: [mark({ x: 55, y: 16 })] }))
  pen('mtBackPen')
  pen('mtFrontPen')
  expect(at(f.fg, 55, 16)).toBe(255)
  expect(f.bg.count).toBe(0)
  pen('mtUnknownPen')
  expect(f.fg.count).toBe(0)
  expect(f.unknown!.count).toBeGreaterThan(0)
  pen('mtDetailPen')
  expect(f.unknown!.count).toBe(0)
  expect(f.detail!.count).toBeGreaterThan(0)
  pen('mtErasePen')
  expect(f.detail!.count).toBe(0)
  pen('mtHairPen')
  expect(at(f.zone!, 2, 2)).toBe(0)
  expect(at(f.zone!, 55, 16)).toBe(255)
})

test('overlapping tile margins agree with full precision on a seam and an original-size re-run', async () => {
  const w = 512,
    h = 64,
    { input: p } = fixture(4, w, h)
  const s = { ...preset('mtHair'), quality: 'mtHigh' as const }
  const m = pixels(p.src, { x: 0, y: 0, width: w, height: h }, (x, y) => p.prior[y * w + x]!)
  const empty = build(m)
  const job: Job = {
    documentId: 'doc',
    taskId: 1,
    priority: 'preview',
    sessionId: 'session',
    revision: 5,
    sourceRevision: '1',
    processingRegion: m.box,
    diagnostic: 'smOff',
    finalAlpha: false,
    frame: { working: m, fg: empty, bg: empty, settings: defaults, mat: s },
  }
  const engine = createEngine()
  const run = (q: Job, signal = new AbortController().signal) =>
    engine(
      q,
      async (b) => {
        const data = new Uint8ClampedArray(b.width * b.height * 4)
        for (let y = 0; y < b.height; y++) {
          const j = ((y + b.y) * w + b.x) * 4
          data.set(p.src.data.subarray(j, j + b.width * 4), y * b.width * 4)
        }
        return { ...b, data }
      },
      () => {},
      signal,
    )
  const a = (await run(job)).result!
  expect(a.evidence!.stats.tiles).toBe(2)
  const result = solve(p, s)
  const raw = readPlane(a.mask, 0, 0, w, h)
  expect(raw.every((v, i) => v === u8(result.alpha[i]!))).toBe(true)
  const b = (await run(job)).result!
  expect(b.evidence!.stats.cached).toBe(2)
  expect(readPlane(b.mask, 0, 0, w, h).every((v, i) => v === raw[i])).toBe(true)
  const zone = pixels(m, { x: 238, y: 5, width: 35, height: 20 }, (x, y) =>
    x >= 238 && x < 273 && y >= 5 && y < 25 ? 255 : 0,
  )
  const local = (await run({ ...job, frame: { ...job.frame, zone } })).result!
  expect(at(local.mask, 256, 40)).toBe(at(m, 256, 40))
  expect(at(local.mask, 256, 15)).toBe(at(a.mask, 256, 15))
  const controller = new AbortController()
  controller.abort()
  await expect(run(job, controller.signal)).rejects.toThrow()
})

test('protected detail survives global feather and uncertain-only updates retain the other pixels', async () => {
  const { input: p } = fixture(4)
  const { width, height } = p.src
  const region = { x: 0, y: 0, width, height }
  const m = pixels(p.src, region, (x, y) => p.prior[y * width + x]!)
  const empty = build(m),
    detail = pixels(p.src, region, (x, y) => (x === 72 && y === 30 ? 255 : 0))
  const q: Job = {
    documentId: 'test',
    taskId: 1,
    priority: 'preview',
    sessionId: 'session',
    revision: 1,
    sourceRevision: 'rev',
    processingRegion: region,
    diagnostic: 'smOff',
    finalAlpha: false,
    frame: { working: m, fg: empty, bg: empty, settings: defaults, mat: preset('mtHair') },
  }
  const engine = createEngine()
  const run = async (f: Frame) =>
    (
      await engine(
        { ...q, frame: f },
        async () => p.src,
        () => {},
        new AbortController().signal,
      )
    ).result!
  const initial = await run(q.frame)
  const protectedResult = await run({ ...q.frame, detail, settings: { ...defaults, feather: 4 } })
  expect(at(protectedResult.mask, 72, 30)).toBe(0)
  expect(at(protectedResult.mask, 72, 40)).toBeGreaterThan(0)
  for (const key of ['zone', 'focus']) {
    const local = await run({
      ...q.frame,
      [key]: detail,
      baseline: initial,
      mat: { ...preset('mtHair'), opacity: -70 },
    })
    expect(at(local.mask, 72, 30)).toBeLessThan(at(initial.mask, 72, 30))
    expect(at(local.mask, 72, 40)).toBe(at(initial.mask, 72, 40))
  }
})
