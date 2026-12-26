import { hex } from '../text'
import { bytes, map, decode } from '../math'
import { harmonyFit, compare } from './interpret'
import type { Analysis } from './engine'
import type { Result } from './runner'
export const templates = [
  'Professional',
  'Minimal',
  'Cinematic',
  'Architecture',
  'Game Design',
  'Brand Guide',
  'Comparison',
  'Color Research',
] as const
export const dimensions = {
  '1920 × 1080': [1920, 1080],
  '2560 × 1440': [2560, 1440],
  '3840 × 2160': [3840, 2160],
  'A4 ↕': [2480, 3508],
  'A4 ↔': [3508, 2480],
  Custom: [1920, 1080],
} as const
export const reportOptions = {
  template: 'Professional' as (typeof templates)[number],
  title: 'Color analysis',
  notes: '',
  width: 1920,
  height: 1080,
  include: false,
  preview: true,
}
export function summary(r: Analysis, include = false) {
  return {
    ...r,
    source: include
      ? r.source
      : { type: r.source.type, region: r.source.region, page: r.source.page },
    sourceId: include ? r.sourceId : undefined,
    sourceRevision: include ? r.sourceRevision : undefined,
    harmony: harmonyFit(r.extractedColors),
    linearRGB: r.extractedColors.map((g) => map(g.color.v, decode)),
  }
}
function cell(value: string | number) {
  const s = String(value)
  return (
    '"' +
    (typeof value === 'string' && /^[\s\p{Cc}]*[=+@-]/u.test(s) ? "'" : '') +
    s.replaceAll('"', '""') +
    '"'
  )
}
export function csv(r: Analysis, title: string) {
  return (
    '\ufeff' +
    [
      [
        'Title',
        'Rank',
        'Role',
        'HEX',
        'R',
        'G',
        'B',
        'Alpha',
        'Percentage',
        'Pixels',
        'Weight',
        'Method',
        'Full pixels',
      ],
      ...r.extractedColors.map((g) => [
        title,
        g.rank,
        g.role,
        hex(g.color),
        ...bytes(g.color).slice(0, 3),
        g.color.a,
        g.percentage,
        g.pixelCount,
        g.weightedCount,
        r.analysisMethod,
        String(r.full),
      ]),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n')
  )
}
const xml = (text: string) =>
  text
    .replace(/\p{Cc}/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
export function report({ r, thumbnail }: Result, o = reportOptions, b?: Result) {
  const { width, height, template } = o
  if (
    ![width, height].every((v) => Number.isInteger(v) && v >= 320 && v <= 8192) ||
    width * height > 26000000
  )
    throw Error('size')
  const portrait = height > width,
    w = portrait ? 1000 : 1600,
    h = portrait ? 1414 : 900
  const dark = ['Cinematic', 'Game Design', 'Professional', 'Comparison'].includes(template)
  const bg = dark ? '#12171f' : '#f6f6f3',
    ink = dark ? '#f5f8ff' : '#1c2530',
    accent = [
      '#27d7ef',
      '#646d77',
      '#f5b660',
      '#846336',
      '#b59aff',
      '#2156a0',
      '#56e6ab',
      '#166596',
    ][templates.indexOf(template)]
  let s =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    '" height="' +
    height +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" style="background:' +
    bg +
    ';font-family:Arial,Malgun Gothic,sans-serif">'
  function rect(x: number, y: number, width: number, height: number, color: string) {
    s +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      width +
      '" height="' +
      height +
      '" fill="' +
      color +
      '"/>'
  }
  function text(x: number, y: number, value: string, size = 18, max = w - x - 50, fill = ink) {
    let units = 0,
      out = ''
    for (const c of value) {
      units += c.charCodeAt(0) > 126 ? 1.05 : c === ' ' ? 0.3 : 'MW@%'.includes(c) ? 0.96 : 0.68
      if (units * size > max - size) {
        out += '…'
        break
      }
      out += c
    }
    s +=
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" fill="' +
      fill +
      '">' +
      xml(out) +
      '</text>'
  }
  function strip(a: Analysis, x: number, y: number, width: number, height: number) {
    for (const g of a.extractedColors) {
      const dx = (width * g.percentage) / 100
      rect(x, y, dx, height, hex(g.color))
      x += dx
    }
  }
  function chart(x: number, y: number, width: number, label: string, hist: number[]) {
    text(x, y, label, 17, width)
    const max = Math.max(0.0001, ...hist)
    hist.forEach((p, i) => {
      const n = (p / max) * 80
      rect(x + (i * width) / hist.length, y + 94 - n, width / hist.length, n, accent!)
    })
  }
  rect(0, 0, w, h, bg)
  text(
    50,
    48,
    'BARA   /   CHROMA     +     ' + template.toUpperCase() + '     •     054',
    18,
    w - 100,
    accent,
  )
  text(50, 101, o.title, 39)
  text(
    50,
    139,
    [
      r.width + ' × ' + r.height,
      r.analysisMethod,
      r.analysisQuality,
      r.settings.sampling,
      r.sampleCount + ' samples',
      r.full ? 'Full pixels' : 'Estimated',
      r.settings.alpha,
      'sRGB8',
    ].join('    /    '),
    16,
  )
  const span = portrait ? 900 : 720,
    top = portrait ? 520 : 174,
    x = portrait ? 50 : 820
  if (o.preview && thumbnail && /^data:image\/png;base64,[\w+/=]+$/.test(thumbnail))
    s += '<image x="50" y="174" width="' + span + '" height="315" href="' + thumbnail + '"/>'
  else {
    chart(50, 210, span, 'Hue', r.fingerprint.hue)
    chart(50, 369, span, 'Chroma', r.fingerprint.chroma)
  }
  strip(r, x, top, span, 56)
  const list = r.extractedColors,
    cols = Math.max(2, Math.ceil(list.length / 12)),
    dx = span / cols,
    rows = Math.ceil(list.length / cols),
    dy = Math.min(54, 242 / Math.max(1, rows))
  list.forEach((g, i) => {
    const cx = x + (i % cols) * dx,
      cy = top + 70 + Math.floor(i / cols) * dy
    rect(cx, cy, 18, dy - 3, hex(g.color))
    const detail = dy >= 40
    const font = Math.min(18, dy * 0.68, (dx - 30) / 11)
    text(
      cx + 25,
      cy + dy * (detail ? 0.42 : 0.68),
      hex(g.color) + '   ' + g.percentage.toFixed(2) + '%',
      font,
      dx - 28,
    )
    if (detail) text(cx + 25, cy + dy * 0.82, g.role, Math.min(15, dy * 0.32), dx - 28, accent)
  })
  const y = portrait ? 876 : 540,
    bar = (w - 150) / 3
  chart(50, y, bar, 'OKLab L', r.lightnessStatistics.histogram)
  chart(75 + bar, y, bar, 'HSV S', r.saturationStatistics.histogram)
  chart(100 + 2 * bar, y, bar, 'Hue · OKLCH', r.fingerprint.hue)
  const fit = harmonyFit(r.extractedColors).slice(0, 3)
  text(
    50,
    y + 136,
    'Harmony   /   ' +
      (fit.map((f) => f.rule + ' ' + f.score.toFixed(1)).join('    ·    ') || '—') +
      '     /     RMS ' +
      r.contrastStatistics.rms.toFixed(3),
    19,
  )
  if (b && template === 'Comparison') {
    strip(b.r, 50, y + 162, w - 100, 34)
    text(
      50,
      y + 227,
      'Reference   /   Color similarity   ' + compare(r, b.r).score.toFixed(2) + '%',
      18,
    )
  } else
    text(
      50,
      y + 190,
      'Warm ' +
        (100 * r.fingerprint.warm).toFixed(1) +
        '%     Cool ' +
        (100 * r.fingerprint.cool).toFixed(1) +
        '%     Neutral ' +
        (100 * r.fingerprint.neutral).toFixed(1) +
        '%',
      18,
    )
  text(50, h - 84, o.notes, 20)
  text(
    50,
    h - 37,
    'BARA CANVAS     /     IMAGE COLOR ANALYZER     •     ' +
      new Date(r.createdAt).toISOString().slice(0, 10),
    15,
    w - 100,
    accent,
  )
  return s + '</svg>'
}
