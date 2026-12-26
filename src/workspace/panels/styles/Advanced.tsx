import { useState } from 'react'
import { useText, type TextKey } from '../../../i18n'
import { type Fx, type Light, contour } from '../../../engines/styles/model'
import { points, lut, curves, type Point } from '../../../engines/styles/masks'
import type { Layer } from '../../../core/layer/model'
import type { Tab } from '../../../stores/workspace'
import { Color, GradientEdit, Num } from './Fields'
import { Patterns } from './Shelf'
import { ModeList } from '../blending/Selector'
import { seedFor } from '../../../engines/blend/settings'
function Curve({ label, v, set }: { label: string; v: Point[]; set: (v: Point[]) => void }) {
  const t = useText(),
    [active, pick] = useState(0),
    [custom, save] = useState<Point[][]>(() => {
      try {
        return contour
          .array()
          .max(40)
          .parse(JSON.parse(localStorage.getItem('bara.curves') ?? '[]'))
      } catch {
        return []
      }
    })
  const i = Math.min(active, v.length - 1),
    p = v[i]!,
    min = i ? v[i - 1]!.x + 0.1 : 0,
    max = i === v.length - 1 ? 100 : v[i + 1]!.x - 0.1
  const curve = lut(v)
  function move(j: number, change: Partial<Point>) {
    const x =
      j === 0 || j === v.length - 1
        ? v[j]!.x
        : Math.max(v[j - 1]!.x + 0.1, Math.min(v[j + 1]!.x - 0.1, change.x ?? v[j]!.x))
    set(v.map((q, k) => (k === j ? { ...q, ...change, x } : q)))
  }
  function insert(x: number, y: number) {
    if (x < 0 || x > 100 || v.length >= 32 || v.some((p) => Math.abs(p.x - x) < 0.3)) return
    const a = [...v, { x, y }].sort((a, b) => a.x - b.x)
    pick(a.findIndex((p) => p.x === x))
    set(a)
  }
  const [failed, error] = useState(false)
  return (
    <details className="st-curve">
      <summary>{label}</summary>
      <select
        aria-label={t.stPreset}
        value=""
        onChange={(ev) => {
          const n = ev.target.value
          pick(0)
          set(n.startsWith('#') ? custom[Number(n.slice(1))]! : points(n as keyof typeof curves))
        }}
      >
        <option value="" disabled>
          {t.stPreset}
        </option>
        {Object.keys(curves).map((k) => (
          <option key={k}>{k}</option>
        ))}
        {custom.map((_, i) => (
          <option key={i} value={'#' + i}>
            {t.styleUser} {i + 1}
          </option>
        ))}
      </select>
      <svg
        viewBox="-4 -4 108 108"
        aria-label={label}
        onDoubleClick={(ev) => {
          const b = ev.currentTarget.getBoundingClientRect()
          insert(
            Math.round(((ev.clientX - b.x) * 108) / b.width - 4),
            Math.min(100, Math.max(0, 104 - Math.round(((ev.clientY - b.y) * 108) / b.height))),
          )
        }}
      >
        {[0, 25, 50, 75, 100].map((n) => (
          <path
            key={n}
            stroke="#404858"
            strokeWidth=".45"
            d={'M' + n + ' 0v100 M0 ' + n + 'h100'}
          />
        ))}
        <polyline
          fill="none"
          stroke="#7cd3ff"
          points={Array.from(
            { length: 101 },
            (_, x) => x + ',' + (100 - 100 * curve(x / 100)),
          ).join(' ')}
        />
        {v.map((q, j) => (
          <circle
            key={j}
            cx={q.x}
            cy={100 - q.y}
            r={j === i ? 3 : 2.3}
            fill={j === i ? '#55caff' : 'white'}
            onPointerDown={(ev) => {
              pick(j)
              ev.currentTarget.setPointerCapture(ev.pointerId)
            }}
            onPointerMove={(ev) => {
              if (!ev.currentTarget.hasPointerCapture(ev.pointerId)) return
              const b = ev.currentTarget.ownerSVGElement!.getBoundingClientRect()
              move(j, {
                x: Math.round(((ev.clientX - b.x) * 108) / b.width - 4),
                y: Math.min(
                  100,
                  Math.max(0, 104 - Math.round(((ev.clientY - b.y) * 108) / b.height)),
                ),
              })
            }}
          />
        ))}
      </svg>
      <Num
        label={t.stInput}
        v={p.x}
        min={i ? min : 0}
        max={i === 0 ? 0 : i === v.length - 1 ? 100 : max}
        set={(x) => move(i, { x })}
      />
      <Num label={t.stOutput} v={p.y} set={(y) => move(i, { y })} />
      <div className="st-actions">
        <label>
          <input
            type="checkbox"
            checked={!!p.smooth}
            onChange={() => move(i, { smooth: !p.smooth })}
          />
          {p.smooth ? t.stCorner : t.stNormal}
        </label>
        <button
          onClick={() => {
            const a = v[i === v.length - 1 ? i - 1 : i]!,
              b = v[i === v.length - 1 ? i : i + 1]!
            insert((a.x + b.x) / 2, (a.y + b.y) / 2)
          }}
        >
          + {t.styleAdd}
        </button>
        <button
          disabled={!i || i === v.length - 1}
          onClick={() => set(v.filter((_, j) => j !== i))}
        >
          {t.styleRemove}
        </button>
        <button onClick={() => set(v.map((p) => ({ ...p, y: 100 - p.y })))}>{t.stFlip}</button>
        <button onClick={() => set(points('Linear'))}>{t.styleReset}</button>
        <button
          disabled={custom.length >= 40}
          onClick={() => {
            try {
              localStorage.setItem('bara.curves', JSON.stringify([...custom, v]))
              save([...custom, v])
            } catch {
              error(true)
            }
          }}
        >
          {t.save}
        </button>
      </div>
      {failed && <p role="alert">{t.styleError}</p>}
    </details>
  )
}
export function Advanced({
  e,
  patch,
  light,
  setLight,
  tab,
  l,
  hasStroke,
}: {
  e: Fx
  patch: (v: Record<string, unknown>) => void
  light: Light
  setLight: (l: Light) => void
  tab: Tab
  l: Layer
  hasStroke: boolean
}) {
  const t = useText()
  if (!('size' in e)) return null
  const lightOn = 'global' in e && e.global
  const num = (key: string, label: string, value: number, max = 100, unit = '%', min = 0) => (
    <Num label={label} min={min} max={max} unit={unit} v={value} set={(n) => patch({ [key]: n })} />
  )
  const check = (key: string, label: string, value: boolean) => (
    <label>
      <input type="checkbox" checked={value} onChange={() => patch({ [key]: !value })} />
      {label}
    </label>
  )
  function choice(
    key: string,
    label: string,
    value: string,
    options: (TextKey | 'gradient' | 'pattern')[],
  ) {
    return (
      <label>
        {label}
        <select value={value} onChange={(ev) => patch({ [key]: ev.target.value })}>
          {options.map((k) => (
            <option key={k} value={k}>
              {k === 'solid'
                ? t.styleColor
                : k === 'center'
                  ? t.stCenter
                  : k === 'smooth'
                    ? t.stSmooth
                    : k === 'gradient'
                      ? t.styleGrad
                      : k === 'pattern'
                        ? t.stylePat
                        : t[k]}
            </option>
          ))}
        </select>
      </label>
    )
  }
  return (
    <>
      {e.type === 'bevel' && (
        <>
          {choice('style', t.stBevel, e.style, [
            'innerBevel',
            'outerBevel',
            'emboss',
            'pillow',
            'strokeEmboss',
          ])}
          {e.style === 'strokeEmboss' && !hasStroke && <p role="alert">{t.needStroke}</p>}
          {choice('technique', t.stTech, e.technique, ['smooth', 'chiselHard', 'chiselSoft'])}
          {num('depth', t.stDepth, e.depth, 1000, '%', 1)}
          {check('down', t.stDown, e.down)}
          {num('soften', t.stSoften, e.soften, 100, 'px')}
        </>
      )}
      {num('size', t.stSize, e.size, 1000, 'px', e.type === 'stroke' ? 1 : 0)}
      {e.type === 'stroke' &&
        choice('position', t.stPos, e.position, ['outside', 'inside', 'center'])}
      {'fill' in e &&
        choice(
          'fill',
          t.stFill,
          e.fill,
          e.type === 'stroke' ? ['solid', 'gradient', 'pattern'] : ['solid', 'gradient'],
        )}
      {'color' in e && (!('fill' in e) || e.fill === 'solid') && (
        <Color value={e.color} set={(color) => patch({ color })} />
      )}
      {e.type === 'stroke' && e.fill === 'gradient' && e.chromaGradient && (
        <p>
          {t.gradientEdit} · {e.chromaGradient.name}
        </p>
      )}
      {'fill' in e && e.fill === 'gradient' && !(e.type === 'stroke' && e.chromaGradient) && (
        <GradientEdit g={e.gradient} set={(gradient) => patch({ gradient })} />
      )}
      {'global' in e && check('global', t.stLight, e.global)}
      {'angle' in e && e.type !== 'stroke' && (
        <Num
          label={t.styleAngle}
          v={lightOn ? light.angle : e.angle}
          unit="°"
          max={360}
          set={(angle) => (lightOn ? setLight({ ...light, angle }) : patch({ angle }))}
        />
      )}
      {'distance' in e && num('distance', t.stDistance, e.distance, 3000, 'px')}
      {'spread' in e &&
        num(
          'spread',
          e.type === 'innerShadow' || e.type === 'innerGlow' ? t.stChoke : t.stSpread,
          e.spread,
        )}
      {'range' in e && (
        <>
          {choice('technique', t.stTech, e.technique, ['softer', 'precise'])}
          {'source' in e && choice('source', t.stSource, e.source, ['edge', 'center'])}
          {num('range', t.stRange, e.range, 100, '%', 1)}
          {num('jitter', t.stJitter, e.jitter)}
        </>
      )}
      {e.type === 'dropShadow' && check('knockout', t.stKnock, e.knockout)}
      {e.type === 'satin' && check('invert', t.stFlip, e.invert)}
      {e.type === 'bevel' && (
        <>
          <Num
            label={t.styleAltitude}
            max={90}
            unit="°"
            v={lightOn ? light.altitude : e.altitude}
            set={(altitude) => (lightOn ? setLight({ ...light, altitude }) : patch({ altitude }))}
          />
          <Curve label={t.stGloss} v={e.gloss} set={(gloss) => patch({ gloss })} />
          {(['highlight', 'shadow'] as const).map((k) => (
            <fieldset key={k}>
              <legend>{k === 'highlight' ? t.stHL : t.stShadow}</legend>
              <label>
                {t.blend}
                <select
                  value={k === 'highlight' ? e.highlightMode : e.shadowMode}
                  onChange={(ev) => patch({ [k + 'Mode']: ev.target.value })}
                >
                  <ModeList />
                </select>
              </label>
              <Color value={e[k]} set={(color) => patch({ [k]: color })} />
              {k === 'highlight' ? num('high', t.opacity, e.high) : num('low', t.opacity, e.low)}
            </fieldset>
          ))}
          {check('texture', t.stTexture, e.texture)}
          {e.texture && (
            <>
              {num('textureDepth', t.stDepth, e.textureDepth, 1000, '%', -1000)}
              {check('invert', t.stFlip, e.invert)}
            </>
          )}
        </>
      )}
      {((e.type === 'bevel' && e.texture) || (e.type === 'stroke' && e.fill === 'pattern')) && (
        <Patterns tab={tab} l={l} value={e.pattern} set={(pattern) => patch({ pattern })} />
      )}
      {((e.type === 'bevel' && e.texture) ||
        (e.type === 'stroke' &&
          e.fill !== 'solid' &&
          !(e.fill === 'gradient' && e.chromaGradient))) && (
        <>
          {e.type === 'stroke' && num('angle', t.styleAngle, e.angle, 360, '°')}
          {num('scale', t.styleScale, e.scale, 1000, '%', 1)}
          {num('x', 'X', e.x, 100000, 'px', -100000)}
          {num('y', 'Y', e.y, 100000, 'px', -100000)}
          {check('linked', t.styleLink, e.linked)}
          <button onClick={() => patch({ x: 0, y: 0 })}>{t.styleResetAlign}</button>
        </>
      )}
      {check('aa', t.stAA, e.aa)}
      {'contour' in e && (
        <Curve label={t.stContour} v={e.contour} set={(contour) => patch({ contour })} />
      )}
      {'noise' in e && (
        <>
          {num('noise', t.stNoise, e.noise)}
          <label>
            {t.stSeed}
            <input
              type="number"
              min={0}
              max={4294967295}
              value={e.seed ?? seedFor(e.id)}
              onChange={(ev) => {
                const n = ev.target.valueAsNumber
                if (Number.isInteger(n) && n >= 0 && n <= 4294967295) patch({ seed: n })
              }}
            />
          </label>
        </>
      )}
    </>
  )
}
