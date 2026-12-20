import { LinkSwitch } from '../panels/layers/Relations'
import { useState } from 'react'
import { Check, X, RotateCcw, Link2, Move, Settings2 } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import {
  apply,
  cancel,
  change,
  modes,
  move,
  numeric,
  presets,
  preview,
  recordLayout,
  resetSession,
  runPreset,
  safe,
  setQuality,
  setting,
  start,
  useMove,
  type Session,
} from '../../engines/transform/session'
import { alignments, arrange, targets, type Relative } from '../../engines/transform/selection'
import { identity, reference, decompose } from '../../engines/transform/matrix'
import { samplingStats } from '../../engines/transform/sampling'
import { metrics } from '../../engines/transform/pointer'
import type { MenuItem } from '../menus/MenuBar'
import './transform.css'

export function moveMenus(tab?: Tab): MenuItem[] {
  const disabled = !tab || !!tab.pending || !targets(tab, true).canTransform
  return [
    { key: 'freeTransform', run: () => start(), disabled, shortcut: 'Ctrl+Alt+T', divider: true },
    ...modes.slice(1).map((key) => ({ key, run: () => start(key), disabled })),
    ...presets.map((key) => ({ key, run: () => runPreset(key), disabled })),
    {
      key: 'alignLayers',
      run: () => change({ panel: 'alignLayers' }),
      disabled: disabled || !!move().active,
    },
    { key: 'movePrefs', run: () => change({ panel: 'movePrefs' }) },
    { key: 'transformInfo', run: () => change({ panel: 'transformInfo' }) },
  ]
}
function NumberField({
  id,
  label,
  value,
  disabled,
  on,
}: {
  id: string
  label: string
  value: number
  disabled?: boolean
  on: (v: number) => void
}) {
  const rounded = +value.toFixed(4)
  const [draft, set] = useState<string>()
  return (
    <label title={label}>
      {label}
      <input
        aria-label={id}
        type="number"
        disabled={disabled}
        step="any"
        value={draft ?? rounded}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => set(e.target.value)}
        onBlur={() => {
          if (draft !== undefined && draft.trim() && Number(draft) !== rounded)
            safe(() => on(Number(draft)))
          set(undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            set(undefined)
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault()
            set(
              String(
                Number(draft ?? rounded) * 1 +
                  (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1),
              ),
            )
          }
        }}
      />
    </label>
  )
}
export function TransformFields({ s, details = false }: { s: Session; details?: boolean }) {
  const t = useText(),
    prefs = useMove((v) => v.settings),
    d = decompose(s.quad)
  const leaves = targets(s.draft, true).leaves,
    quality = leaves[0]?.interpolation ?? 'automatic'
  const projected = leaves.some((l) => l.projection)
  const field = (id: string, label: string, v: number, disabled = false) => (
    <NumberField
      key={id}
      id={id}
      label={label}
      value={v}
      disabled={disabled}
      on={(n) => change({ active: numeric(s, id, n), problem: undefined })}
    />
  )
  return (
    <>
      <div className="reference" aria-label={t.transformPivot}>
        {Array.from({ length: 9 }, (_, i) => {
          const p = reference(s.quad, i)
          return (
            <button
              key={i}
              title={t.transformPivot + ' ' + (i + 1)}
              aria-pressed={Math.hypot(p.x - s.pivot.x, p.y - s.pivot.y) < 0.0001}
              onClick={() =>
                safe(() => change({ active: preview(s, identity, 'freeTransform', p, true) }))
              }
            />
          )
        })}
      </div>
      {field('x', 'X', s.pivot.x)}
      {field('y', 'Y', s.pivot.y)}
      {!projected && (
        <>
          {field('w', 'W', d.width)}
          <button
            title={t.lockRatio}
            aria-label={t.lockRatio}
            aria-pressed={prefs.lockRatio}
            onClick={() => setting({ lockRatio: !prefs.lockRatio })}
          >
            <Link2 />
          </button>
          {field('h', 'H', d.height)}
          {field('rotation', '∠°', d.rotation)}
          {field('sx', 'ΔX %', 100)}
          {field('sy', 'ΔY %', 100)}
          {field('kx', '↔°', d.skew)}
          {field('ky', 'Δ↕°', 0)}
        </>
      )}
      <select
        aria-label={t.transformQuality}
        value={quality}
        onChange={(e) => safe(() => setQuality(s, e.target.value as typeof quality))}
      >
        {(['automatic', 'nearest', 'bilinear', 'highQuality'] as const).map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      {details && (
        <>
          {field('px', 'P X', s.pivot.x)}
          {field('py', 'P Y', s.pivot.y)}
        </>
      )}
      {(details || projected) &&
        s.quad.flatMap((p, i) =>
          (['x', 'y'] as const).map((k) => field('corner' + i + k, i + 1 + k.toUpperCase(), p[k])),
        )}
    </>
  )
}
export function TransformProperties({ tab }: { tab: Tab }) {
  const t = useText(),
    active = useMove((s) => s.active)
  const shape = targets(tab)
  if (!shape.leaves.length) return null
  return (
    <div className="transform-props">
      {active ? (
        <TransformFields s={active} details />
      ) : (
        <>
          <span>
            X {shape.area.x.toFixed(2)} · Y {shape.area.y.toFixed(2)} ·{' '}
            {shape.area.width.toFixed(2)} × {shape.area.height.toFixed(2)}
          </span>
          <button disabled={!shape.canTransform} onClick={() => start()}>
            {t.transformProps}…
          </button>
        </>
      )}
    </div>
  )
}
export function MoveOptions({ tab }: { tab?: Tab }) {
  const t = useText(),
    { active: s, settings: p } = useMove()
  const disabled = !tab || !targets(tab).allowed
  return (
    <div className="options move-options">
      {s ? (
        <>
          <select
            aria-label={t.transformMode}
            value={s.mode}
            onChange={(e) => start(e.target.value as typeof s.mode)}
          >
            {modes.map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
          <div className="number-strip">
            <TransformFields s={s} />
          </div>
          <button title={t.resetTransform} aria-label={t.resetTransform} onClick={resetSession}>
            <RotateCcw />
          </button>
          <button title={t.cancelTransform} aria-label={t.cancelTransform} onClick={cancel}>
            <X />
          </button>
          <button
            className="primary"
            title={t.applyTransform}
            aria-label={t.applyTransform}
            onClick={() => safe(() => apply())}
          >
            <Check />
          </button>
        </>
      ) : (
        <>
          <Move />
          {tab && <LinkSwitch tab={tab} />}
          <label>
            {t.autoSelect}
            <select
              value={p.pick}
              onChange={(e) => setting({ pick: e.target.value as typeof p.pick })}
            >
              {(['pickOff', 'layer', 'pickGroup'] as const).map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
          {(['controlsBox', 'snapEnabled', 'smartGuides'] as const).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={p[k]} onChange={() => setting({ [k]: !p[k] })} />
              {t[k]}
            </label>
          ))}
          <button
            disabled={disabled || !tab || !targets(tab, true).canTransform}
            onClick={() => start()}
          >
            {t.freeTransform}
          </button>
          <button disabled={disabled} onClick={() => change({ panel: 'alignLayers' })}>
            {t.alignLayers}…
          </button>
          <button
            title={t.movePrefs}
            aria-label={t.movePrefs}
            onClick={() => change({ panel: 'movePrefs' })}
          >
            <Settings2 />
          </button>
        </>
      )}
    </div>
  )
}
export function MoveDialog() {
  const { next, panel, settings: p } = useMove(),
    tab = useWorkspace(current),
    t = useText()
  const [relative, by] = useState<Relative>('documentArea'),
    [gap, setGap] = useState('')
  const dismiss = () => change({ panel: undefined, next: undefined })
  if (next)
    return (
      <Dialog title={t.freeTransform} dismiss={dismiss}>
        <p>{t.finishTransform}</p>
        <footer>
          <button onClick={dismiss}>{t.continueEditing}</button>
          <button
            onClick={() => {
              cancel()
              next()
            }}
          >
            {t.cancelTransform}
          </button>
          <button
            className="primary"
            onClick={() =>
              safe(() => {
                apply()
                next()
              })
            }
          >
            {t.applyTransform}
          </button>
        </footer>
      </Dialog>
    )
  if (!panel) return null
  return (
    <Dialog title={t[panel]} dismiss={dismiss}>
      <div className="transform-form">
        {panel === 'movePrefs' ? (
          <>
            {(['snapPixels', 'showPivot', 'showMeasure', 'lockRatio'] as const).map((k) => (
              <label key={k}>
                <input type="checkbox" checked={p[k]} onChange={() => setting({ [k]: !p[k] })} />
                {t[k]}
              </label>
            ))}
            {(['nudge', 'bigNudge', 'minAlpha', 'angleStep', 'snapDistance'] as const).map((k) => (
              <NumberField
                key={k}
                id={t[k]}
                value={p[k]}
                label={t[k]}
                on={(v) => setting({ [k]: v })}
              />
            ))}
            <label>
              {t.guideColor}
              <input
                type="color"
                value={p.guideColor}
                onChange={(e) => setting({ guideColor: e.target.value })}
              />
            </label>
          </>
        ) : panel === 'transformInfo' ? (
          <pre>
            {JSON.stringify(
              { ms: metrics, ...samplingStats(), targets: tab?.selected.length },
              null,
              2,
            )}
          </pre>
        ) : (
          tab && (
            <>
              <label>
                {t.transformBy}
                <select value={relative} onChange={(e) => by(e.target.value as Relative)}>
                  {(['documentArea', 'selectionArea', 'keyLayer'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.gapSize}
                <input type="number" value={gap} onChange={(e) => setGap(e.target.value)} />
              </label>
              {alignments.map((k, i) => (
                <button
                  key={k}
                  disabled={i >= 7 && targets(tab).roots.length < 3}
                  onClick={() =>
                    safe(() => {
                      const result = arrange(tab, k, relative, gap.trim() ? Number(gap) : undefined)
                      if (result.overlap && !window.confirm(t.overlapGap)) return
                      recordLayout(tab, result.state, k)
                    })
                  }
                >
                  {t[k]}
                </button>
              ))}
            </>
          )
        )}
      </div>
      <footer>
        <button onClick={dismiss}>{t.close}</button>
      </footer>
    </Dialog>
  )
}
