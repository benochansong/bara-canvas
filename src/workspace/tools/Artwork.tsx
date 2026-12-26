import { library } from '../../stores/chroma'
import { hex, fromHex } from '../../core/chroma/text'
import { mix } from '../../core/chroma/mix'
import { useLocale } from '../../i18n'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { at } from '../../engines/selection/mask'
import { fit } from '../../engines/channels/pixels'
import { check, MAX_LAYERS, MAX_DECODED } from '../../engines/file/project/limits'
import { useText } from '../../i18n'
import { output } from '../../services/channels'
import { resources } from '../../services/resources'
import { errorMessage } from '../../services/lifecycle'
import { useInk } from '../../stores/brush'
import type { Tab } from '../../stores/workspace'
import './artwork.css'

export type ArtworkKind = 'type' | 'shape' | 'gradient'
type Paint = {
  kind: ArtworkKind
  text: string
  primary: string
  secondary: string
  x: number
  y: number
  w: number
  h: number
  size: number
  angle: number
  round: boolean
  stroke: number
  bold: boolean
}

function draw(c: HTMLCanvasElement, t: Tab, p: Paint, small: boolean) {
  const { width, height, marquee } = t.doc
  const s = small ? fit(t.doc, 420) : t.doc
  c.width = s.width
  c.height = s.height
  const g = c.getContext('2d')
  check(g, 'canvasError')
  g.scale(s.width / width, s.height / height)
  g.fillStyle = p.primary
  const cx = (p.x * width) / 100,
    cy = (p.y * height) / 100
  if (p.kind === 'gradient') {
    const r = (p.angle * Math.PI) / 180
    const span = Math.abs(width * Math.cos(r)) + Math.abs(height * Math.sin(r))
    const dx = (Math.cos(r) * span) / 2,
      dy = (Math.sin(r) * span) / 2
    const gradient = p.round
      ? g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(width, height) / 2)
      : g.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy)
    gradient.addColorStop(0, p.primary)
    const { gradient: mode, mapping } = library().prefs
    if (mode !== 'rgb') {
      const a = fromHex(p.primary),
        b = fromHex(p.secondary)
      for (let i = 1; i < 256; i++)
        gradient.addColorStop(i / 256, hex(mix(a, b, i / 256, mode, 'shorter', true, mapping)))
    }
    gradient.addColorStop(1, p.secondary)
    g.fillStyle = gradient
    g.fillRect(0, 0, width, height)
  } else if (p.kind === 'shape') {
    const a = (width * p.w) / 200,
      b = (height * p.h) / 200
    if (p.round) {
      g.beginPath()
      g.ellipse(cx, cy, a, b, 0, 0, Math.PI * 2)
      g.fill()
    } else {
      g.beginPath()
      g.rect(cx - a, cy - b, 2 * a, 2 * b)
      g.fill()
    }
    if (p.stroke) {
      g.strokeStyle = p.secondary
      g.lineWidth = p.stroke
      g.stroke()
    }
  } else {
    g.font = (p.bold ? '700 ' : '400 ') + p.size + 'px "Segoe UI", "Malgun Gothic", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(p.text, cx, cy)
  }
  const pixels = g.getImageData(0, 0, s.width, s.height)
  check(!g.isContextLost?.(), 'canvasError')
  const mask = marquee?.active
  if (mask) {
    for (let y = 0, j = 3; y < s.height; y++)
      for (let x = 0; x < s.width; x++, j += 4) {
        pixels.data[j] = Math.round(
          (pixels.data[j]! *
            at(
              mask,
              Math.floor(((x + 0.5) * width) / s.width),
              Math.floor(((y + 0.5) * height) / s.height),
            )) /
            255,
        )
      }
    if (small) g.putImageData(pixels, 0, 0)
  }
  return { width: s.width, height: s.height, data: new Uint8Array(pixels.data.buffer) }
}
export default function Artwork({
  tab,
  kind,
  close,
}: {
  tab: Tab
  kind: ArtworkKind
  close: () => void
}) {
  const ko = useLocale((s) => s.language) === 'ko'
  const t = useText(),
    preview = useRef<HTMLCanvasElement>(null)
  const [p, set] = useState<Paint>(() => ({
    kind,
    primary: useInk.getState().foreground,
    secondary: useInk.getState().background,
    x: 50,
    y: 50,
    w: 60,
    h: 60,
    size: Math.max(1, Math.round(Math.min(tab.doc.width, tab.doc.height) / 8)),
    angle: 0,
    round: false,
    stroke: 0,
    bold: true,
    text: '',
  }))
  const [busy, wait] = useState(false),
    [error, report] = useState('')
  const empty = tab.doc.marquee?.active?.count === 0
  useEffect(() => {
    if (preview.current)
      try {
        draw(preview.current, tab, p, true)
      } catch (e) {
        report(errorMessage(e, 'canvasError'))
      }
  }, [tab, p])
  const range = (
    key: 'x' | 'y' | 'w' | 'h' | 'angle' | 'size' | 'stroke',
    label: string,
    max = 100,
    min = 0,
  ) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        required
        value={p[key] || (min ? '' : 0)}
        onChange={(e) => set({ ...p, [key]: Math.min(max, Math.max(0, Number(e.target.value))) })}
      />
    </label>
  )
  async function apply() {
    const c = document.createElement('canvas')
    wait(true)
    try {
      const d = tab.doc
      check(
        d.layers.length < MAX_LAYERS && resources.bytes(d) + d.width * d.height * 4 <= MAX_DECODED,
        'tooLarge',
      )
      const pixels = draw(c, tab, p, false)
      check(
        pixels.data.some((a, i) => i % 4 === 3 && a > 0),
        'artEmpty',
      )
      const name = kind === 'type' ? p.text.trim().slice(0, 70) : t[kind]
      await output(tab, [{ name, pixels }], 'layer', 'newLayer')
      close()
    } catch (e) {
      report(
        e instanceof Error && e.message === 'artEmpty'
          ? t.artEmpty
          : errorMessage(e, 'canvasError'),
      )
      wait(false)
    } finally {
      c.width = 0
    }
  }
  return (
    <Dialog title={t[kind]} className="artwork" dismiss={busy ? undefined : close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && !empty) void apply()
        }}
      >
        <div className="art-preview">
          <canvas ref={preview} />
        </div>
        <small>{t.artRaster}</small>
        {kind === 'type' && (
          <label>
            {t.artText}
            <input
              type="text"
              value={p.text}
              required
              maxLength={160}
              onChange={(e) => set({ ...p, text: e.target.value })}
            />
          </label>
        )}
        <div className="fields">
          <label>
            {t.color}
            <input
              type="color"
              value={p.primary}
              onChange={(e) => set({ ...p, primary: e.target.value })}
            />
          </label>
          {kind === 'type' ? (
            <>
              {range('size', t.fontSize + ' (px)', 8192, 1)}
              <label>
                {t.artBold}
                <input
                  type="checkbox"
                  checked={p.bold}
                  onChange={(e) => set({ ...p, bold: e.target.checked })}
                />
              </label>
            </>
          ) : (
            <>
              {kind === 'shape' && range('stroke', ko ? '획 (px)' : 'Stroke (px)', 8192)}
              {
                <label>
                  {kind === 'gradient' ? t.artEnd : ko ? '획 색상' : 'Stroke color'}
                  <input
                    type="color"
                    value={p.secondary}
                    onChange={(e) => set({ ...p, secondary: e.target.value })}
                  />
                </label>
              }
              <label>
                {kind === 'shape' ? t.artEllipse : t.radial}
                <input
                  type="checkbox"
                  checked={p.round}
                  onChange={(e) => set({ ...p, round: e.target.checked })}
                />
              </label>
            </>
          )}
        </div>
        <div className="fields">
          {range('x', 'X (%)')}
          {range('y', 'Y (%)')}
          {kind === 'shape' ? (
            <>
              {range('w', t.width + ' (%)', 100, 1)}
              {range('h', t.height + ' (%)', 100, 1)}
            </>
          ) : (
            kind === 'gradient' && !p.round && range('angle', '°', 360)
          )}
        </div>
        {(empty || error) && (
          <div role="alert" className="warning">
            {empty ? t.artEmpty : error}
          </div>
        )}
        <footer>
          <button type="button" onClick={close} disabled={busy}>
            {t.cancel}
          </button>
          <button
            className="primary"
            disabled={busy || empty || (kind === 'type' && !p.text.trim())}
          >
            {t.newLayer}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
