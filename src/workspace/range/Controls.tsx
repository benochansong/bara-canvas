import { useRef, type PointerEvent } from 'react'
import { useText, type TextKey } from '../../i18n'
import { change } from '../../services/range'
import { range, useRange, update } from '../../stores/range'
import {
  hasHue,
  hasSat,
  hasTone,
  curves,
  keying,
  tones,
  spaces,
  type Band,
  type Options,
} from '../../engines/range/settings'
import { sizes } from '../../engines/wand/settings'
import { averages } from '../../engines/color/sample'
import { maximum } from '../../engines/range/membership'
import { polar, wrap } from '../../engines/color/polar'
import { Choice, Flag } from '../color/Controls'
export function Slider({
  name,
  value,
  on,
  max = 100,
  min = 0,
  step = 1,
}: {
  name: string
  value: number
  on: (n: number) => void
  max?: number
  min?: number
  step?: number
}) {
  const set = (x: number) => on(Math.max(min, Math.min(max, Number(x.toFixed(4)))))
  return (
    <div
      className="cr-slider"
      onWheel={(e) => {
        if (document.activeElement === e.target)
          set(value + (e.deltaY < 0 ? step : -step) * (e.shiftKey ? 10 : 1))
      }}
      onKeyDown={(e) => {
        if (e.shiftKey && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault()
          set(value + step * 10 * (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1))
        }
      }}
    >
      <span>{name}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={name}
        onChange={(e) => set(+e.target.value)}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={+value.toFixed(2)}
        aria-label={name}
        onChange={(e) => {
          if (e.target.value !== '') set(+e.target.value)
        }}
      />
    </div>
  )
}
const pos = (a: number, r = 46) => ({
  x: 60 + r * Math.cos((a * Math.PI) / 180),
  y: 60 + r * Math.sin((a * Math.PI) / 180),
})
export function Wheel() {
  const { options: o, samples, index } = useRange(),
    t = useText(),
    drag = useRef('')
  const a = o.angle - o.width / 2,
    b = a + o.width
  function move(e: PointerEvent<SVGSVGElement>) {
    if (!drag.current) return
    const box = e.currentTarget.getBoundingClientRect()
    let h = wrap(
      (Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) *
        180) /
        Math.PI,
    )
    h = Math.round(h / (e.shiftKey ? 15 : 1)) * (e.shiftKey ? 15 : 1)
    const v = range().options,
      lo = v.angle - v.width / 2,
      hi = lo + v.width
    if (drag.current === 'start') {
      const width = wrap(hi - h)
      change({ width, angle: wrap(hi - width / 2) })
    } else if (drag.current === 'end') {
      const width = wrap(h - lo)
      change({ width, angle: wrap(lo + width / 2) })
    } else if (drag.current === 'left') change({ left: Math.min(180, wrap(lo - h)) })
    else if (drag.current === 'right') change({ right: Math.min(180, wrap(h - hi)) })
    else change({ angle: wrap(h) })
  }
  const controls = [
    ['start', a, 47],
    ['end', b, 47],
    ['left', a - o.left, 35],
    ['right', b + o.right, 35],
  ] as const
  return (
    <div className="cr-hue">
      <svg
        viewBox="0 0 120 120"
        aria-label={t.crWheel}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = (e.target as SVGElement).dataset.handle ?? 'center'
          move(e)
        }}
        onPointerMove={move}
        onLostPointerCapture={() => (drag.current = '')}
        onPointerUp={() => (drag.current = '')}
      >
        {Array.from({ length: 120 }, (_, i) => {
          const p = pos(3 * i, 40),
            q = pos(3 * i, 53)
          return (
            <line
              key={i}
              x1={p.x}
              x2={q.x}
              y1={p.y}
              y2={q.y}
              stroke={'hsl(' + 3 * i + ' 86% 55%)'}
              strokeWidth={3.2}
            />
          )
        })}
        {[
          [a - o.left, o.width + o.left + o.right, 35, '#a699ff'],
          [a, o.width, 55, 'white'],
        ].map(([start, width, r, stroke], i) => (
          <circle
            key={i}
            cx={60}
            cy={60}
            r={r}
            fill="none"
            stroke={String(stroke)}
            pathLength={360}
            strokeDasharray={Math.min(360, +width!) + ' 360'}
            strokeWidth={2.2}
            transform={'rotate(' + start + ' 60 60)'}
          />
        ))}
        <line x1={60} y1={60} x2={pos(o.angle, 35).x} y2={pos(o.angle, 35).y} stroke="#fff" />
        {samples.map((s, i) => {
          const h = polar(s.rgba[0], s.rgba[1], s.rgba[2]).h
          if (h === null || !s.enabled) return null
          const p = pos(h, 28)
          return (
            <circle
              key={s.id}
              cx={p.x}
              cy={p.y}
              r={3}
              stroke={index === i ? 'white' : 'black'}
              fill={s.exclude ? '#ff8866' : '#54c8ff'}
            />
          )
        })}
        {controls.map(([k, d, r]) => {
          const p = pos(d, r)
          return (
            <circle
              data-handle={k}
              key={k}
              cx={p.x}
              cy={p.y}
              r={4.6}
              strokeWidth={1.5}
              stroke="#11151c"
              fill={r === 35 ? '#ab99ff' : '#fff'}
            />
          )
        })}
      </svg>
      <div>
        {(['crStart', 'crEnd', 'crCenter', 'crWidth', 'crLeft', 'crRight'] as const).map((k, i) => (
          <label key={k}>
            {t[k]}
            <input
              type="number"
              min={0}
              max={i >= 4 ? 180 : 360}
              value={+[wrap(a), wrap(b), o.angle, o.width, o.left, o.right][i]!.toFixed(2)}
              onChange={(e) => {
                const v = Math.max(0, Math.min(i >= 4 ? 180 : 360, +e.target.value))
                if (i < 2) {
                  const width = wrap(i ? v - a : b - v)
                  change({ width, angle: wrap((i ? a : v) + width / 2) })
                } else change({ [(['angle', 'width', 'left', 'right'] as const)[i - 2]!]: v })
              }}
            />
          </label>
        ))}
      </div>
    </div>
  )
}
export function BandEditor({ name, k }: { name: TextKey; k: 'sat' | 'tone' | 'alpha' }) {
  const t = useText(),
    v = useRange((s) => s.options[k]),
    max = k === 'sat' ? 100 : 255
  return (
    <>
      <h3>
        {t[name]} · 0–{max}
      </h3>
      {(['crMin', 'crMax', 'crLower', 'crUpper'] as const).map((label, i) => (
        <Slider
          key={label}
          name={t[name] + ' · ' + t[label]}
          value={v[i]!}
          max={max}
          on={(x) => {
            const next: Band = [...v]
            next[i] = x
            if (i === 0 && next[1] < x) next[1] = x
            if (i === 1 && next[0] > x) next[0] = x
            change({ [k]: next })
          }}
        />
      ))}
      {k === 'tone' && (
        <Slider
          name={t.crShift}
          min={0}
          max={max - v[1] + v[0]}
          value={v[0]}
          on={(x) => change({ tone: [x, x + v[1] - v[0], v[2], v[3]] })}
        />
      )}
    </>
  )
}
export function Settings() {
  const t = useText(),
    { options: o, samples, radius } = useRange(),
    m = o.mode
  const param = (name: TextKey, k: keyof Options, max = 100, min = 0, step = 1) => (
    <Slider
      name={t[name]}
      value={Number(o[k])}
      min={min}
      step={step}
      max={max}
      on={(x) => change({ [k]: x })}
    />
  )
  const match =
    m === 'crSampled' || m === 'crSkin' || (samples.length > 0 && o.restrict && m !== 'crAlpha')
  const sample = (
    <>
      {param('crFuzz', 'fuzz', 200)}
      <Choice label="crSpace" keys={spaces} value={o.space} on={(space) => change({ space })} />
      {(o.space === 'crWeighted' || o.space === 'crLab') &&
        o.weights.map((v, i) => (
          <Slider
            key={i}
            name={(o.space === 'crLab' ? 'LCH' : 'RGB')[i]! + ' · ' + t.crWeight}
            value={v}
            min={0.01}
            max={3}
            step={0.01}
            on={(x) => {
              const weights: Options['weights'] = [...o.weights]
              weights[i] = x
              change({ weights })
            }}
          />
        ))}
      <small>
        {t.crDifference} · 0 – {+maximum(o).toFixed(2)}
      </small>
      {param('crInner', 'inner')}
    </>
  )
  return (
    <>
      {m === 'crSkin' && <p>{t.crSkinNote}</p>}
      {keying(m) && <p>{t.crKeyNote}</p>}
      {m !== 'crSampled' && m !== 'crSkin' && m !== 'crAlpha' && !!samples.length && (
        <Flag label="crAlg" value={o.restrict} on={(restrict) => change({ restrict })} />
      )}
      {match && sample}
      {!match &&
        ['crHighlights', 'crShadows', 'crMidtones'].includes(m) &&
        param('crFuzz', 'fuzz', 200)}
      {hasHue(m) && (
        <>
          <h3>{t.crHueBin}</h3>
          <Wheel />
          <Flag label="crNeutral" value={o.neutrals} on={(neutrals) => change({ neutrals })} />
        </>
      )}
      {m === 'crAlpha' && (
        <>
          <div className="cr-row">
            {(
              ['crNone', 'crFull', 'crSemi', 'crLowAlpha', 'crMedAlpha', 'crHighAlpha'] as const
            ).map((k, i) => (
              <button
                key={k}
                onClick={() =>
                  change({
                    alpha: [
                      [0, 0, 0, 0],
                      [255, 255, 0, 0],
                      [1, 254, 0, 0],
                      [1, 64, 0, 0],
                      [65, 191, 0, 0],
                      [192, 254, 0, 0],
                    ][i] as Band,
                  })
                }
              >
                {t[k]}
              </button>
            ))}
          </div>
          <BandEditor name="crOpacity" k="alpha" />
        </>
      )}
      {hasSat(m) && (
        <>
          <BandEditor name="crSat" k="sat" />
          <Flag label="crHslSat" value={o.hsl} on={(hsl) => change({ hsl })} />
        </>
      )}
      {hasTone(m) && (
        <>
          <BandEditor name="crLum" k="tone" />
          <Choice label="crLum" value={o.luma} keys={tones} on={(luma) => change({ luma })} />
        </>
      )}
      {keying(m) && param('crSpillLevel', 'spill')}
      <Choice label="crFalloff" value={o.curve} keys={curves} on={(curve) => change({ curve })} />
      {o.curve === 'crPower' && param('crExponent', 'power', 6, 0.1, 0.1)}
      {match && (
        <>
          <h3>{t.crSettings}</h3>
          <Flag label="crLocalized" value={o.localized} on={(localized) => change({ localized })} />
          {o.localized && (
            <>
              <Slider
                name={t.crSettings + (o.pixels ? ' (px)' : ' (%)')}
                value={o.range}
                max={o.pixels ? 12000 : 100}
                on={(v) => change({ range: v })}
              />
              <Flag
                label="crPixels"
                value={o.pixels}
                on={(pixels) => {
                  const d = range().tab!.doc,
                    unit = Math.hypot(d.width, d.height) / 100
                  change({
                    pixels,
                    range: pixels
                      ? Math.round(o.range * unit)
                      : Math.min(100, Math.round(o.range / unit)),
                  })
                }}
              />
              <Choice
                label="crSpatial"
                value={o.spatial}
                keys={curves.filter((k) => k !== 'crPower')}
                on={(spatial) => change({ spatial })}
              />
              {param('crDistance', 'distance')}
              <Flag label="crRadius" value={radius} on={(radius) => update({ radius })} />
            </>
          )}
        </>
      )}
      <h3>{t.crSample}</h3>
      <label>
        {t.cwSize}
        <select
          value={o.size}
          onChange={(e) => change({ size: +e.target.value as Options['size'] })}
        >
          {sizes.map((n) => (
            <option key={n} value={n}>
              {n} × {n} px
            </option>
          ))}
        </select>
      </label>
      {o.size > 1 && (
        <Choice
          label="crSize"
          keys={averages}
          value={o.average}
          on={(average) => change({ average })}
        />
      )}
      <Flag label="mgEffects" value={o.effects} on={(effects) => change({ effects })} />
      {param('selFeather', 'feather', 1000)}
    </>
  )
}
