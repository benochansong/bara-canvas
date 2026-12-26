import { channels, type Look, type Plot } from '../../core/chroma/scopes/model'
import type { Summary } from '../../core/chroma/scopes/job'
import { distance } from '../../core/chroma/mix'
import { rgb, roi } from '../../core/chroma/scopes/engine'
import { canvasFor } from './Monitor'
import { draw, fmt } from './chart'
export const templates = [
  'Professional',
  'Cinematic',
  'LUT',
  'Compare',
  'Exposure',
  'Gamut',
  'Product',
  'Game',
] as const
export const types = ['PNG', 'SVG', 'JSON', 'CSV'] as const
export function download(name: string, b: Blob | string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    typeof b === 'string' ? new Blob([b], { type: 'text/plain;charset=utf-8' }) : b,
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function delta(a: Summary, b: Summary) {
  const next = b.result,
    prev = a.result
  if (next.settingsRevision !== prev.settingsRevision) return
  const dif = (key: keyof typeof next.statistics) =>
    next.statistics[key].mean - prev.statistics[key].mean
  let de = 0,
    n = 0
  const x = a.preview,
    y = b.preview
  if (x.width === y.width && x.height === y.height)
    for (let j = 0; j < x.data.length / 4; j += Math.ceil((x.width * x.height) / 2048)) {
      const i = j * 4
      if (!x.coverage[j] || !y.coverage[j] || !x.data[i + 3] || !y.data[i + 3]) continue
      if (
        ![prev, next].every((r) =>
          roi(
            r.source.region,
            ((j % x.width) + 0.5) / x.width,
            (Math.floor(j / x.width) + 0.5) / x.height,
            x.height,
          ),
        )
      )
        continue
      de += distance({ v: rgb(x.data, i), a: 1 }, { v: rgb(y.data, i), a: 1 })
      n++
    }
  const percent = (k: 'Gamut' | 'Clipping') =>
    (next.flags[k] || 0) / (next.validSampleCount || 1) -
    (prev.flags[k] || 0) / (prev.validSampleCount || 1)
  return {
    Y: dif('Y'),
    'Y′': dif('Y′'),
    R: dif('R'),
    G: dif('G'),
    B: dif('B'),
    S: dif('HSV'),
    clip: percent('Clipping'),
    gamut: percent('Gamut'),
    deltaE00: n ? de / n : null,
    previewSamples: n,
  }
}
const safe = (s: string) =>
  s
    .split(/[\\/]/)
    .at(-1)!
    .replace(/[\r\n]/g, ' ')
function numeric(a: Summary) {
  const {
    source,
    statistics,
    elapsedTime,
    approximate,
    options,
    timestamp,
    analysisWidth,
    analysisHeight,
    precision,
    validSampleCount,
    effectiveWeight,
    flags,
    weighted,
    stops,
    undefinedXY,
    sampleCount,
    gpuPixels,
    balance,
    headroom,
    footroom,
  } = a.result
  return {
    source: { ...source, name: safe(source.name), pipelineStage: safe(source.pipelineStage) },
    options,
    timestamp,
    elapsedTime,
    approximate,
    analysisWidth,
    analysisHeight,
    sampling: 'uniform pixel centers',
    units: 'normalized · signed Cb/Cr · L* 0–100 · Hue degrees · OK C, Lab C native',
    precision,
    validSampleCount,
    effectiveWeight,
    flags,
    weighted,
    stops,
    undefinedXY,
    sampleCount,
    gpuPixels,
    balance,
    headroom,
    footroom,
    statistics,
  }
}
export function report(
  a: Summary,
  v: Look,
  format: (typeof types)[number],
  title: (typeof templates)[number],
  note: string,
  ref?: Summary,
) {
  const r = a.result,
    d = numeric(a),
    o = r.options,
    compare = ref && delta(ref, a)
  const name = 'BARA-' + title + '.' + format.toLowerCase()
  if (format === 'JSON')
    return download(
      name,
      JSON.stringify(
        {
          title,
          note,
          ...d,
          look: v,
          reference: ref && numeric(ref),
          compare,
          histograms: Object.fromEntries(
            channels.map((k) => [
              k,
              { counts: [...r.hist[k].counts], weights: [...r.hist[k].weights] },
            ]),
          ),
        },
        null,
        2,
      ),
    )
  if (format === 'CSV') {
    const rows = [
      ['Key', 'Value'],
      ...Object.entries({ ...d, compare, note, title })
        .filter(([key]) => key !== 'statistics')
        .map(([key, value]) => [key, JSON.stringify(value) ?? '']),
      [
        'channel',
        'min',
        'max',
        'mean',
        'median',
        'mode',
        'sd',
        'variance',
        'low count',
        'high count',
        'p1',
        'p5',
        'p10',
        'p25',
        'p50',
        'p75',
        'p90',
        'p95',
        'p99',
      ],
      ...channels.map((k) => {
        const s = r.statistics[k]
        return [
          k,
          s.min,
          s.max,
          s.mean,
          s.median,
          s.mode,
          s.sd,
          s.variance,
          s.low,
          s.high,
          ...Object.values(s.pct),
        ]
      }),
    ]
    return download(
      name,
      '\ufeff' +
        rows
          .map((row) => row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(','))
          .join('\r\n'),
    )
  }
  const c = document.createElement('canvas')
  c.width = 1600
  c.height = 1280
  const g = c.getContext('2d')!
  g.fillStyle = '#151a20'
  g.fillRect(0, 0, c.width, c.height)
  function line(s: string, y: number, x = 44, size = 22, color = '#e3ebf3') {
    g.fillStyle = color
    g.font = size + 'px sans-serif'
    g.fillText(s, x, y, 1560 - x)
  }
  line('BARA CHROMA   /   ' + title + '   ·   Scope Studio', 60, 44, 32, '#70e4ed')
  const f = canvasFor(a.preview),
    k = Math.min(550 / f.width, 282 / f.height)
  g.drawImage(f, 44, 88, k * f.width, k * f.height)
  line(
    d.source.name +
      '   ' +
      d.source.width +
      ' × ' +
      d.source.height +
      '   /   ' +
      d.source.pipelineStage,
    119,
    624,
  )
  line(
    'sRGB D65 · RGBA8  /  ' +
      o.basis +
      ' · ' +
      o.matrix +
      '  /  ' +
      (o.limited ? 'Limited' : 'Full') +
      ' · ' +
      o.unit +
      '  /  ' +
      o.quality,
    157,
    624,
  )
  line(
    (r.approximate ? '≈ ' : '') +
      r.validSampleCount +
      ' px · weight ' +
      fmt(r.effectiveWeight) +
      ' · ' +
      d.analysisWidth +
      ' × ' +
      d.analysisHeight,
    195,
    624,
  )
  line(
    'Mean ' +
      fmt(r.statistics.Signal.mean) +
      ' · Median ' +
      fmt(r.statistics.Signal.median) +
      ' · Shadow ' +
      (r.flags.Shadow || 0) +
      ' · Highlight ' +
      (r.flags.Highlight || 0),
    233,
    624,
  )
  line(
    'Clip ' +
      (r.flags.Clipping || 0) +
      ' · ' +
      o.target +
      ' outside ' +
      (r.flags.Gamut || 0) +
      ' · undefined xy ' +
      r.undefinedXY,
    271,
    624,
  )
  if (compare)
    line(
      'Δ Y′ ' +
        fmt(compare['Y′']) +
        ' · Δ S ' +
        fmt(compare.S) +
        ' · Δ clip ' +
        fmt(compare.clip) +
        ' · ΔE00 ' +
        (compare.deltaE00?.toFixed(2) ?? '—'),
      312,
      624,
    )
  line(note.slice(0, 180), 350, 624, 19, '#abc1d2')
  const panels: Plot[] = [
    'Waveform',
    'RGB Parade',
    'Vectorscope',
    'Histogram',
    'CIE',
    (
      {
        Professional: 'Exposure',
        Cinematic: 'YCbCr',
        LUT: 'RGB Wave',
        Compare: 'RGB Wave',
        Exposure: 'Clipping',
        Gamut: 'Gamut',
        Product: 'Balance',
        Game: 'Saturation',
      } as const
    )[title],
  ]
  panels.forEach((p, i) => {
    const x = 44 + (i % 3) * 510,
      y = 424 + Math.floor(i / 3) * 425
    line(p, y, x)
    g.save()
    g.translate(x, y + 15)
    draw(g, 490, 345, p, v, r, undefined, undefined, compare ? ref?.result : undefined)
    g.restore()
  })
  if (format === 'SVG')
    return download(
      name,
      new Blob(
        [
          '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1280"><image width="1600" height="1280" href="' +
            c.toDataURL() +
            '"/></svg>',
        ],
        { type: 'image/svg+xml' },
      ),
    )
  c.toBlob((b) => {
    if (b) download(name, b)
  })
}
