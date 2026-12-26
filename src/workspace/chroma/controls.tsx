import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useLocale } from '../../i18n'
import {
  bytes,
  clamp,
  coords,
  hue,
  inside,
  read,
  type Color,
  type Model,
  type V,
} from '../../core/chroma/math'
import { numberText } from '../../core/chroma/text'
import type { Prefs } from '../../stores/chroma'
export const useT = () =>
  useLocale((s) => s.language) === 'ko' ? (en: string, ko: string) => ko || en : (en: string) => en
export const modelName = (m: Model) =>
  ({
    rgb: 'RGB',
    hsl: 'HSL',
    hsv: 'HSV / HSB',
    lab: 'Lab',
    xyz: 'XYZ',
    lch: 'LCH',
    hwb: 'HWB',
    oklab: 'OKLab',
    oklch: 'OKLCH',
  })[m]
export const spaceName = { srgb: 'sRGB', 'linear-srgb': 'Linear sRGB', 'display-p3': 'Display P3' }
export const fixed = (m: Model) => (m === 'oklch' || m === 'lch' ? 2 : 0)
export const cylindrical = (m: Model) => m === 'hsl' || m === 'hsv' || m === 'hwb'
export function values(c: Color, m: Model, p: Prefs, h: number): V {
  const v = coords(c, m, p.space, undefined, h)
  return m === 'rgb' ? (v.map((x) => x * p.depth) as V) : v
}
export function input(m: Model, v: V, p: Prefs, a: number) {
  return read(m, m === 'rgb' ? (v.map((x) => x / p.depth) as V) : v, a, p.space)
}
export function Control({
  label,
  n,
  reset,
  step,
  lo,
  hi,
  digits,
  set,
  wrap = false,
  invalid,
}: {
  label: string
  n: number
  reset: number
  step: number
  lo: number
  hi: number
  digits: number
  set: (n: number) => void
  wrap?: boolean
  invalid: (b: boolean) => void
}) {
  const [draft, write] = useState<string>()
  const old = useRef(n),
    start = useRef({ x: 0, n: 0 }),
    t = useT()
  const valid = (s: string) =>
    /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s) && Number.isFinite(+s) && (wrap || (+s >= lo && +s <= hi))
  const change = (v: number) => {
    write(undefined)
    invalid(false)
    set(wrap ? hue(v) : clamp(v, hi, lo))
  }
  const cancel = () => change(old.current)
  const bad = draft !== undefined && !valid(draft)
  return (
    <label className="bc-num">
      <span
        onDoubleClick={() => change(reset)}
        onPointerDown={(e) => {
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = { x: e.clientX, n }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            change(start.current.n + (e.clientX - start.current.x) * step * (e.shiftKey ? 10 : 1))
        }}
        title={t('Drag to adjust · Double click to reset', '드래그로 조절 · 두 번 클릭하여 초기화')}
      >
        {label}
      </span>
      <input
        aria-label={label}
        inputMode="decimal"
        value={draft ?? numberText(n, digits)}
        aria-invalid={bad}
        onFocus={(e) => {
          old.current = n
          e.currentTarget.select()
        }}
        onDoubleClick={() => change(reset)}
        onBlur={() => {
          if (bad) cancel()
          else write(undefined)
        }}
        onWheel={(e) => change(n + (e.deltaY > 0 ? -1 : 1) * step * (e.shiftKey ? 10 : 1))}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            cancel()
            e.currentTarget.blur()
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            if (!bad) e.currentTarget.blur()
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            change(n + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1))
          }
        }}
        onChange={(e) => {
          const s = e.target.value
          write(s)
          invalid(!valid(s))
          if (valid(s)) set(wrap ? hue(+s) : +s)
        }}
      />
    </label>
  )
}
type Field = Prefs['field']
function axes(m: Field, n: number, p: Prefs): [number, number, number, number, number, number] {
  if (m === 'lab') return [1, 2, -150, 150, -150, 150]
  if (m === 'oklch') return [1, 0, 0, Math.max(0.42, Math.ceil(n * 10) / 10), 0, 1]
  if (m === 'rgb') return [1, 2, 0, p.depth, 0, p.depth]
  return [1, 2, 0, 100, 0, 100]
}
export function Field({
  p,
  c,
  h,
  edit,
}: {
  p: Prefs
  c: Color
  h: number
  edit: (m: Model, v: V) => void
}) {
  const m = p.field,
    v = values(c, m, p, h),
    ref = useRef<HTMLCanvasElement>(null)
  const [ix, iy, x0, x1, y0, y1] = axes(m, v[1], p),
    lock = v[fixed(m)]!,
    t = useT()
  const x = clamp((v[ix]! - x0) / (x1 - x0)),
    y = clamp(1 - (v[iy]! - y0) / (y1 - y0))
  function select(u: number, w: number) {
    const a: V = [...v]
    a[ix] = x0 + clamp(u) * (x1 - x0)
    a[iy] = y0 + (1 - clamp(w)) * (y1 - y0)
    edit(m, a)
  }
  function point(e: PointerEvent) {
    const r = e.currentTarget.getBoundingClientRect()
    select((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }
  const { depth, space, warning } = p
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    const id = requestAnimationFrame(() => {
      const size =
        (canvas.width =
        canvas.height =
          Math.min(560, Math.ceil(canvas.clientWidth * devicePixelRatio)))
      const im = ctx.createImageData(size, size),
        d = im.data
      const a: V = [0, 0, 0]
      a[fixed(m)] = lock
      for (let j = 0, k = 0; j < size; j++) {
        a[iy] = y1 - (j * (y1 - y0)) / (size - 1)
        for (let i = 0; i < size; i++, k += 4) {
          a[ix] = x0 + (i * (x1 - x0)) / (size - 1)
          const col = read(
            m,
            m === 'rgb' ? [a[0] / depth, a[1] / depth, a[2] / depth] : a,
            1,
            space,
          )
          const stripe =
            warning && (m === 'lab' || m === 'oklch') && (i + j) % 12 < 3 && !inside(col, space)
          for (let b = 0; b < 3; b++) d[k + b] = stripe ? 95 : 255 * col.v[b]!
          d[k + 3] = 255
        }
      }
      ctx.putImageData(im, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [m, depth, space, warning, ix, iy, x0, x1, y0, y1, lock])
  return (
    <div
      className="bc-field"
      tabIndex={0}
      aria-label={t('Color field', '색상 필드')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        e.currentTarget.focus()
        point(e)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e)
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 0.05 : 0.005
        if (!e.key.startsWith('Arrow')) return
        e.preventDefault()
        select(
          x + (Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')) * step,
          y + (Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')) * step,
        )
      }}
    >
      <canvas ref={ref} />
      <i style={{ left: x * 100 + '%', top: y * 100 + '%' }} />
    </div>
  )
}
export const pretty = (v: V, n = 3) => v.map((x) => numberText(x, n)).join('  ')
export const rgba = (c: Color) => 'rgba(' + bytes(c).join(',') + ',' + c.a + ')'
export function Options<T extends string>({
  label,
  value,
  items,
  on,
  display,
}: {
  label: string
  value: T
  items: readonly T[]
  on: (v: T) => void
  display?: (v: T) => string
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => on(e.target.value as T)}>
      {items.map((v) => (
        <option key={v} value={v}>
          {display ? display(v) : v}
        </option>
      ))}
    </select>
  )
}
export function Mapping({ p, set }: { p: Prefs; set: (v: Partial<Prefs>) => void }) {
  const t = useT()
  return (
    <Options
      label={t('Gamut mapping', '색역 매핑')}
      value={p.mapping}
      items={['clip', 'reduce', 'preserve'] as const}
      on={(mapping) => set({ mapping })}
      display={(v) =>
        ({
          clip: t('Channel clip', '채널 제한'),
          reduce: t('Chroma reduction', '크로마 감소'),
          preserve: t('Preserve hue', '색조 유지'),
        })[v]
      }
    />
  )
}
