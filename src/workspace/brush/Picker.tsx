import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Contrast } from 'lucide-react'
import { useText } from '../../i18n'
import {
  useInk,
  ink,
  swap,
  blackWhite,
  choose,
  useBrush,
  update,
  type Slot,
} from '../../stores/brush'
import { hex, rgb, color, type Ink } from '../../engines/brush/settings'
const slots = ['foreground', 'background'] as const
export function Swatches() {
  const t = useText(),
    colors = useInk()
  return (
    <div className="ink-tools br-swatches">
      {slots.map((k) => (
        <button
          type="button"
          key={k}
          title={t[k]}
          aria-label={t[k]}
          style={{ backgroundColor: colors[k] }}
          onClick={() => update({ picker: k })}
        />
      ))}
      <button title={t.swapColors + ' · X'} aria-label={t.swapColors} onClick={swap}>
        <ArrowLeftRight />
      </button>
      <button title={t.brDefault + ' · D'} aria-label={t.brDefault} onClick={blackWhite}>
        <Contrast />
      </button>
    </div>
  )
}
function toHSV(c: string) {
  const [r, g, b] = rgb(c),
    v = Math.max(r, g, b),
    d = v - Math.min(r, g, b)
  const h = d ? (v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) : 0
  return [((h + 6) % 6) * 60, v ? (d * 100) / v : 0, (v * 100) / 255]
}
function fromHSV(h: number, s: number, v: number) {
  return hex(
    [5, 3, 1].map((n) => {
      const k = (n + h / 60) % 6
      return ((255 * v) / 100) * (1 - (s / 100) * Math.max(0, Math.min(k, 4 - k, 1)))
    }),
  )
}
export function Picker() {
  const slot = useBrush((s) => s.picker)
  return slot ? <Edit key={slot} slot={slot} /> : null
}
function Edit({ slot }: { slot: Slot }) {
  const t = useText(),
    old = ink(slot),
    palette = useBrush((s) => s.palette)
  const [next, set] = useState(old),
    [text, write] = useState(old.hex),
    [hsv, channels] = useState(() => toHSV(old.hex))
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const cancel = () => update({ picker: undefined })
  function change(v: Ink, h = toHSV(v.hex)) {
    set(v)
    write(v.hex)
    channels(h)
  }
  const valid = color.safeParse(text).success
  return (
    <dialog className="br-picker" aria-label={t[slot]} ref={ref} onCancel={cancel}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) {
            choose(slot, next)
            cancel()
          }
        }}
      >
        <h3>{t[slot]}</h3>
        <div className="br-compare">
          {[old, next].map((v, i) => (
            <label key={i}>
              {i ? t.brNew : t.brCurrent}
              <span>
                <i style={{ background: v.hex, opacity: v.alpha / 100 }} />
              </span>
            </label>
          ))}
        </div>
        <div className="br-rgb">
          <input
            type="color"
            value={next.hex}
            onChange={(e) => change({ ...next, hex: e.target.value })}
            aria-label={t.color}
          />
          <input
            aria-label="HEX"
            value={text}
            aria-invalid={!valid}
            onChange={(e) => {
              const v = e.target.value
              write(v)
              if (color.safeParse(v).success) change({ ...next, hex: v })
            }}
          />
          {rgb(next.hex).map((v, k) => (
            <label key={k}>
              {'RGB'[k]}
              <input
                type="number"
                min={0}
                max={255}
                value={v}
                onChange={(e) => {
                  const c = rgb(next.hex)
                  c[k] = Number(e.target.value)
                  change({ ...next, hex: hex(c) })
                }}
              />
            </label>
          ))}
        </div>
        {[t.brHue, t.brSat, t.brVal, t.brAlpha].map((label, i) => (
          <label className="br-channel" key={i}>
            {label}
            <input
              type="range"
              min={0}
              max={i ? 100 : 360}
              value={Math.round(hsv[i] ?? next.alpha)}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (i === 3) change({ ...next, alpha: v }, hsv)
                else {
                  const a = hsv.slice()
                  a[i] = v
                  change({ ...next, hex: fromHSV(a[0]!, a[1]!, a[2]!) }, a)
                }
              }}
            />
            <output>
              {Math.round(hsv[i] ?? next.alpha)}
              {i ? '%' : '°'}
            </output>
          </label>
        ))}
        {!!palette.length && (
          <div className="br-recent">
            {t.brRecent}
            {palette.map((c) => (
              <button
                type="button"
                key={c.hex + c.alpha}
                title={c.hex + ' ' + c.alpha + '%'}
                style={{ background: c.hex }}
                onClick={() => change(c)}
              />
            ))}
          </div>
        )}
        <footer>
          <button type="button" onClick={cancel}>
            {t.cancel}
          </button>
          <button className="primary" disabled={!valid}>
            {t.brOK}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
