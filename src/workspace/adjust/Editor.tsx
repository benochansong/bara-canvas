import { openLut } from '../../services/luts'
import { openGrade } from '../../services/grading'
import { hex, fromHex } from '../../core/chroma/text'
import { useState } from 'react'
import { defaults, type Adjustment } from '../../engines/adjust/model'
import { compile, gradient, membership } from '../../engines/adjust/color'
import { filters, gradients } from '../../engines/adjust/presets'
import { rgb } from '../../engines/color/polar'
import type { Histogram } from '../../engines/adjust/histogram'
import { useText, type TextKey } from '../../i18n'
import { patch, useAdjust } from './session'
import { Channel, Pickers, Slider, family, rgbKeys } from './controls'
import { Graph } from './graph'
const css = (rgb: number[]) => 'rgb(' + rgb.slice(0, 3).join(',') + ')'
const strip = (fn: (x: number) => number[]) =>
  'linear-gradient(to right,' +
  Array.from({ length: 73 }, (_, i) => css(fn(i / 72))).join(',') +
  ')'
export function Editor({
  value,
  h,
  update,
  finish,
}: {
  value: Adjustment
  h?: Histogram
  update: (a: Adjustment, now?: boolean) => void
  finish: () => void
}) {
  const t = useText(),
    c = useAdjust((s) => s.channel),
    [position, select] = useState(0)
  const a = structuredClone(value)
  const send = (now = false) => update(structuredClone(a), now)
  function num<T extends object>(
    obj: T,
    key: keyof T,
    label: TextKey,
    min = -100,
    max = 100,
    step = 1,
    prefix = '',
  ) {
    return (
      <Slider
        key={String(key)}
        label={prefix + t[label]}
        v={Number(obj[key])}
        min={min}
        max={max}
        step={step}
        change={(v) => {
          Object.assign(obj, { [key]: v })
          send()
        }}
        finish={finish}
      />
    )
  }
  function flag<T extends object>(obj: T, key: keyof T, label: TextKey) {
    return (
      <label>
        <input
          type="checkbox"
          checked={!!obj[key]}
          onChange={(e) => {
            Object.assign(obj, { [key]: e.target.checked })
            send(true)
          }}
        />
        {t[label]}
      </label>
    )
  }
  const reset = (fn: () => void) => (
    <button
      onClick={() => {
        fn()
        send(true)
      }}
    >
      {t.ajResetChannel}
    </button>
  )
  const swatch = (v: string, change: (s: string) => void) => (
    <input
      type="color"
      aria-label={t.ajColor}
      value={v}
      onChange={(e) => {
        change(e.target.value)
        send(true)
      }}
    />
  )
  const gamma = <T extends { gamma: number }>(p: T) => num(p, 'gamma', 'ajGamma', 0.1, 9.99, 0.01)
  const tonal = <Channel keys={['ajMaster', ...rgbKeys]} />
  switch (a.kind) {
    case 'brightnessContrast':
      return (
        <>
          {num(a, 'brightness', 'ajLight', -150, 150)}
          {num(a, 'contrast', 'ajContrast')}
        </>
      )
    case 'levels': {
      const p = a.channels[c]!
      return (
        <>
          {tonal}
          <h4>{t.ajInputs}</h4>
          {num(p, 'black', 'ajBlack', 0, p.white - 1)}
          {gamma(p)}
          {num(p, 'white', 'ajWhite', p.black + 1, 255)}
          <div className="aj-strip" />
          <h4>{t.ajOutputs}</h4>
          {num(p, 'low', 'ajBlack', 0, 255)}
          {num(p, 'high', 'ajWhite', 0, 255)}
          {reset(() => (a.channels[c] = defaults('levels').channels[c]!))}
          <Pickers list={['black', 'gray', 'white']} />
        </>
      )
    }
    case 'curves':
      return (
        <>
          {tonal}
          <Graph
            key={c}
            h={h}
            points={a.channels[c]!}
            update={(points, now) => {
              a.channels[c] = points
              send(now)
            }}
            finish={finish}
          />
          {reset(() => (a.channels[c] = defaults('curves').channels[c]!))}
        </>
      )
    case 'exposure':
      return (
        <>
          {num(a, 'ev', 'ajexposure', -20, 20, 0.01)}
          {num(a, 'offset', 'ajOffset', -0.5, 0.5, 0.001)}
          {gamma(a)}
        </>
      )
    case 'vibrance':
      return (
        <>
          {num(a, 'vibrance', 'ajvibrance')}
          {num(a, 'saturation', 'ajSat')}
          {num(a, 'skin', 'ajSkin', 0)}
        </>
      )
    case 'hueSaturation': {
      const b = a.bands[a.colorize ? 0 : c]!,
        fn = compile(a)
      const sample = (x: number) => rgb(x * 360, 100, 50, true)
      return (
        <>
          {!a.colorize && <Channel keys={['ajMaster', ...family]} />}
          <div className="aj-strip" style={{ background: strip(sample) }} />
          {!!c && !a.colorize && (
            <div
              className="aj-strip"
              style={{ background: strip((x) => Array(3).fill(membership(x * 360, b) * 255)) }}
            />
          )}
          <div
            className="aj-strip"
            style={{
              background: strip((x) => {
                const [r, g, bl] = sample(x)
                return fn(r, g, bl, 0, 0)
              }),
            }}
          />
          {num(b, 'hue', 'ajHue', -180, 180)}
          {num(b, 'saturation', 'ajSat', a.colorize ? 0 : -100)}
          {num(b, 'lightness', 'ajLum')}
          <label>
            <input
              type="checkbox"
              checked={a.colorize}
              onChange={(e) => {
                a.colorize = e.target.checked
                patch({ channel: 0, pick: undefined })
                if (a.colorize && a.bands[0]!.saturation <= 0) a.bands[0]!.saturation = 35
                send(true)
              }}
            />
            {t.ajColorize}
          </label>
          {!!c && !a.colorize && (
            <>
              <h4>{t.ajRange}</h4>
              {num(b, 'center', 'ajCenter', 0, 360)}
              {num(b, 'left', 'ajStart', 0, 180)}
              {num(b, 'right', 'ajEnd', 0, 180)}
              {num(b, 'softLeft', 'ajSoftL', 0, 180)}
              {num(b, 'softRight', 'ajSoftR', 0, 180)}
              <Pickers list={['ajSample', 'ajMore', 'ajLess']} />
            </>
          )}
        </>
      )
    }
    case 'colorBalance': {
      const b = a.bands[c]!
      return (
        <>
          <Channel keys={['ajShadow', 'ajMiddle', 'ajHighlight']} />
          {num(b, 'red', 'ajRed', -100, 100, 1, t.ajCyan + ' / ')}
          {num(b, 'green', 'ajGreen', -100, 100, 1, t.ajMagenta + ' / ')}
          {num(b, 'blue', 'ajBlue', -100, 100, 1, t.ajYellow + ' / ')}
          {flag(a, 'preserve', 'ajPreserve')}
        </>
      )
    }
    case 'blackWhite':
      return (
        <>
          {family.map((v, i) => num(a.weights, i, v, -200, 300))}
          {flag(a, 'tint', 'ajTint')}
          {a.tint && (
            <>
              {num(a, 'hue', 'ajHue', 0, 360)}
              {num(a, 'saturation', 'ajSat', 0)}
            </>
          )}
          <Pickers list={['ajTarget']} />
        </>
      )
    case 'photoFilter':
      return (
        <>
          <div className="aj-row">
            <select
              aria-label={t.ajFilter}
              value={a.color}
              onChange={(e) => {
                a.color = e.target.value
                send(true)
              }}
            >
              {!filters.some((f) => f.color === a.color) && (
                <option value={a.color}>{a.color}</option>
              )}
              {filters.map((f) => (
                <option key={f.name} value={f.color}>
                  {f.name}
                </option>
              ))}
            </select>
            {swatch(a.color, (v) => (a.color = v))}
          </div>
          {num(a, 'density', 'ajDensity', 0)}
          {flag(a, 'preserve', 'ajPreserve')}
        </>
      )
    case 'channelMixer': {
      const index = a.mono ? 0 : c,
        r = a.rows[index]!
      return (
        <>
          {!a.mono && <Channel keys={rgbKeys} />}
          {num(r, 'red', 'ajRed', -200, 200)}
          {num(r, 'green', 'ajGreen', -200, 200)}
          {num(r, 'blue', 'ajBlue', -200, 200)}
          {num(r, 'constant', 'ajConst', -200, 200)}
          <p>
            {t.ajSum} <b>{r.red + r.blue + r.green}%</b>
          </p>
          {flag(a, 'mono', 'ajMono')}
          {reset(() => (a.rows[index] = defaults('channelMixer').rows[index]!))}
        </>
      )
    }
    case 'lut':
      return (
        <button onClick={() => openLut()}>
          {t.lutStudio} · {a.stack[0]!.table.name}
        </button>
      )
    case 'grade':
      return (
        <button onClick={() => openGrade()}>
          {t.gradeStudio} · {a.name}
        </button>
      )
    case 'colorReplace':
      return (
        <>
          <p>
            {t.ajTipcolorReplace} · {a.criteria}
          </p>
          {a.pairs.map((p) => (
            <div key={p.id} className="aj-row">
              {swatch(hex(p.from), (v) => (p.from = fromHex(v)))} →{' '}
              {swatch(hex(p.to), (v) => (p.to = fromHex(v)))}
            </div>
          ))}
          {num(a, 'tolerance', 'colorTolerance', 0, 500)}
          {num(a, 'softness', 'ajSoftness', 0, 1, 0.01)}
        </>
      )
    case 'gradientMap': {
      if (a.chromaGradient)
        return (
          <>
            <p>
              {t.gradientEdit} · {a.chromaGradient.name}
            </p>
            {flag(a.chromaGradient, 'reverse', 'ajReverse')}
            {num(a.chromaGradient.map, 'strength', 'opacity', 0, 1, 0.01)}
          </>
        )
      const stops = a.stops,
        i = Math.min(position, stops.length - 1),
        p = stops[i]!,
        last = stops.length - 1,
        idx = Math.min(i, last - 1)
      const fn = gradient(stops, a.linear),
        gap = stops[idx + 1]!.x - stops[idx]!.x
      return (
        <>
          <select
            aria-label={t.ajgradientMap}
            value=""
            onChange={(e) => {
              a.stops = gradients[+e.target.value]!.stops
              select(0)
              send(true)
            }}
          >
            <option disabled value="">
              {t.ajgradientMap}
            </option>
            {gradients.map((g, j) => (
              <option key={j} value={j}>
                {g.name}
              </option>
            ))}
          </select>
          <div className="aj-ramp" style={{ background: strip((x) => fn(100 * x)) }}>
            {stops.map((stop, j) => (
              <button
                aria-label={t.ajStops + ' ' + (j + 1)}
                key={j}
                aria-pressed={j === i}
                style={{ left: stop.x + '%', background: stop.color }}
                onClick={() => select(j)}
              />
            ))}
          </div>
          <div className="aj-row">
            {swatch(p.color, (v) => (p.color = v))}
            <select aria-label={t.ajStops} value={i} onChange={(e) => select(+e.target.value)}>
              {stops.map((v, j) => (
                <option key={j} value={j}>
                  {j + 1} · {v.color}
                </option>
              ))}
            </select>
            <button
              disabled={gap < 0.2 || stops.length >= 32}
              onClick={() => {
                const x = stops[idx]!.x + gap / 2,
                  color =
                    '#' +
                    fn(x)
                      .map((n) => Math.round(n).toString(16).padStart(2, '0'))
                      .join('')
                stops.splice(idx + 1, 0, { x, color, mid: 50 })
                select(idx + 1)
                send(true)
              }}
            >
              {t.ajAdd}
            </button>
            <button
              disabled={!i || i === last}
              onClick={() => {
                stops.splice(i, 1)
                select(i - 1)
                send(true)
              }}
            >
              {t.ajRemove}
            </button>
          </div>
          {i > 0 &&
            i < last &&
            num(p, 'x', 'ajPos', stops[i - 1]!.x + 0.01, stops[i + 1]!.x - 0.01, 0.01)}
          {i < last && num(p, 'mid', 'ajMid', 1, 99)}
          {flag(a, 'reverse', 'ajReverse')}
          {flag(a, 'dither', 'ajDither')}
          {flag(a, 'linear', 'ajLinear')}
        </>
      )
    }
    case 'selectiveColor': {
      const b = a.bands[c]!
      return (
        <>
          <Channel keys={[...family, 'ajWhite', 'ajNeutral', 'ajBlack']} />
          <select
            aria-label={t.ajMode}
            value={+a.relative}
            onChange={(e) => {
              a.relative = !!+e.target.value
              send(true)
            }}
          >
            <option value={1}>{t.ajRelative}</option>
            <option value={0}>{t.ajAbsolute}</option>
          </select>
          {num(b, 'cyan', 'ajCyan')}
          {num(b, 'magenta', 'ajMagenta')}
          {num(b, 'yellow', 'ajYellow')}
          {num(b, 'black', 'ajBlack')}
        </>
      )
    }
    case 'threshold':
      return <>{num(a, 'cut', 'ajthreshold', 0, 255)}</>
    case 'posterize':
      return <>{num(a, 'steps', 'ajStopsCount', 2, 256)}</>
    case 'invert':
      return <p>RGB · 255 − RGB</p>
  }
}
