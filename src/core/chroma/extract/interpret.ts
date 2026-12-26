import { coords, clamp, type Color } from '../math'
import { angular, init, rules } from '../harmony/model'
import { degree, offsets } from '../harmony/rules'
import { palette, swatch, strings, visible, type Palette } from '../palette/model'
import { cluster, squared, entry, type Extracted } from './cluster'
import { emptyFilters, type Settings } from './settings'
import type { Analysis } from './engine'
export const distance = (a: Color, b: Color) =>
  Math.sqrt(squared(coords(a, 'oklab'), coords(b, 'oklab')))
export function generate(r: Analysis, o = emptyFilters) {
  const result: Extracted[] = []
  for (const item of r.extractedColors) {
    const { color } = item,
      [l, c] = coords(color, 'oklch')
    if (
      (o.white && l > 0.965 && c < 0.04) ||
      (o.black && l < 0.12) ||
      (o.gray && c < 0.023) ||
      (o.muted && c < 0.08) ||
      (o.transparent && color.a < 0.999) ||
      (o.background && distance(r.background ?? r.extractedColors[0]!.color, color) < 0.035)
    )
      continue
    const prev = o.merge && result.find((p) => distance(color, p.color) <= o.merge)
    if (prev) {
      prev.percentage += item.percentage
      prev.weightedCount += item.weightedCount
      prev.pixelCount += item.pixelCount
    } else result.push({ ...item })
  }
  const base = result[0]?.color
  const score = (p: Extracted) => {
    const [l, c, h] = coords(p.color, 'oklch'),
      [, , start] = coords(base ?? p.color, 'oklch')
    switch (o.kind) {
      case 'Vibrant':
        return c
      case 'Muted':
        return -c
      case 'Dark':
        return -l
      case 'Light':
        return l
      case 'Monochrome':
        return -Math.abs(angular(start, h))
      case 'Pastel':
        return -Math.abs(l - 0.84) - Math.abs(c - 0.08)
      case 'High Contrast':
        return Math.abs(l - 0.5)
      case 'Balanced':
        return Math.sqrt(p.percentage) * (1 + 3 * c)
      case 'Accent':
        return c * distance(base ?? p.color, p.color)
      default:
        return p.percentage
    }
  }
  const items = result
    .filter((g) => g.percentage >= o.min)
    .sort((a, b) => score(b) - score(a))
    .slice(0, o.limit)
  const total = items.reduce((s, g) => s + g.percentage, 0)
  return { items, total, other: Math.max(0, 100 - total) }
}
export function percentages(list: number[]) {
  const total = list.reduce((s, n) => s + n, 0)
  let sum = 0
  return list.map((n) => {
    const last = sum
    sum += n
    return total
      ? (Math.round((10000 * sum) / total) - Math.round((10000 * last) / total)) / 100
      : 0
  })
}
export function toPalette(
  r: Analysis,
  items: Extracted[] = r.extractedColors,
  name = 'Image colors',
  tags = '',
  source = false,
) {
  const rows = items.map((g) => ({
    ...swatch(g.color, g.name, g.role),
    weight: g.percentage,
    tags: g.tags,
    description:
      '#' +
      g.rank +
      ' · ' +
      r.analysisMethod +
      ' · ' +
      g.percentage +
      '% · ' +
      (g.metadata.pixel ? 'pixel' : 'center'),
  }))
  return {
    ...palette(name.trim() || 'Image colors', 'user', rows),
    tags: strings(tags),
    source: 'Image Color Analyzer',
    brand: r.settings.preset === 'Brand',
    category: r.settings.preset,
    metadata: {
      method: r.analysisMethod,
      quality: r.analysisQuality,
      ...(source ? { image: r.source.name } : {}),
    },
  }
}
export function harmonyFit(rows: Extracted[], custom = [0, 45, 135]) {
  const parts = rows
    .map((g) => {
      const [, c, h] = coords(g.color, 'oklch')
      return { h, c, w: g.percentage * c }
    })
    .filter((p) => p.c >= 0.023)
  if (!parts.length) return []
  const weight = parts.reduce((s, p) => s + p.w, 0)
  const min = (angle: number, values: number[]) =>
    Math.min(...values.map((v) => Math.abs(angular(v, angle))))
  const hues = parts.map((p) => p.h)
  return rules
    .filter((rule) => !['tints', 'shades', 'tones', 'compound'].includes(rule))
    .map((rule) => {
      const targets =
        rule === 'custom'
          ? custom
          : offsets({ ...init(), rule, angle: degree(rule) }, rule === 'mono' ? 1 : 3)
      let error = 180
      for (const h of hues)
        for (const base of targets) {
          const pattern = targets.map((v) => h + v - base)
          const input = parts.reduce((s, p) => s + p.w * min(p.h, pattern), 0) / weight
          const gaps = pattern.reduce((s, v) => s + min(v, hues), 0) / pattern.length
          error = Math.min(error, 0.65 * input + 0.35 * gaps)
        }
      return { rule, score: 100 * clamp(1 - error / 90) }
    })
    .sort((a, b) => b.score - a.score)
}
type Mass = Analysis['fingerprint']['palette']
export function masses(p: Palette): Mass {
  const list = visible(p).slice(0, 64),
    total = list.reduce((s, g) => s + g.weight, 0)
  return list.map((g) => ({ color: g.color, mass: total ? g.weight / total : 1 / list.length }))
}
export function transport(a: Mass, b: Mass) {
  if (!a.length || !b.length) return 1
  const x = a.map((p) => p.mass),
    y = b.map((p) => p.mass)
  const pairs = a
    .flatMap((p, i) => b.map((q, j) => ({ i, j, d: distance(p.color, q.color) })))
    .sort((p, q) => p.d - q.d)
  let cost = 0
  for (const { i, j, d } of pairs) {
    const mass = Math.min(x[i]!, y[j]!)
    cost += mass * d
    x[i] = x[i]! - mass
    y[j] = y[j]! - mass
  }
  return clamp(cost)
}
const rebin = (h: number[]) => {
  const out: number[] = Array(36).fill(0)
  h.forEach((x, i) => {
    const lo = (i * 36) / h.length,
      hi = ((i + 1) * 36) / h.length
    for (let j = Math.floor(lo); j < hi; j++)
      out[j] = out[j]! + (x * (Math.min(j + 1, hi) - Math.max(j, lo))) / (hi - lo)
  })
  return out
}
export function compare(a: Analysis, b: Analysis) {
  const x = a.fingerprint,
    y = b.fingerprint,
    z = rebin(y.hue)
  const hue =
    (rebin(x.hue).reduce((s, v, i) => s + Math.abs(v - z[i]!), 0) +
      Math.abs(x.neutral - y.neutral)) /
    2
  const palette = transport(x.palette, y.palette),
    light = Math.abs(x.mean - y.mean),
    saturation = Math.abs(x.saturation - y.saturation),
    diversity = Math.abs(x.diversity - y.diversity)
  const contrast = Math.abs(x.contrast.rms - y.contrast.rms)
  const grid = (r: Analysis, i: number) => {
    const n = r.settings.grid
    return r.fingerprint.spatial[
      Math.floor(((i % 12) * n) / 12) + n * Math.floor((Math.floor(i / 12) * n) / 12)
    ]!.color
  }
  let spatial = 0
  for (let i = 0; i < 144; i++) {
    const p = grid(a, i),
      q = grid(b, i)
    spatial += (p && q ? distance(p, q) : p === q ? 0 : 1) / 144
  }
  const score =
    !x.palette.length || !y.palette.length
      ? 0
      : 100 *
        clamp(
          1 -
            (0.45 * palette +
              0.15 * hue +
              0.1 * (light + saturation + spatial) +
              0.05 * (diversity + contrast)),
        )
  return { score, palette, hue, light, saturation, diversity, contrast, spatial }
}
export function combined(
  rows: Analysis[],
  mode: 'Equal' | 'Pixels' | 'Custom',
  weights: Record<string, number>,
  o: Settings,
) {
  const list = rows
    .flatMap((r) =>
      r.extractedColors.map((p) =>
        entry(
          p.color,
          (p.percentage / 100) *
            (mode === 'Equal' ? 1 : mode === 'Pixels' ? r.width * r.height : (weights[r.id] ?? 1)),
          p.pixelCount,
        ),
      ),
    )
    .filter((g) => g.w > 0)
  return cluster(list, { ...o, pixel: false }).colors
}
