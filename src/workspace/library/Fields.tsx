import { useEffect, useState, useRef } from 'react'
import { useLabels, type Key } from '../../i18n/library'
import { vault } from '../../engines/library/vault'
import { thumbnail, swatch } from '../../engines/library/preview'
import { canvasOf } from '../../engines/library/source'
import type { Brush, Loaded, Pixels } from '../../engines/library/definition'
import type { Catalog } from '../../engines/library/catalog'
export function Fields<T extends object>({
  v,
  set,
  fields,
}: {
  v: T
  set: (v: T) => void
  fields: Array<[keyof T & string, (number | readonly string[] | boolean)?, number?, Key?]>
}) {
  const t = useLabels()
  return (
    <div className="bl-fields">
      {fields.map(([k, opts, max, label]) => {
        const title = t[label ?? (k as Key)],
          value = v[k]
        function change(value: unknown) {
          set({ ...v, [k]: value })
        }
        if (typeof value === 'boolean')
          return (
            <label key={k} className="bl-check">
              <input type="checkbox" checked={value} onChange={(e) => change(e.target.checked)} />
              {title}
            </label>
          )
        if (typeof value === 'number') {
          const min = typeof opts === 'number' ? opts : 0,
            step = k === 'gamma' ? 0.1 : 1
          return (
            <label key={k}>
              {title}
              <span className="bl-number">
                <input
                  aria-label={title}
                  type="range"
                  min={min}
                  max={max ?? 100}
                  step={step}
                  value={value}
                  onChange={(e) => change(e.target.valueAsNumber)}
                />
                <input
                  aria-label={title}
                  type="number"
                  min={min}
                  max={max ?? 100}
                  step={step}
                  value={value}
                  onChange={(e) => {
                    const n = e.target.valueAsNumber
                    if (Number.isFinite(n)) change(Math.min(max ?? 100, Math.max(min, n)))
                  }}
                />
              </span>
            </label>
          )
        }
        if (Array.isArray(opts))
          return (
            <label key={k}>
              {title}
              <select value={String(value)} onChange={(e) => change(e.target.value)}>
                {opts.map((o: Key) => (
                  <option key={o} value={o}>
                    {t[o]}
                  </option>
                ))}
              </select>
            </label>
          )
        return (
          <label key={k}>
            {title}
            <input
              maxLength={k === 'description' ? 512 : k === 'license' ? 256 : 80}
              value={String(value)}
              onChange={(e) => change(e.target.value)}
            />
          </label>
        )
      })}
    </div>
  )
}
export function Art({ v, p, alpha = false }: { v?: Loaded; p?: Pixels; alpha?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!v && !p) return
    const c = ref.current!,
      g = c.getContext('2d')!,
      img = v ? swatch(v, c.width, c.height) : canvasOf(p!)
    g.clearRect(0, 0, c.width, c.height)
    const scale = Math.min(c.width / img.width, c.height / img.height)
    g.drawImage(
      img,
      (c.width - img.width * scale) / 2,
      (c.height - img.height * scale) / 2,
      img.width * scale,
      img.height * scale,
    )
    if (alpha) {
      g.globalCompositeOperation = 'source-in'
      g.fillStyle = '#fff'
      g.fillRect(0, 0, c.width, c.height)
      g.globalCompositeOperation = 'source-over'
    }
  }, [v, p, alpha])
  return <canvas ref={ref} width={v ? 380 : 220} height={v ? 124 : 160} />
}
export function Thumb({
  b,
  view,
  size,
  assets,
}: {
  b: Brush
  view: Catalog['view']
  size: number
  assets?: Loaded['assets']
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    const c = ref.current!
    let done = false
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        observer.disconnect()
        void (assets ? Promise.resolve(assets) : vault.assets(b))
          .then((images) => {
            if (done) return
            const img = thumbnail({ brush: b, assets: images }, size, view, !assets)
            c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
          })
          .catch(() => {
            if (!done) fail(true)
          })
      },
      { rootMargin: '100px' },
    )
    observer.observe(c)
    return () => {
      done = true
      observer.disconnect()
    }
  }, [b, size, view, assets])
  return <canvas className={failed ? 'bl-bad' : ''} ref={ref} width={2 * size} height={size} />
}
