import { Entry } from '../refine/Entry'
import {
  Check,
  X,
  Settings2,
  FlipHorizontal,
  FlipVertical,
  ArrowLeftRight,
  RotateCcw,
  SquareDashed,
  SquareDashedMousePointer,
  SquaresIntersect,
  SquareMinus,
  SquarePlus,
} from 'lucide-react'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { prefs, ui, setTool, useSelection } from '../../stores/selection'
import {
  active,
  command,
  cancel,
  labels,
  resetTool,
  run,
  soften,
  transform,
} from '../../services/selection'
import { modes, type Mode } from '../../engines/selection/mask'
import { shapes, units, ratios, type Options } from '../../engines/selection/shapes'
import {
  around,
  identity,
  scale,
  shear,
  rotate,
  mapQuad,
  mul,
  rect,
  reference,
  translate,
  bounds,
  type Matrix,
} from '../../engines/transform/matrix'
import { show, startTransform } from './Menus'
const icons = [SquareDashed, SquarePlus, SquareMinus, SquaresIntersect]
export function Num({
  label,
  value,
  set,
  min = -1e5,
  max = 1e5,
}: {
  label: string
  value: number
  set: (v: number) => void
  min?: number
  max?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step="any"
        value={+value.toFixed(3)}
        onChange={(e) => {
          if (e.target.value !== '') set(Math.max(min, Math.min(max, Number(e.target.value))))
        }}
      />
    </label>
  )
}
export function Anchor({ value, on }: { value: number; on: (n: number) => void }) {
  const t = useText()
  return (
    <select
      aria-label={t.selAnchor}
      title={t.selAnchor}
      value={value}
      onChange={(e) => on(+e.target.value)}
    >
      {['↖', '↑', '↗', '←', '⊕', '→', '↙', '↓', '↘'].map((c, i) => (
        <option key={i} value={i}>
          {c}
        </option>
      ))}
    </select>
  )
}
export function Modes({ value, on }: { value: Mode; on: (m: Mode) => void }) {
  const t = useText()
  return (
    <span className="sel-modes">
      {modes.map((m, i) => {
        const Icon = icons[i]!
        return (
          <button
            key={m}
            aria-label={t[labels[m]]}
            title={t[labels[m]]}
            aria-pressed={value === m}
            onClick={() => on(m)}
          >
            <Icon />
          </button>
        )
      })}
    </span>
  )
}
function TransformBar({ tab, matrix }: { tab: Tab; matrix: Matrix }) {
  const t = useText(),
    o = useSelection(),
    m = active(tab)
  if (!m?.count) return <button onClick={cancel}>{t.cancel}</button>
  const q = mapQuad(matrix, rect(m.box, m.box)),
    b = bounds(q),
    center = reference(q, o.anchor)
  const patch = (op: Matrix) => ui({ transform: mul(op, matrix) })
  const change = (op: Matrix) => patch(around(center, op))
  const angle = (Math.atan2(matrix[3], matrix[0]) * 180) / Math.PI
  return (
    <>
      <b>{t.selTransform}</b>
      <Num label="X" value={b.x} set={(v) => patch(translate(v - b.x, 0))} />
      <Num label="Y" value={b.y} set={(v) => patch(translate(0, v - b.y))} />
      <Num label="W" min={1} value={b.width} set={(v) => change(scale(v / b.width, 1))} />
      <Num label="H" min={1} value={b.height} set={(v) => change(scale(1, v / b.height))} />
      <Anchor value={o.anchor} on={(anchor) => ui({ anchor })} />
      <Num label={t.selAngle} value={angle} set={(v) => change(rotate(v - angle))} />
      <label>
        {t.selWarp}
        <input
          type="number"
          min="-85"
          max="85"
          defaultValue={0}
          onBlur={(e) => {
            change(
              shear(Math.tan((Math.max(-85, Math.min(85, +e.target.value)) * Math.PI) / 180), 0),
            )
            e.target.value = '0'
          }}
        />
      </label>
      <button title={t.flipX} onClick={() => change(scale(-1, 1))}>
        <FlipHorizontal />
      </button>
      <button title={t.flipY} onClick={() => change(scale(1, -1))}>
        <FlipVertical />
      </button>
      <select value={o.method} onChange={(e) => ui({ method: e.target.value as typeof o.method })}>
        {(['nearest', 'bilinear', 'highQuality'] as const).map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      <button title={t.normal} onClick={() => ui({ transform: identity })}>
        <RotateCcw />
      </button>
      <Commit on={() => transform(tab)} />
    </>
  )
}
function Commit({ on }: { on: () => unknown }) {
  const t = useText()
  return (
    <>
      <button aria-label={t.cancel} onClick={cancel}>
        <X />
      </button>
      <button className="primary" aria-label={t.smartOK} onClick={() => run(on)}>
        <Check />
      </button>
    </>
  )
}
export function SelectionOptions({ tab }: { tab: Tab }) {
  const t = useText(),
    s = useSelection(),
    o = s.tool,
    one = o.shape === 'selRow' || o.shape === 'selColumn',
    m = active(tab)
  return (
    <div className="options sel-options">
      {s.transform ? (
        <TransformBar tab={tab} matrix={s.transform} />
      ) : s.radius !== undefined ? (
        <>
          <Num
            label={t.selFeather}
            value={s.radius}
            min={0}
            max={1000}
            set={(r) => run(() => soften(tab, r))}
          />
          px
          <input
            type="range"
            min="0"
            max="1000"
            value={s.radius}
            onChange={(e) => run(() => soften(tab, +e.target.value))}
          />
          <Commit on={() => soften(tab, prefs().radius!, true)} />
        </>
      ) : (
        <>
          <SquareDashedMousePointer />
          <select
            aria-label={t.marquee}
            value={o.shape}
            onChange={(e) => setTool({ shape: e.target.value as Options['shape'] })}
          >
            {shapes.map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
          <Modes value={o.mode} on={(mode) => setTool({ mode })} />
          <Entry tab={tab} />
          {!one && (
            <>
              <Num
                label={t.selFeather}
                value={o.feather}
                min={0}
                max={1000}
                set={(feather) => setTool({ feather })}
              />
              {o.shape === 'selEllipse' && (
                <label>
                  <input
                    type="checkbox"
                    checked={o.aa}
                    onChange={(e) => setTool({ aa: e.target.checked })}
                  />
                  {t.selAA}
                </label>
              )}
              <select
                aria-label={t.selSize}
                value={o.style}
                onChange={(e) => setTool({ style: e.target.value as Options['style'] })}
              >
                {(['normal', 'selRatio', 'selSize'] as const).map((k) => (
                  <option value={k} key={k}>
                    {t[k]}
                  </option>
                ))}
              </select>
              {o.style !== 'normal' && (
                <>
                  {o.style === 'selRatio' ? (
                    <select
                      aria-label={t.selRatio}
                      value={o.w + ':' + o.h}
                      onChange={(e) => {
                        const [w, h] = e.target.value.split(':').map(Number)
                        if (w && h) setTool({ w, h }, true)
                      }}
                    >
                      {[...new Set([o.w + ':' + o.h, ...ratios, ...s.ratios])].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : (
                    <>
                      <select
                        value={o.unit}
                        onChange={(e) => setTool({ unit: e.target.value as Options['unit'] })}
                      >
                        {units.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                      <Anchor value={o.anchor} on={(anchor) => setTool({ anchor })} />
                    </>
                  )}
                  <Num label="W" min={0.001} value={o.w} set={(w) => setTool({ w })} />
                  <button title={t.selSize} onClick={() => setTool({ w: o.h, h: o.w })}>
                    <ArrowLeftRight />
                  </button>
                  <Num label="H" min={0.001} value={o.h} set={(h) => setTool({ h })} />
                  {o.style === 'selRatio' && (
                    <button title={t.selCustom} onClick={() => setTool({}, true)}>
                      +
                    </button>
                  )}
                </>
              )}
            </>
          )}
          <button title={t.selMore} aria-label={t.selMore} onClick={() => show('selMore')}>
            <Settings2 />
          </button>
          <button title={t.normal} onClick={resetTool}>
            <RotateCcw />
          </button>
          <button onClick={() => command(tab, 'selAll')}>{t.selAll}</button>
          <button disabled={!m} onClick={() => command(tab, 'selClear')}>
            {t.selClear}
          </button>
          <button disabled={!m} onClick={() => command(tab, 'selInvert')}>
            {t.selInvert}
          </button>
          <button disabled={!m?.count} onClick={() => startTransform(tab)}>
            {t.selTransform}
          </button>
          <button onClick={() => show('selManage')}>{t.selManage}</button>
        </>
      )}
    </div>
  )
}
