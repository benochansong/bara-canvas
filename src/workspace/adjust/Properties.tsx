import { useEffect, useLayoutEffect, useState } from 'react'
import { Eye, EyeOff, RotateCcw, Copy, ClipboardPaste, ArrowDownToLine } from 'lucide-react'
import { LayerTree } from '../../core/layer/tree'
import { defaults, type Adjustment } from '../../engines/adjust/model'
import type { AdjustmentLayer } from '../../engines/adjust/render'
import { analyze, sources, type Source } from '../../engines/adjust/input'
import { auto, automatics, summary, type Histogram } from '../../engines/adjust/histogram'
import type { Tab } from '../../stores/workspace'
import { useText, type TextKey } from '../../i18n'
import { notice } from '../../services/lifecycle'
import { editAdjustment } from '../../services/adjustments'
import type { MenuItem } from '../menus/MenuBar'
import { perform } from '../panels/layers/actions'
import { SymbolIcon } from './chooser'
import {
  cancel,
  attempt,
  patch,
  fresh,
  insert,
  draft,
  finish,
  useAdjust,
  modes,
  scopes,
} from './session'
import { Plot } from './graph'
import { Editor } from './Editor'
import { Choices, rgbKeys } from './controls'
import { Looks } from './looks'
import './style.css'

const channels = [...rgbKeys, 'ajLuma', 'ajComposite', 'ajOverlay'] as const
function Distribution({ h, tab, l }: { h?: Histogram; tab: Tab; l: AdjustmentLayer }) {
  const t = useText(),
    [channel, set] = useState(5),
    [low, black] = useState(0.5),
    [high, white] = useState(0.5)
  const bins = h?.bins[Math.min(4, channel)]
  return (
    <>
      <svg
        className="aj-hist"
        viewBox="0 0 256 256"
        preserveAspectRatio="none"
        aria-label={t.ajHist}
      >
        <Plot h={h} channel={channel} />
      </svg>
      <details>
        <summary>
          {t.ajHist} · {h ? h.count.toLocaleString() : '…'} px
        </summary>
        <Choices
          label="ajChannel"
          items={channels}
          value={channels[channel]!}
          on={(v) => set(channels.indexOf(v))}
        />
        {bins && (
          <div className="aj-data">
            {Object.entries(summary(bins)).map(([key, n]) => (
              <span key={key}>
                {t[key as TextKey] ?? key}{' '}
                <b>
                  {n}
                  {key.endsWith('Clip') ? '%' : ''}
                </b>
              </span>
            ))}
          </div>
        )}
      </details>
      <details>
        <summary>{t.ajAuto}</summary>
        <div className="aj-row">
          {[
            [t.ajLowClip, low, black],
            [t.ajHighClip, high, white],
          ].map(([label, v, on]) => (
            <label key={String(label)}>
              {String(label)} %
              <input
                type="number"
                value={Number(v)}
                min={0}
                max={20}
                step={0.1}
                onChange={(e) => {
                  if (typeof on === 'function') on(Math.max(0, Math.min(20, +e.target.value)))
                }}
              />
            </label>
          ))}
        </div>
        <div className="aj-grid">
          {automatics.map((op) => (
            <button
              disabled={!h}
              key={op}
              onClick={() => {
                const v = h && auto(h, op, low, high)
                if (!v) return notice(t.ajFlat)
                if (v.kind === l.adjustment.kind) attempt(() => editAdjustment(tab, l, v, 'ajAuto'))
                else insert(tab, [v], undefined, 'ajAuto')
              }}
            >
              {t[op]}
            </button>
          ))}
        </div>
        <p>{t.ajSwap}</p>
      </details>
    </>
  )
}
export function AdjustmentProperties({
  tab,
  l,
  menu,
}: {
  tab: Tab
  l: AdjustmentLayer
  menu: MenuItem[]
}) {
  const [initial] = useState(l.adjustment)
  const s = useAdjust(),
    t = useText(),
    { doc } = tab
  const [source, change] = useState<Source>('ajIn'),
    [exact, full] = useState(false),
    [h, result] = useState<Histogram>()
  const pending = s.draft?.layer === l ? s.draft.value : undefined
  const value = pending ?? l.adjustment,
    kind = value.kind
  const clip = menu.find((m) => m.key === 'clipToggle')
  const locked = !new LayerTree(doc.layers).allowed(l, 'effects') || !!tab.pending || !!tab.solo
  useLayoutEffect(() => {
    patch({
      ...fresh,
      channel: kind === 'colorBalance' ? 1 : 0,
      session: tab.session,
      id: l.id,
      initial,
    })
    const abort = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      cancel()
      patch({ mode: 'ajAfter' })
    }
    window.addEventListener('keydown', abort, true)
    return () => {
      window.removeEventListener('keydown', abort, true)
      patch({ ...fresh, id: undefined, session: undefined, initial: undefined })
    }
  }, [l.id, tab.session, kind, initial])
  useEffect(() => {
    cancel()
  }, [doc])
  const output = source === 'ajIn' ? undefined : pending
  useEffect(() => {
    const ctrl = new AbortController()
    result(undefined)
    const timer = setTimeout(() => {
      const frame = output
        ? {
            ...doc,
            layers: doc.layers.map((p) =>
              p.id === l.id && p.type === 'adjustment' ? { ...p, adjustment: output } : p,
            ),
          }
        : doc
      void analyze(frame, l.id, source, exact, ctrl.signal)
        .then((r) => {
          if (!ctrl.signal.aborted) result(r)
        })
        .catch(() => {
          if (!ctrl.signal.aborted) notice(t.canvasError)
        })
    }, 85)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [doc, l.id, output, source, exact, t])
  function update(v: Adjustment, now?: boolean) {
    draft(l, v)
    if (now) finish(tab, l)
  }
  const button = (
    key: TextKey,
    icon: React.ReactNode,
    run: () => void,
    disabled = false,
    on?: boolean,
  ) => (
    <button title={t[key]} aria-label={t[key]} disabled={disabled} aria-pressed={on} onClick={run}>
      {icon}
    </button>
  )
  if (s.id !== l.id || s.session !== tab.session) return null
  return (
    <div className="aj">
      <header>
        <SymbolIcon kind={kind} />
        <strong>{t[`aj${kind}`]}</strong>
        {button(
          'ajVisible',
          l.visible ? <Eye /> : <EyeOff />,
          () => perform({ kind: 'attributes', values: { visible: !l.visible } }, [l.id]),
          !!tab.solo,
          l.visible,
        )}
        {button(
          'clipToggle',
          <ArrowDownToLine />,
          () => clip?.run?.(),
          !clip || !!clip.disabled,
          !!l.clip,
        )}
        {button(
          'ajReset',
          <RotateCcw />,
          () => attempt(() => editAdjustment(tab, l, defaults(kind), 'ajReset')),
          locked,
        )}
        {button('ajCopy', <Copy />, () => patch({ copied: value }))}
        {button(
          'ajPaste',
          <ClipboardPaste />,
          () => attempt(() => s.copied && editAdjustment(tab, l, s.copied, 'ajPaste')),
          locked || s.copied?.kind !== kind,
        )}
      </header>
      <div className="aj-row">
        <Choices label="ajView" items={modes} value={s.mode} on={(mode) => patch({ mode })} />
        <Choices label="ajScope" items={scopes} value={s.scope} on={(scope) => patch({ scope })} />
      </div>
      <button
        className="aj-hold"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          patch({ hold: true })
        }}
        onLostPointerCapture={() => patch({ hold: false })}
        onKeyDown={(e) => {
          if (e.key === ' ') patch({ hold: true })
        }}
        onKeyUp={() => patch({ hold: false })}
        onBlur={() => patch({ hold: false })}
      >
        {t.ajHold}
      </button>
      <fieldset disabled={locked}>
        <Looks tab={tab} layer={l} />
        <section>
          <div className="aj-row">
            <Choices label="ajHist" items={sources} value={source} on={change} />
            <label>
              <input
                type="checkbox"
                checked={exact || Math.max(doc.width, doc.height) <= 512}
                disabled={Math.max(doc.width, doc.height) <= 512}
                onChange={(e) => full(e.target.checked)}
              />
              {exact || Math.max(doc.width, doc.height) <= 512 ? t.ajExact : t.ajApprox}
            </label>
          </div>
          <Distribution h={h} tab={tab} l={l} />
        </section>
        <section>
          <Editor value={value} h={h} update={update} finish={() => finish(tab, l)} />
        </section>
      </fieldset>
    </div>
  )
}
