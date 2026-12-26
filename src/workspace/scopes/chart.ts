import type { Result } from '../../core/chroma/scopes/engine'
import { wave } from '../../core/chroma/scopes/engine'
import { colors } from '../../core/chroma/scopes/patterns'
import {
  chromaticity,
  display,
  factor,
  targetPoint,
  point,
  primaries,
  white,
  xyz,
  type Signal,
} from '../../core/chroma/scopes/signal'
import type { Plot, Look, Point, Range, Channel } from '../../core/chroma/scopes/model'
import { unit } from '../../core/chroma/math'
const rgb = ['R', 'G', 'B'] as const
const ink: Record<string, string> = {
  R: '#ff616f',
  G: '#60fba2',
  B: '#589aff',
  Cb: '#55d7ff',
  Cr: '#fc719b',
  Signal: '#69ffc0',
  Alpha: '#ededed',
  Magnitude: '#ffc961',
}
export const fmt = (v: number, n = 3) => (Number.isFinite(v) ? String(+v.toFixed(n)) : '—')
const hist = (p: Plot) => p === 'Histogram' || p === 'Saturation'
const cie = (p: Plot) => p === 'CIE' || p === 'Gamut'
const circular = (p: Plot) => cie(p) || p === 'Vectorscope'
const parade = (p: Plot) => p === 'RGB Parade' || p === 'YCbCr'
function tracks(p: Plot, v: Look, o: Result['options']): Channel[] {
  switch (p) {
    case 'RGB Parade':
      return v.order.split('') as Channel[]
    case 'YCbCr':
      return ['Y′', 'Cb', 'Cr']
    case 'RGB Wave':
      return ['R', 'G', 'B', 'Signal']
    case 'Alpha':
      return ['Alpha']
    case 'Chroma':
      return ['Magnitude']
    case 'Histogram':
      return ['Stack', 'Overlay'].includes(v.hist) ? [...rgb] : [v.channel]
    case 'Saturation':
      return [
        ['HSV', 'HSL', 'Magnitude', 'OK C', 'Lab C', 'Hue'].includes(v.channel) ? v.channel : 'HSV',
      ]
    default:
      return o.basis === 'RGB' ? [...rgb] : ['Signal']
  }
}
function viewport(w: number, h: number, p: Plot, v: Look, index = 0) {
  const pad = v.labels ? 32 : 6,
    top = 15,
    bottom = v.labels ? 18 : 6,
    slots = parade(p) ? 3 : 1
  const sq = circular(p),
    size = Math.max(4, Math.min(w - 22, h - 16))
  const cw = Math.max(4, (w - pad - 6) / slots),
    ch = Math.max(4, h - top - bottom)
  const width = sq ? size : cw - (slots > 1 ? 5 : 0),
    height = sq ? size : ch,
    x = sq ? (w - size) / 2 : pad + cw * index,
    y = sq ? (h - size) / 2 : top
  const zx = sq ? v.zoom : hist(p) ? 1 : v.xZoom,
    zy = sq ? v.zoom : hist(p) ? 1 : v.yZoom
  const sx = x - width * (zx - 1) * (sq ? 0.5 : v.panX),
    sy = y - height * (zy - 1) * (sq ? 0.5 : 1 - v.panY),
    dx = zx * width,
    dy = zy * height
  return {
    x,
    y,
    width,
    height,
    sx,
    sy,
    dx,
    dy,
    px: (a: number) => sx + a * dx,
    py: (a: number) => sy + (1 - a) * dy,
    read: ([a, b]: Point): Point => [unit((a - sx) / dx), unit(1 - (b - sy) / dy)],
  }
}
export function extent(
  w: number,
  h: number,
  p: Plot,
  v: Look,
  r: Result,
  start: Point,
  end: Point,
): Range {
  const k = parade(p)
    ? Math.min(
        2,
        Math.max(
          0,
          Math.floor((start[0] - (v.labels ? 32 : 6)) / (viewport(w, h, p, v).width + 5)),
        ),
      )
    : 0
  const b = viewport(w, h, p, v, k),
    [a, c] = b.read(start),
    [d, e] = b.read(end)
  const channels = tracks(p, v, r.options)
  return {
    plot: p,
    channel:
      channels.length > 1 && !parade(p) && channels.includes(v.channel) ? v.channel : channels[k]!,
    x: Math.max(0, Math.min(a, d) - 0.5 / b.dx),
    x2: Math.min(1, Math.max(a, d) + 0.5 / b.dx),
    y: hist(p) ? 0 : Math.max(0, Math.min(c, e) - 0.5 / b.dy),
    y2: hist(p) ? 1 : Math.min(1, Math.max(c, e) + 0.5 / b.dy),
  }
}
function density(
  g: CanvasRenderingContext2D,
  b: ReturnType<typeof viewport>,
  d: Float32Array,
  v: Look,
  color: string,
  space: boolean,
) {
  const n = Math.sqrt(d.length)
  const c = document.createElement('canvas')
  c.width = n
  c.height = n
  const a = c.getContext('2d')!,
    im = a.createImageData(n, n)
  let max = 0
  for (const k of d) if (k > max) max = k
  if (!max) return
  const tint =
    v.trace === 'Green'
      ? '#63ffa3'
      : v.trace === 'White'
        ? '#eeeeee'
        : v.trace === 'Cyan'
          ? '#44ddff'
          : color
  const k = parseInt(tint.slice(1), 16)
  for (let i = 0; i < d.length; i++) {
    const z = d[i]!
    if (z <= v.floor) continue
    const j = 4 * ((n - 1 - Math.floor(i / n)) * n + (i % n))
    const value =
      v.density === 'Log'
        ? Math.log1p(z) / Math.log1p(max)
        : v.density === 'Root'
          ? Math.sqrt(z / max)
          : v.density === 'Max'
            ? 1
            : v.density === 'Fixed'
              ? z / 16
              : z / max
    const gain = unit(v.brightness * value)
    let red = k >> 16,
      green = (k >> 8) & 255,
      blue = k & 255
    if (v.trace === 'Heat') {
      red = 255 * gain * 2
      green = 255 * (1 - Math.abs(2 * gain - 1))
      blue = 255 * (1 - gain)
    } else if (space && v.trace === 'Color') {
      const cb = ((i % n) / (n - 1) - 0.5) * 1.4,
        cr = (Math.floor(i / n) / (n - 1) - 0.5) * 1.4
      red = 185 + cr * 330
      green = 185 - 155 * cr - 110 * cb
      blue = 185 + cb * 370
    }
    im.data.set([red, green, blue, 255 * Math.pow(gain, 0.65)], j)
  }
  a.putImageData(im, 0, 0)
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.drawImage(c, b.sx, b.sy, b.dx, b.dy)
  g.restore()
  c.width = 0
}
export type Cursor = { s: Signal; x: number }
export function draw(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: Plot,
  v: Look,
  r: Result,
  cursor?: Cursor,
  range?: Range,
  ref?: Result,
) {
  const o = r.options
  g.fillStyle = '#090d10'
  g.fillRect(0, 0, w, h)
  g.font = '10px Inter Variable, sans-serif'
  g.lineWidth = 1
  function line(x: number, y: number, a: number, b: number, color: string) {
    g.strokeStyle = color
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(a, b)
    g.stroke()
  }
  function text(t: string, x: number, y: number, color = '#98aab7') {
    g.fillStyle = color
    g.fillText(t, x, y)
  }
  const grid = 'rgba(157,186,198,' + v.grid + ')'
  const list = tracks(p, v, o)
  for (let i = 0; i < (parade(p) ? 3 : 1); i++) {
    const b = viewport(w, h, p, v, i),
      { x, y, width: W, height: H, px, py } = b
    const track = list[i]!,
      chroma = track === 'Cb' || track === 'Cr'
    if (!circular(p)) {
      for (let j = 0; j <= 10; j++) {
        const t = j / 10
        if (py(t) < y - 0.1 || py(t) > y + H + 0.1) continue
        line(x, py(t), x + W, py(t), j % 5 ? grid : '#4a5c66')
        if (v.labels && !i && !hist(p) && (H >= 144 || !(j % 2)))
          text(fmt(display(t, o, chroma), 2), 2, py(t) + 3)
      }
      if (v.labels) {
        if (hist(p)) {
          for (let j = 0; j <= 4; j++)
            text(fmt((j / 4 - (chroma ? 0.5 : 0)) * factor(track), 2), px(j / 4) - 8, y + H + 13)
        } else {
          text(
            track +
              '  ' +
              fmt(r.statistics[track].min, 2) +
              ' – ' +
              fmt(r.statistics[track].max, 2),
            x + 2,
            11,
            ink[track],
          )
          text(chroma ? fmt(display(0.5, o, true)) + '  •' : o.unit, x + 2, y + H + 13)
        }
      }
    }
    g.save()
    g.beginPath()
    g.rect(x - 1, y - 1, W + 2, H + 2)
    g.clip()
    if (circular(p)) {
      const vec = p === 'Vectorscope'
      if (vec) {
        for (let j = 1; j <= 5; j++) {
          g.strokeStyle = grid
          g.beginPath()
          g.arc(px(0.5), py(0.5), (b.dx * j) / 10, 0, Math.PI * 2)
          g.stroke()
        }
        for (let j = 0; j < 360; j += 30) {
          const a = (j * Math.PI) / 180,
            xx = px(0.5 + 0.5 * Math.cos(a)),
            yy = py(0.5 + 0.5 * Math.sin(a))
          line(px(0.5), py(0.5), xx, yy, grid)
          if (v.labels && H > 160 && !(j % 90))
            text(j + '°', xx - (j === 0 ? 14 : 0), yy + (j === 90 ? 10 : 0))
        }
        if (v.showTargets)
          colors.forEach((c, k) => {
            const [u, q] = targetPoint(c, o),
              x = px(u),
              y = py(q)
            const color = ['#ff7878', '#ed79ff', '#609aff', '#59edff', '#63ff90', '#ffe560'][k]!
            g.strokeStyle = color
            g.strokeRect(x - 4, y - 4, 8, 8)
            if (v.labels && H > 112) text('RMBCGY'[k]!, x + 6, y + 3, color)
          })
        if (v.showSkin)
          for (const a of [o.skin - o.tolerance, o.skin, o.skin + o.tolerance])
            line(
              px(0.5),
              py(0.5),
              px(0.5 + 0.5 * Math.cos((a * Math.PI) / 180)),
              py(0.5 + 0.5 * Math.sin((a * Math.PI) / 180)),
              a === o.skin ? '#ffc28e' : '#805947',
            )
      } else {
        for (let i = 0; i < 10; i++) {
          const q = i / 10
          line(px(q), y, px(q), y + H, grid)
          line(x, py(q), x + W, py(q), grid)
          if (v.labels && i % 2 === 0) text(fmt(q), px(q), y + H - 2)
        }
        for (const target of [...new Set(['sRGB' as const, o.target])]) {
          const a = { ...o, target },
            q = primaries(a)
          g.strokeStyle = target === 'sRGB' ? '#77adcd' : '#ebbc6b'
          g.beginPath()
          for (let i = 0; i < 6; i += 2) {
            const [a, c] = chromaticity(xyz(q[i]!, q[i + 1]!), o.uv)!
            g.lineTo(px(a), py(c))
          }
          g.closePath()
          g.stroke()
          const [u, t] = chromaticity(white(a), o.uv)!
          text('+', px(u) - 3, py(t) + 3, '#ffffff')
        }
      }
      if (ref)
        density(
          g,
          b,
          vec ? ref.data.vector : ref.data.cie,
          { ...v, trace: 'Color' },
          '#ac7142',
          false,
        )
      density(g, b, vec ? r.data.vector : r.data.cie, v, '#64ffbd', true)
    } else if (hist(p)) {
      const n = o.bins
      const series = list.map((t) => r.hist[t].weights),
        sums = new Float64Array(n)
      let max = 0
      for (const a of series)
        for (let j = 0; j < n; j++) {
          sums[j]! += a[j]!
          max = Math.max(max, v.hist === 'Stack' ? sums[j]! : a[j]!)
        }
      sums.fill(0)
      const curve = (a: Float64Array, color: string, reference = false) => {
        let cum = 0
        g.strokeStyle = g.fillStyle = color
        g.globalAlpha = reference ? 0.48 : 0.84
        g.beginPath()
        for (let j = 0; j < n; j++) {
          cum += a[j]!
          const xx = px(j / (n - 1)),
            z = v.hist === 'CDF' ? cum / (r.effectiveWeight || 1) : a[j]! / (max || 1)
          if (v.hist === 'Bar' || v.hist === 'Stack') {
            g.fillRect(xx, py(sums[j]! + z), Math.max(1, W / n), z * H)
            if (!reference) sums[j]! += z
          } else g.lineTo(xx, py(z))
        }
        g.stroke()
        if (v.hist === 'Fill') {
          g.lineTo(x + W, y + H)
          g.lineTo(x, y + H)
          g.globalAlpha = 0.3
          g.fill()
        }
        g.globalAlpha = 1
      }
      if (ref) curve(ref.hist[track].weights, '#edaa67', true)
      series.forEach((a, k) => curve(a, ink[list[k]!] ?? '#55ddff'))
    } else {
      for (let j = 1; j < 10; j++) line(px(j / 10), y, px(j / 10), y + H, grid)
      for (const a of [o.black, o.white, v.reference])
        line(x, py(a), x + W, py(a), a === v.reference ? '#407372' : '#795837')
      if (chroma) line(x, py(0.5), x + W, py(0.5), '#ddeaff')
      for (const t of wave) {
        if (!(parade(p) ? track === t : list.includes(t))) continue
        if (ref) density(g, b, ref.data[t], { ...v, trace: 'Color' }, '#8e653e', false)
        density(g, b, r.data[t], v, ink[t] ?? '#70ffc7', false)
        if (v.peaks)
          for (const q of ['min', 'max'] as const) {
            const j = py(r.statistics[t][q] + (chroma ? 0.5 : 0))
            line(x + W - 8, j, x + W, j, ink[t] ?? '#82ead5')
          }
      }
    }
    if (cursor) {
      const pos = point(cursor.s, cursor.x, { plot: p, channel: track })
      if (pos) {
        const a = px(pos[0]),
          c = py(pos[1])
        line(a, y, a, y + H, '#ffffff9c')
        if (!hist(p)) {
          line(x, c, x + W, c, '#ffffff80')
          g.strokeStyle = '#fff'
          g.strokeRect(a - 3, c - 3, 6, 6)
        }
      }
    }
    if (range?.plot === p && (!parade(p) || range.channel === track)) {
      g.fillStyle = '#ffc75f36'
      g.strokeStyle = '#ffd99a'
      const a = px(range.x),
        c = py(range.y2),
        w = px(range.x2) - a,
        h = py(range.y) - c
      g.fillRect(a, c, w, h)
      g.strokeRect(a, c, w, h)
    }
    g.restore()
  }
  if (cie(p) && v.labels) text((o.uv ? 'u′v′' : 'xy') + ' · ' + o.target, 5, 11)
  if (p === 'Vectorscope' && v.labels) text(fmt(o.bar * 100) + '% · ' + v.zoom + '×', 5, 11)
  if (hist(p) && v.labels) text(list.join(' ') + '  ·  ' + o.bins, 5, 11)
}
