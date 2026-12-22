import { summary } from '../adjust/histogram'
import { at, build, tile, type Mask } from '../selection/mask'
import { gray, resized, fit, mask } from '../channels/pixels'
import { size, type Image } from '../channels/png'
import { check } from '../file/project/limits'
import { plan, step, type Step } from '../modify/settings'
import { process as modify } from '../modify/pipeline'
import { settings, type Settings, presets, defaults, roman } from './model'
import { chroma, clamp, combine, evaluator, luminance, protection, zone } from './math'
export function valid(m: Image) {
  check(size(m) * 4 === m.data.length, 'invalidSize')
}
export function measure(m: Image, method: Settings['method']) {
  valid(m)
  const a = new Float32Array(m.width * m.height)
  for (let i = 0, j = 0; i < a.length; i++, j += 4)
    a[i] = luminance(m.data[j]!, m.data[j + 1]!, m.data[j + 2]!, method, m.data[j + 3])
  return a
}
export function scaled(v: Settings, scale: number) {
  return {
    ...v,
    feather: v.feather * scale,
    smooth: v.smooth * scale,
    expand: v.expand * scale,
    contract: v.contract * scale,
    shift: v.shift * scale,
  }
}
export function refine(m: Mask, v: Settings) {
  const list: Step[] = []
  if (v.smooth) list.push(step('moSmooth', { r: v.smooth }))
  if (v.expand) list.push(step('moExpand', { r: v.expand }))
  if (v.contract) list.push(step('moContract', { r: v.contract }))
  if (v.shift) list.push(step('moShift', { shift: v.shift }))
  if (v.feather) list.push(step('moFeather', { r: v.feather }))
  if (!list.length || !m.count) return m
  check(m.width * m.height <= 4096 ** 2 || !list.some((s) => s.op !== 'moFeather'), 'tooLarge')
  return modify(m, plan(list)).mask
}
export function generate(im: Image, v: Settings, space?: Mask, lum?: Float32Array) {
  valid(im)
  settings.parse(v)
  const { data: d, width: w, height: h } = im
  check(
    (!space || (space.width === w && space.height === h)) && (!lum || lum.length === w * h),
    'invalidSize',
  )
  check(v.spatial === 'none' || space, 'chMissing')
  const read = evaluator(v),
    color = chroma(v)
  const spatial = !!(v.smooth || v.feather || v.expand || v.contract || v.shift)
  const weighted = v.protectHigh || v.protectLow
  function restrict(y: number, p: number, x: number, t: number) {
    const i = p * 4
    if (weighted) y *= protection(v, t, d[i]!, d[i + 1]!, d[i + 2]!)
    if (space) y *= at(space, x, Math.floor(p / w)) / 255
    if (!v.data && v.method !== 'alpha') y *= d[i + 3]! / 255
    return Math.round(255 * clamp(y))
  }
  const level = (p: number) =>
    lum?.[p] ??
    Math.fround(luminance(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!, v.method, d[p * 4 + 3]))
  const result = build(im, 0, (_, x, y, a, b) =>
    tile(x, y, a, b, (u, r) => {
      const p = r * w + u,
        i = p * 4,
        t = level(p)
      let n = read(t)
      if (v.color !== 'none') n = combine(n, color(d[i]!, d[i + 1]!, d[i + 2]!), v.colorOp)
      return spatial ? Math.round(n * 255) : restrict(n, p, u, t)
    }),
  )
  if (!spatial) return result
  const m = refine(result, v)
  return build(im, 0, (_, x, y, a, b) =>
    tile(x, y, a, b, (u, r) => restrict(at(m, u, r) / 255, r * w + u, u, level(r * w + u))),
  )
}
export function analyze(im: Image, m: Mask, v: Settings, lum?: Float32Array) {
  const bins = new Float64Array(256),
    selected = new Float64Array(256),
    distribution = new Float64Array(256),
    zones = new Float64Array(11)
  let total = 0,
    coverage = 0
  for (let p = 0, i = 0; p < im.width * im.height; p++, i += 4) {
    const d = im.data,
      q = v.data || v.method === 'alpha' ? 1 : d[i + 3]! / 255
    if (!q) continue
    const x = lum?.[p] ?? luminance(d[i]!, d[i + 1]!, d[i + 2]!, v.method, d[i + 3])
    const strength = at(m, p % im.width, Math.floor(p / im.width)),
      j = Math.round(x * 255)
    bins[j]! += q
    selected[j]! += strength / 255
    distribution[strength]! += q
    const k = Math.floor(x * 10)
    zones[k]! += q * zone(x, k)
    if (k < 10) zones[k + 1]! += q * zone(x, k + 1)
    total += q
    coverage += strength / 255
  }
  return {
    bins,
    selected,
    distribution,
    zones,
    total,
    coverage,
    ratio: total ? coverage / total : 0,
    stats: summary(bins),
    weighted: summary(selected),
  }
}
export function sample(im: Image, x: number, y: number, radius: number, v: Settings) {
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    n = 0,
    count = 0
  for (let j = Math.max(0, y - radius); j <= Math.min(im.height - 1, y + radius); j++)
    for (let i = Math.max(0, x - radius); i <= Math.min(im.width - 1, x + radius); i++) {
      const p = (j * im.width + i) * 4,
        d = im.data,
        weight = v.data || v.method === 'alpha' ? 1 : d[p + 3]! / 255
      r += d[p]! * weight
      g += d[p + 1]! * weight
      b += d[p + 2]! * weight
      a += d[p + 3]!
      n += weight
      count++
    }
  r = Math.round(r / (n || 1))
  g = Math.round(g / (n || 1))
  b = Math.round(b / (n || 1))
  const alpha = Math.round(a / (count || 1))
  const l = luminance(r, g, b, v.method, alpha)
  return { r, g, b, alpha, l, zone: Math.round(l * 10), valid: n > 0 }
}
export const views = [
  'original',
  'maskOnly',
  'redOverlay',
  'overlay',
  'onBlack',
  'onWhite',
  'selected',
  'unselected',
  'falseColor',
  'zones',
] as const
const palette = [
  [80, 38, 165],
  [53, 64, 218],
  [22, 141, 250],
  [0, 188, 205],
  [31, 167, 107],
  [122, 195, 82],
  [201, 212, 69],
  [250, 218, 56],
  [255, 149, 21],
  [249, 82, 19],
  [234, 26, 65],
]
export const legend = palette.map((c) => 'rgb(' + c.join(',') + ')')
export const falseIndex = (l: number, z: boolean) =>
  z ? Math.round(l * 10) : [0, 1, 3, 5, 7, 8, 10][Math.min(6, Math.floor(l * 7))]!
export const warning = (r: number, g: number, b: number, t: number, individual: boolean) => [
  (individual ? Math.min(r, g, b) : Math.max(r, g, b)) <= t,
  (individual ? Math.max(r, g, b) : Math.min(r, g, b)) >= 255 - t,
]
export const style = {
  mode: 'maskOnly' as (typeof views)[number],
  tint: '#00c8ff',
  opacity: 0.55,
  invert: false,
  low: false,
  high: false,
  rgb: true,
  threshold: 0,
  alert: 0.85,
  split: 0,
}
export function display(im: Image, m: Mask, v: Settings, opt: typeof style) {
  const { data: d, width: w } = im,
    out = d.slice(),
    colors = [1, 3, 5].map((k) => parseInt(opt.tint.slice(k, k + 2), 16)),
    mode = opt.mode
  for (let p = 0, i = 0; i < d.length; p++, i += 4) {
    const x = p % w,
      y = Math.floor(p / w)
    if (x < w * opt.split) continue
    let a = at(m, x, y) / 255
    if (opt.invert) a = 1 - a
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!
    if (mode === 'maskOnly') {
      out[i] = out[i + 1] = out[i + 2] = Math.round(a * 255)
      out[i + 3] = 255
    } else if (mode === 'falseColor' || mode === 'zones') {
      out.set(palette[falseIndex(luminance(r, g, b, v.method, d[i + 3]), mode === 'zones')]!, i)
    } else if (mode === 'redOverlay' || mode === 'overlay') {
      for (let k = 0; k < 3; k++)
        out[i + k] = Math.round(
          d[i + k]! * (1 - a * opt.opacity) +
            (mode === 'overlay' ? colors[k]! : k === 0 ? 255 : 0) * a * opt.opacity,
        )
    } else if (mode === 'onBlack' || mode === 'onWhite') {
      const t = v.data || v.method === 'alpha' ? (a * d[i + 3]!) / 255 : a
      for (let k = 0; k < 3; k++)
        out[i + k] = Math.round(d[i + k]! * t + (mode === 'onWhite' ? 255 : 0) * (1 - t))
      out[i + 3] = 255
    } else if (mode === 'selected' || mode === 'unselected')
      out[i + 3] = Math.round((mode === 'selected' ? a : 1 - a) * 255)
    if ((opt.low || opt.high) && d[i + 3]) {
      const [low, high] = warning(r, g, b, opt.threshold, opt.rgb)
      if ((opt.low && low) || (opt.high && high)) {
        const color =
          opt.low && low && opt.high && high
            ? [255, 0, 255]
            : opt.high && high
              ? [255, 0, 0]
              : [0, 70, 255]
        for (let k = 0; k < 3; k++)
          out[i + k] = Math.round(out[i + k]! * (1 - opt.alert) + color[k]! * opt.alert)
      }
    }
  }
  return { ...im, data: out }
}
export const miniatures = (image: Image, v: Settings) => {
  const im = resized(image, fit(image, 72))
  const basic = { ...defaults(), method: v.method, data: v.data, center: v.center }
  const lum = measure(im, v.method)
  return [
    ...presets.slice(0, 18).map((q) => ({ ...basic, type: q.value.type, level: q.value.level })),
    ...roman.map((_, i) => ({ ...basic, type: 'zone' as const, zones: [i] })),
  ].map((q) => gray(generate(im, q, undefined, lum)))
}
export function preview(image: Image, v: Settings, space?: Mask, max = 840, exact = false) {
  const s = fit(image, max),
    im = s.width === image.width && s.height === image.height ? image : resized(image, s)
  const mini = im !== image
  const input = exact ? image : im
  const q = exact
    ? v
    : scaled(v, Math.max(im.width, im.height) / Math.max(image.width, image.height))
  const lum = measure(input, q.method)
  const result = generate(input, q, space && mini && !exact ? mask(resized(space, s)) : space, lum)
  return {
    image: im,
    pixels: exact && mini ? mask(resized(result, s)) : result,
    analysis: analyze(input, result, q, lum),
    thumbs: miniatures(im, v),
    sampled: mini && !exact,
  }
}
export function batch(image: Image, v: Settings, indices: number[], space?: Mask) {
  check(
    indices.length > 0 && indices.length <= 18 && size(image) * indices.length <= 192 * 1024 ** 2,
    'tooLarge',
  )
  const lum = measure(image, v.method)
  return indices.map((i) => {
    const p = presets[i]!
    return generate(image, { ...v, type: p.value.type, level: p.value.level }, space, lum)
  })
}
