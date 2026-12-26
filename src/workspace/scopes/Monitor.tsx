import { useEffect, useMemo, useRef } from 'react'
import type { Look, Point, Range, modes } from '../../core/chroma/scopes/model'
import { mark, signal, gamutMatrix, zone, zebra } from '../../core/chroma/scopes/signal'
import { rgb, roi, weight } from '../../core/chroma/scopes/engine'
import type { Summary } from '../../core/chroma/scopes/job'
import { unit } from '../../core/chroma/math'
import { useT } from '../chroma/controls'
export function canvasFor(f: Summary['preview']) {
  const c = document.createElement('canvas')
  c.width = f.width
  c.height = f.height
  c.getContext('2d')!.putImageData(
    new ImageData(Uint8ClampedArray.from(f.data), f.width, f.height),
    0,
    0,
  )
  return c
}
function pixels(a: Summary, v: Look, range?: Range) {
  const { width: w, height: h, data, coverage } = a.preview,
    o = a.result.options,
    m = gamutMatrix(o),
    region = a.result.source.region
  const colors = new Int32Array(w * h),
    kinds = new Uint8Array(w * h)
  let hits = 0
  for (let k = 0; k < w * h; k++) {
    const x = k % w,
      y = Math.floor(k / w),
      alpha = data[k * 4 + 3]! / 255
    if (
      !weight(alpha, (coverage[k] ?? 0) / 255, o) ||
      !roi(region, (x + 0.5) / w, (y + 0.5) / h, h)
    ) {
      kinds[k] = 3
      continue
    }
    if (v.overlay === 'None') continue
    const s = signal(rgb(data, k * 4), alpha, o, m),
      n = s.channels.Signal
    let color = ''
    if (v.overlay === 'False')
      color = v.bands[zone(s.channels[v.falseBasis], v.bands)]?.color ?? v.overflow
    else if (mark(s, x / Math.max(1, w - 1), v, range)) {
      hits++
      if (v.overlay === 'Zebra') {
        const first = zebra(n, v.z1)
        kinds[k] = first ? 1 : 2
        color = first ? v.z1.color : v.z2.color
      } else
        color =
          v.overlay === 'Zone'
            ? (v.bands[v.zone]?.color ?? '#ffde77')
            : v.overlay === 'Clipping' && s.flags.Black
              ? '#459aff'
              : '#ff465c'
    }
    if (color) colors[k] = parseInt(color.slice(1), 16) + 1
  }
  return { colors, kinds, hits }
}
export function Monitor({
  a,
  v,
  range,
  points,
  pick,
  zoom,
  reference,
  mode,
}: {
  a: Summary
  v: Look
  range?: Range
  points: Point[]
  pick: (p: Point, click: boolean) => void
  zoom: number
  reference?: Summary
  mode: (typeof modes)[number]
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    t = useT()
  const { width: w, height: h, data } = a.preview
  const map = useMemo(() => pixels(a, v, range), [a, v, range])
  useEffect(() => {
    const g = ref.current!.getContext('2d')!,
      img = g.createImageData(w, h),
      b = img.data
    const c = reference && canvasFor(reference.preview)
    const angle = (v.angle * Math.PI) / 180,
      dx = Math.cos(angle),
      dy = Math.sin(angle)
    let frame = 0,
      last = -100
    function paint(time: number) {
      if (v.overlay === 'Zebra' && v.speed) frame = requestAnimationFrame(paint)
      if (time - last < 50) return
      last = time
      b.set(data)
      for (let k = 0; k < w * h; k++) {
        const kind = map.kinds[k],
          code = map.colors[k]! - 1
        if (kind === 3) {
          b[k * 4 + 3]! *= 0.23
          continue
        }
        if (code < 0) continue
        const phase =
          (k % w) * dx + Math.floor(k / w) * dy * (kind === 2 ? -1 : 1) + (time * v.speed) / 1000
        if (kind && Math.abs(phase) % (v.stripe + v.spacing) >= v.stripe) continue
        for (let j = 0; j < 3; j++)
          b[k * 4 + j] =
            b[k * 4 + j]! * (1 - v.opacity) + ((code >> ((2 - j) * 8)) & 255) * v.opacity
      }
      g.putImageData(img, 0, 0)
      if (c && mode !== 'Side') {
        g.save()
        if (mode === 'Split') {
          g.beginPath()
          g.rect(0, 0, w / 2, h)
          g.clip()
        }
        if (mode === 'Over') g.globalAlpha = 0.5
        if (mode === 'Difference') g.globalCompositeOperation = 'difference'
        g.drawImage(c, 0, 0, w, h)
        g.restore()
      }
      const r = a.result.source.region
      g.lineWidth = 1.5
      g.strokeStyle = '#76ebff'
      if (r.shape !== 'Full') {
        g.beginPath()
        if (r.shape === 'Polygon') {
          for (const [x, y] of r.points) g.lineTo(x * w, y * h)
          g.closePath()
        }
        if (r.shape === 'Ellipse')
          g.ellipse(
            (r.x + r.w / 2) * w,
            (r.y + r.h / 2) * h,
            (r.w * w) / 2,
            (r.h * h) / 2,
            0,
            0,
            2 * Math.PI,
          )
        if (r.shape === 'Rectangle') g.rect(r.x * w, r.y * h, r.w * w, r.h * h)
        if (r.shape === 'Profile') {
          g.moveTo(0, r.y * h)
          g.lineTo(w, r.y * h)
        }
        g.stroke()
      }
      points.forEach(([x, y], i) => {
        g.beginPath()
        g.arc(x * w, y * h, 5, 0, 2 * Math.PI)
        g.stroke()
        g.fillStyle = 'white'
        g.fillText(String(i + 1), x * w + 6, y * h)
      })
    }
    paint(0)
    return () => cancelAnimationFrame(frame)
  }, [a, data, h, w, v, map, reference, mode, points])
  return (
    <div className="ss-view">
      {reference && mode === 'Side' && (
        <div>
          <Still a={reference} />
          <small>A</small>
        </div>
      )}
      <div>
        <canvas
          ref={ref}
          className="ss-image"
          aria-label={t('Image sample', '이미지 표본')}
          width={w}
          height={h}
          style={{ width: 'min(' + zoom * 100 + 'cqw,' + (zoom * 100 * w) / h + 'cqh)' }}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            pick([unit((e.clientX - b.x) / b.width), unit((e.clientY - b.y) / b.height)], false)
          }}
          onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect()
            pick([unit((e.clientX - b.x) / b.width), unit((e.clientY - b.y) / b.height)], true)
          }}
        />
        {reference && <small>B</small>}
        {map.hits > 0 && (
          <small className="ss-hits">
            ≈ {map.hits} px · {((100 * map.hits) / (w * h)).toFixed(2)}% {t('preview', '미리보기')}
          </small>
        )}
      </div>
    </div>
  )
}
function Still({ a }: { a: Summary }) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    c.current!.getContext('2d')!.drawImage(canvasFor(a.preview), 0, 0)
  }, [a])
  return (
    <canvas
      ref={c}
      width={a.preview.width}
      height={a.preview.height}
      style={{ width: 'min(100cqw,' + (100 * a.preview.width) / a.preview.height + 'cqh)' }}
    />
  )
}
