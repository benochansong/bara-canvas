import { useEffect, useMemo, useRef, type PointerEvent } from 'react'
import { type State, Flag, Num, Select, tools, views } from './ui'
import { useT } from '../chroma/controls'
import { type V, clamp, coords, hue } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import { luma } from '../../core/chroma/transfer'
import { equation, putPoint } from '../../core/chroma/grade/curves'
import { balance } from '../../core/chroma/grade/primary'
import { proxy } from '../../core/chroma/grade/pipeline'
import { type Curve, qualify } from '../../core/chroma/grade/model'
export function sample(image: ImageData, x: number, y: number, size: number): V {
  const w = image.width,
    h = image.height,
    r = Math.floor(size / 2),
    cx = Math.min(w - 1, Math.floor(x * w)),
    cy = Math.min(h - 1, Math.floor(y * h))
  let n = 0
  const v: V = [0, 0, 0]
  for (let i = Math.max(0, cx - r); i <= Math.min(w - 1, cx + r); i++)
    for (let j = Math.max(0, cy - r); j <= Math.min(h - 1, cy + r); j++) {
      const k = 4 * (j * w + i),
        alpha = image.data[k + 3]! / 255
      for (let a = 0; a < 3; a++) v[a]! += (image.data[k + a]! * alpha) / 255
      n += alpha
    }
  return n ? (v.map((x) => clamp(x / n)) as V) : v
}
function channel(i: number, v: V) {
  if (!i || i === 4) return luma(...v)
  if (i <= 3) return v[i - 1]!
  const [l, k, h] = coords({ v, a: 1 }, 'oklch')
  return i <= 7
    ? h / 360
    : i === 8 || i === 11
      ? clamp(l)
      : i === 12
        ? clamp(k / 0.4)
        : clamp(k / Math.max(0.04, l * 0.5))
}
export function Compare({ x }: { x: State }) {
  const t = useT(),
    { ui, u } = x
  return (
    <>
      <Select name="Mode" list={views} v={u.mode} on={(mode) => ui({ mode })} />
      <Num name={t('Divider', '분할선')} min={0} v={u.cut} on={(cut) => ui({ cut })} />
      <Flag name={t('Channel clipping', '채널 클리핑')} v={u.clip} on={(clip) => ui({ clip })} />
      <Flag
        name={t('Mask coverage', '마스크 범위')}
        v={u.selection}
        on={(selection) => ui({ selection })}
      />
      <small>
        {t(
          'Difference = absolute sRGB channel delta × 4. Black is unchanged. Cyan marks shadows and red marks highlights.',
          '차이는 sRGB 채널별 절댓값을 4배로 표시합니다. 검정은 변화 없음, 청록은 암부, 빨강은 명부 클리핑입니다.',
        )}
      </small>
      <small>
        {t(
          'Proxy of the layer input. Check final blend and clipping in the document.',
          '레이어 입력의 축소 미리보기입니다. 최종 혼합과 클리핑은 문서에서 확인하세요.',
        )}
      </small>
    </>
  )
}
function Picture({ x, pixels, title }: { x: State; pixels: ImageData; title: string }) {
  const { u, ui, edit, image } = x,
    ref = useRef<HTMLCanvasElement>(null)
  const drag = useRef<
    { x: number; y: number; pan: [number, number]; input: number; c: Curve } | undefined
  >(undefined)
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext('2d')!
    el.width = pixels.width
    el.height = pixels.height
    ctx.putImageData(pixels, 0, 0)
    if (u.point) {
      ctx.beginPath()
      ctx.arc(u.point[0] * el.width, u.point[1] * el.height, 5 / u.zoom, 0, Math.PI * 2)
      ctx.strokeStyle = '#000'
      ctx.lineWidth = 3 / u.zoom
      ctx.stroke()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1 / u.zoom
      ctx.stroke()
    }
  }, [pixels, u.point, u.zoom])
  function pointer(e: PointerEvent<HTMLCanvasElement>, first = false) {
    const el = e.currentTarget
    if (!first && !el.hasPointerCapture(e.pointerId)) return
    if (first) el.setPointerCapture(e.pointerId)
    const rect = el.getBoundingClientRect(),
      a = clamp((e.clientX - rect.left) / rect.width),
      b = clamp((e.clientY - rect.top) / rect.height),
      v = sample(image, a, b, u.size)
    if (first)
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        pan: u.pan,
        input: channel(u.channel, v),
        c: x.s.curves[u.channel]!,
      }
    const d = drag.current!
    if (u.tool === 'Pan') {
      ui({ pan: [d.pan[0] + e.clientX - d.x, d.pan[1] + e.clientY - d.y] })
      return
    }
    if (u.mode === 'Wipe') {
      ui({ cut: a })
      return
    }
    ui({ point: [a, b] })
    if (u.tool === 'Sample') return
    edit((s) => {
      if (u.tool === 'Neutral') {
        s.balance = balance(v)
        s.primary[8] = s.primary[9] = 0
      }
      if (u.tool === 'Window') {
        const p = s.secondary[u.sec]?.windows[u.win]
        if (p) {
          p.x = a
          p.y = b
        }
      }
      if (u.tool === 'Vignette') {
        s.film.x = a
        s.film.y = b
      }
      if (u.tool === 'Curve') {
        const c = structuredClone(d.c),
          fn = equation(c, u.channel >= 5),
          mid = d.input,
          wrap = u.channel >= 5 && u.channel < 8
        for (const off of [-u.radius, u.radius]) {
          const n = mid + off
          if (n > 0 && n < 1) putPoint(c, n, fn(n))
        }
        putPoint(c, mid, fn(mid) + (d.y - e.clientY) / rect.height, wrap)
        s.curves[u.channel] = c
      }
      if (!first) return
      const q = u.tool === 'Skin' ? s.skin.q : s.secondary[u.sec]?.q
      if (!q) return
      if (u.tool === 'Qualifier' || u.tool === 'Skin') {
        const [h, s, l] = coords({ v, a: 1 }, 'hsl')
        if (q.mode === 'HSL')
          Object.assign(q, qualify(), {
            hue: [hue(h - 14), hue(h + 14), 10],
            sat: [clamp(s / 100 - 0.24), clamp(s / 100 + 0.24), 0.1, 0.1],
            light: [clamp(l / 100 - 0.25), clamp(l / 100 + 0.25), 0.1, 0.1],
          })
        else {
          q.add = [v]
          q.subtract = []
        }
      }
      if (u.tool === 'Add sample' && q.add.length < 32) q.add.push(v)
      if (u.tool === 'Subtract sample' && q.subtract.length < 32) q.subtract.push(v)
    })
  }
  return (
    <figure>
      <canvas
        ref={ref}
        aria-label={title}
        onPointerDown={(e) => pointer(e, true)}
        onPointerMove={(e) => pointer(e)}
        style={{
          width: 'min(100cqw, ' + (pixels.width / pixels.height) * 100 + 'cqh)',
          transform: 'translate(' + u.pan[0] + 'px,' + u.pan[1] + 'px) scale(' + u.zoom + ')',
        }}
      />
      <figcaption>{title}</figcaption>
    </figure>
  )
}
export function Monitor({ x, busy, matte }: { x: State; busy: boolean; matte?: ImageData }) {
  const { image, out, u, ui, g, mask } = x,
    t = useT()
  const v = g.versions[u.version]
  const old = useMemo(
    () =>
      u.mode === 'Version' && v
        ? new ImageData(
            Uint8ClampedArray.from(
              proxy(
                image.data,
                {
                  ...g,
                  stack: v.stack,
                  intensity: v.intensity,
                  gamut: v.gamut,
                  enabled: v.enabled,
                },
                image.width,
                image.height,
                x.tab.doc.width,
                x.tab.doc.height,
              ),
            ),
            image.width,
            image.height,
          )
        : u.mode === 'Reference' && x.reference
          ? x.reference.image
          : image,
    [g, v, u.mode, image, x.reference, x.tab.doc.width, x.tab.doc.height],
  )
  const mode = u.mode,
    split = ['Wipe', 'Vertical split', 'Horizontal split'].includes(mode),
    pair = ['Side by side', 'Version', 'Reference'].includes(mode)
  const graded = useMemo(() => {
    if (mode === 'Original' || u.bypass) return image
    const result = new ImageData(out.data.slice(), out.width, out.height),
      p = result.data
    for (let i = 0; i < p.length; i += 4) {
      const before =
        split &&
        (mode === 'Horizontal split'
          ? Math.floor(i / 4 / out.width) / out.height
          : ((i / 4) % out.width) / out.width) < u.cut
      if (u.clip && (p[i] === 255 || p[i + 1] === 255 || p[i + 2] === 255)) p.set([255, 24, 0], i)
      else if (u.clip && (!p[i] || !p[i + 1] || !p[i + 2])) p.set([0, 242, 255], i)
      for (let j = 0; j < 3; j++) {
        const a = image.data[i + j]!,
          b = p[i + j]!,
          w = (matte?.data[i] ?? 0) / 255
        if (before) p[i + j] = a
        else if (mode === 'Difference') p[i + j] = 4 * Math.abs(b - a)
        else if (mode === 'Matte') p[i + j] = w * 255
        else if (mode === 'Selected') p[i + j] = a * w
        else if (mode === 'Overlay') p[i + j] = a * (1 - w * 0.6) + (j ? 0 : 255) * w * 0.6
        else if (mode === 'Highlight')
          p[i + j] =
            b * w + (1 - w) * 0.33 * (image.data[i]! + image.data[i + 1]! + image.data[i + 2]!)
        else if (u.selection) p[i + j] = mask[i / 4]!
      }
    }
    return result
  }, [mode, u.bypass, u.selection, u.clip, u.cut, split, matte, mask, out, image])
  const a = x.sample,
    b = sample(out, ...(u.point ?? ([0.5, 0.5] as [number, number])), u.size)
  const text = (v: V) => hex({ v, a: 1 })
  return (
    <>
      <div className="cg-row">
        <Select name="Mode" list={views} v={mode} on={(mode) => ui({ mode })} />
        <Select name="Tool" list={tools} v={u.tool} on={(tool) => ui({ tool })} />
        <Select
          name="SampleSize"
          list={['1', '3', '5', '11', '31']}
          v={String(u.size)}
          labels={['1²', '3²', '5²', '11²', '31²']}
          on={(n) => ui({ size: +n })}
        />
        <button onClick={() => ui({ zoom: Math.max(0.25, u.zoom / 1.25) })}>−</button>
        <button onClick={() => ui({ zoom: 1, pan: [0, 0] })}>{Math.round(u.zoom * 100)}%</button>
        <button onClick={() => ui({ zoom: Math.min(8, u.zoom * 1.25) })}>＋</button>
        <button onClick={() => ui({ focused: !u.focused })}>
          {u.focused ? t('Panels', '패널') : t('Full view', '전체 보기')}
        </button>
      </div>
      <div className="cg-stage" aria-busy={busy}>
        {pair && (
          <Picture
            x={x}
            pixels={old}
            title={
              mode === 'Version'
                ? (v?.name ?? '—')
                : mode === 'Reference'
                  ? (x.reference?.name ?? '—')
                  : t('Original', '원본')
            }
          />
        )}
        <Picture x={x} pixels={graded} title={busy ? '…' : mode} />
      </div>
      {split && (
        <input
          aria-label={t('Divider', '분할선')}
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={u.cut}
          onChange={(e) => ui({ cut: e.target.valueAsNumber })}
        />
      )}
      <div className="cg-row">
        <i className="cg-ink" style={{ background: text(a) }} />
        {text(a)} → <i className="cg-ink" style={{ background: text(b) }} />
        {text(b)} · Δ RGB {Math.round(255 * Math.hypot(...b.map((n, i) => n - a[i]!)))}{' '}
        <span style={{ flex: 1 }} />
        <small>
          {out.width} × {out.height} · sRGB
        </small>
      </div>
    </>
  )
}
