import { useState, type PointerEvent } from 'react'
import { type State, Num, Select, Flag, useLabel } from './ui'
import { useT } from '../chroma/controls'
import {
  basic,
  basicRange,
  contrasts,
  neutralWheel,
  wheels,
  type Wheel,
} from '../../core/chroma/grade/model'
import { balance, contrast, settings } from '../../core/chroma/grade/primary'
import { split, splitNames } from '../../core/chroma/grade/looks'
import { clamp, hue } from '../../core/chroma/math'
export function Primary({ x }: { x: State }) {
  const t = useT(),
    tr = useLabel(),
    { s, edit, ui } = x,
    [wide, extend] = useState(false)
  const p = settings(s),
    presets = ['Daylight', 'Cloudy', 'Shade', 'Tungsten', 'Fluorescent', 'Flash', 'Custom']
  return (
    <>
      <div className="cg-row">
        <button onClick={() => ui({ tool: 'Neutral' })}>{t('Neutral picker', '중립 피커')}</button>
        <button
          onClick={() =>
            edit((s) => {
              s.balance = balance(x.stats.mean)
              s.primary[8] = s.primary[9] = 0
            })
          }
        >
          {t('Auto WB', '자동 화이트 밸런스')}
        </button>
        <button
          onClick={() =>
            edit((s) => {
              s.balance = [1, 1, 1]
              s.primary[8] = s.primary[9] = 0
            })
          }
        >
          {t('Reset WB', '초기화')}
        </button>
      </div>
      <div className="cg-row">
        <small>{t('Relative balance', '상대 보정')}</small>
        <Select
          name="White balance"
          v={presets[6]!}
          list={presets}
          on={(k) =>
            edit((s) => {
              const i = presets.indexOf(k)
              s.primary[8] = [0, 0.15, 0.23, -0.41, -0.15, 0.1, 0][i]!
              s.primary[9] = i === 4 ? 0.17 : 0
              s.balance = [1, 1, 1]
            })
          }
        />
        <Flag name="±10 EV" v={wide} on={extend} />
      </div>
      {basic.map((name, i) => {
        const r = !i && !wide && Math.abs(s.primary[0]!) <= 5 ? 5 : basicRange(i)
        return (
          <Num
            key={name}
            name={name}
            v={s.primary[i]!}
            min={i === 3 ? 0 : -r}
            max={r}
            reset={i === 3 ? 0.18 : 0}
            on={(n) => edit((s) => (s.primary[i] = n))}
          >
            <input
              aria-label={tr(name) + ' ✓'}
              type="checkbox"
              checked={!s.off.includes(name)}
              onChange={() =>
                edit(
                  (s) =>
                    (s.off = s.off.includes(name)
                      ? s.off.filter((k) => k !== name)
                      : s.off.concat(name)),
                )
              }
            />
          </Num>
        )
      })}
      <details>
        <summary>{t('Contrast & tonal ranges', '대비 및 명도 범위')}</summary>
        <Select
          name="Contrast"
          v={s.contrast}
          list={contrasts}
          on={(k) => edit((s) => (s.contrast = k))}
        />
        <Num name="Softness" v={s.soft} min={0} on={(n) => edit((s) => (s.soft = n))} />
        <Flag
          name={t('Keep highlights', '명부 보호')}
          v={s.protectWhite}
          on={(b) => edit((s) => (s.protectWhite = b))}
        />
        <Flag
          name={t('Keep shadows', '암부 보호')}
          v={s.protectBlack}
          on={(b) => edit((s) => (s.protectBlack = b))}
        />
        <svg viewBox="0 0 200 80">
          <path d="M0 80L200 0" stroke="#687482" />
          <polyline
            points={Array.from({ length: 101 }, (_, i) =>
              [2 * i, 80 - 80 * contrast(i / 100, p[3]!, p[2]!, s)].join(','),
            ).join(' ')}
            stroke="#61dffa"
            fill="none"
          />
        </svg>
        {s.zones.map((z, i) => (
          <details key={i}>
            <summary>{tr(basic[i + 4]!)}</summary>
            {(['center', 'range', 'falloff', 'softness'] as const).map((k, j) => (
              <Num
                name={['Center', 'Range', 'Falloff', 'Softness'][j]!}
                key={k}
                min={j === 2 ? 0.1 : j === 1 ? 0.01 : 0}
                max={j === 2 ? 4 : 1}
                v={z[k]}
                on={(n) => edit((s) => (s.zones[i]![k] = n))}
              />
            ))}
          </details>
        ))}
      </details>
      <div className="cg-row">
        <Flag
          name={t('Protect neutral', '무채색 보호')}
          v={s.neutral}
          on={(b) => edit((s) => (s.neutral = b))}
        />
        <Select
          name="Gamut"
          v={x.g.gamut}
          list={['clip', 'reduce']}
          on={(k) => edit((_, g) => (g.gamut = k))}
        />
      </div>
    </>
  )
}
export function Wheels({ x }: { x: State }) {
  const tr = useLabel(),
    { s, edit, u, ui } = x
  function point(e: PointerEvent<HTMLDivElement>, i: number) {
    const b = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - b.left) * 2) / b.width - 1,
      y = 1 - ((e.clientY - b.top) * 2) / b.height
    edit((s) => {
      const o = s.wheels[i]!,
        k = e.shiftKey ? 0.2 : 1
      o.hue = hue((Math.atan2(y, x) * 180) / Math.PI)
      o.strength = clamp(Math.hypot(x, y) * k)
    })
  }
  return (
    <div className="cg-wheels">
      {s.wheels.map((v, i) => {
        const a = (v.hue * Math.PI) / 180
        return (
          <div key={i} className={u.wheel === i ? 'cg-active' : ''}>
            <button onClick={() => ui({ wheel: i, page: 1 })}>{tr(wheels[i]!)}</button>
            <div
              role="slider"
              title={tr(wheels[i]!)}
              aria-label={tr(wheels[i]!) + ' °'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(v.strength * 100)}
              tabIndex={0}
              className="cg-wheel"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                ui({ wheel: i, page: 1 })
                point(e, i)
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e, i)
              }}
              onKeyDown={(e) => {
                if (e.key.startsWith('Arrow')) {
                  e.preventDefault()
                  edit((s) => {
                    const w = s.wheels[i]!,
                      d = e.shiftKey ? 0.1 : 1
                    w.hue = hue(
                      w.hue + d * (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0),
                    )
                    w.strength = clamp(
                      w.strength +
                        d * (e.key === 'ArrowUp' ? 0.01 : e.key === 'ArrowDown' ? -0.01 : 0),
                    )
                  })
                }
              }}
              onDoubleClick={() => edit((s) => (s.wheels[i] = neutralWheel(i)))}
            >
              <i
                style={{
                  left: 50 + v.strength * 49 * Math.cos(a) + '%',
                  top: 50 - v.strength * 49 * Math.sin(a) + '%',
                }}
              />
            </div>
            <small>
              {Math.round(v.hue)}° {Math.round(v.strength * 100)}%
            </small>
          </div>
        )
      })}
    </div>
  )
}
export function WheelControls({ x }: { x: State }) {
  const { u, edit, s, ui } = x,
    i = u.wheel,
    w = s.wheels[i]!,
    t = useT(),
    [id, choose] = useState('0')
  const set = (p: Partial<Wheel>) => edit((s) => Object.assign(s.wheels[i]!, p))
  return (
    <>
      <Select
        name="Color Wheels"
        list={wheels}
        v={wheels[i]!}
        on={(k) => ui({ wheel: wheels.indexOf(k) })}
      />
      <div className="cg-row">
        <Flag name="Enabled" v={w.enabled} on={(enabled) => set({ enabled })} />
        <button onClick={() => edit((s) => (s.wheels[i] = neutralWheel(i)))}>
          {t('Reset wheel', '휠 초기화')}
        </button>
        <button onClick={() => edit((s) => (s.wheels = wheels.map((_, i) => neutralWheel(i))))}>
          {t('Reset all', '모두 초기화')}
        </button>
      </div>
      <Num name="Hue" v={w.hue} min={0} max={360} step={1} on={(hue) => set({ hue })} />
      <Num name="Strength" v={w.strength} min={0} on={(strength) => set({ strength })} />
      <Num
        name="Master"
        v={w.master}
        min={i === 1 ? 0.05 : i === 2 ? 0 : -1}
        max={i === 1 || i === 2 ? 4 : 1}
        reset={i === 1 || i === 2 ? 1 : 0}
        on={(master) => set({ master })}
      />
      {w.rgb.map((n, j) => (
        <Num
          name={['Red', 'Green', 'Blue'][j]!}
          key={j}
          v={n}
          on={(v) => edit((s) => (s.wheels[i]!.rgb[j] = v))}
        />
      ))}
      {i >= 4 && <Num name="Saturation" v={w.sat} on={(sat) => set({ sat })} />}
      {i >= 4 && i <= 6 && (
        <>
          <Num name="Range" v={w.range} min={0} on={(range) => set({ range })} />
          <Num name="Falloff" v={w.falloff} min={0.01} on={(falloff) => set({ falloff })} />
          <button
            onClick={() =>
              ui({ mode: 'Matte', mask: i === 4 ? 'Shadows' : i === 5 ? 'Midtones' : 'Highlights' })
            }
          >
            {t('Tonal mask', '명도 마스크')}
          </button>
        </>
      )}
      <strong>{t('Split toning', '분할 색조')}</strong>
      <div className="cg-row">
        <Select
          name="Split"
          list={splitNames.map((_, i) => String(i))}
          labels={splitNames}
          v={id}
          on={choose}
        />
        <button onClick={() => edit((s) => split(s, +id))}>{t('Use', '사용')}</button>
      </div>
      <Num name="Balance" v={s.mix} on={(n) => edit((s) => (s.mix = n))} />
      <Num
        name="Blend"
        v={s.blending}
        min={0}
        reset={0.5}
        on={(n) => edit((s) => (s.blending = n))}
      />
      <Num
        name="Amount"
        v={s.toneStrength}
        min={0}
        reset={1}
        on={(n) => edit((s) => (s.toneStrength = n))}
      />
      <Flag
        name={t('Preserve luminance', '휘도 유지')}
        v={s.preserve}
        on={(b) => edit((s) => (s.preserve = b))}
      />
    </>
  )
}
