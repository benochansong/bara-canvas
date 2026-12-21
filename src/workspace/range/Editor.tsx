import { useLayoutEffect, useRef, useState } from 'react'
import { X, GripVertical, RotateCcw, Save, ScanEye } from 'lucide-react'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText, useLocale, setLanguage } from '../../i18n'
import { useRange, update } from '../../stores/range'
import { valid, labels } from '../../services/selection'
import { samplePoint, commit, closeRange, change, tool } from '../../services/range'
import {
  defaults,
  views,
  keying,
  setMode,
  modes,
  requires,
  included,
} from '../../engines/range/settings'
import { sources } from '../../engines/magnetic/settings'
import { modes as operations, type Mode } from '../../engines/selection/mask'
import { Choice, Flag } from '../color/Controls'
import { Histogram, Samples, Analysis, Library, PresetList, Droppers } from './Library'
import { Preview, stagePoint } from './Preview'
import { Settings } from './Controls'
import './range.css'
export default function Editor({ tab }: { tab: Tab }) {
  const ref = useRef<HTMLDialogElement>(null),
    offset = useRef<{ x: number; y: number } | null>(null)
  const [overlay, attach] = useState<HTMLCanvasElement | null>(null)
  const t = useText(),
    lang = useLocale((s) => s.language),
    v = useRange(),
    o = v.options
  useLayoutEffect(() => {
    const d = ref.current!
    d.showModal()
    const stop = useWorkspace.subscribe(() => {
      if (!valid(tab)) closeRange()
    })
    const reset = () => {
      d.style.margin = ''
      d.style.left = ''
      d.style.top = ''
    }
    window.addEventListener('resize', reset)
    return () => {
      stop()
      d.close()
      window.removeEventListener('resize', reset)
    }
  }, [tab])
  const live = useWorkspace((s) => s.tabs.find((n) => n.session === tab.session))
  const m = v.result?.mask,
    need = requires(o.mode) && !included(v.samples)
  const tabs = ['crSettings', 'crColors', 'crAnalyze', 'crPresets'] as const
  return (
    <>
      <canvas ref={attach} className="cr-overlay" aria-hidden="true" />
      <dialog
        ref={ref}
        aria-label={t.crTitle}
        className="cr-dialog"
        onCancel={(e) => {
          e.preventDefault()
          closeRange()
        }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget || e.button !== 0) return
          const b = e.currentTarget.getBoundingClientRect()
          if (
            e.clientX >= b.left &&
            e.clientX < b.right &&
            e.clientY >= b.top &&
            e.clientY < b.bottom
          )
            return
          const p = stagePoint(e, live ?? tab)
          if (p) void samplePoint(p, tool(e))
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter' && e.target === e.currentTarget) void commit()
        }}
      >
        <header
          onPointerDown={(e) => {
            if ((e.target as Element).closest('button,select')) return
            const b = ref.current!.getBoundingClientRect()
            offset.current = { x: e.clientX - b.x, y: e.clientY - b.y }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            const a = offset.current,
              d = ref.current
            if (a && d)
              Object.assign(d.style, {
                margin: '0',
                left: Math.max(0, Math.min(innerWidth - d.offsetWidth, e.clientX - a.x)) + 'px',
                top: Math.max(0, Math.min(innerHeight - d.offsetHeight, e.clientY - a.y)) + 'px',
              })
          }}
          onLostPointerCapture={() => (offset.current = null)}
        >
          <GripVertical />
          <h2>{t.crTitle}</h2>
          <small>{t.crAdjust}</small>
          <button onClick={() => setLanguage(lang === 'ko' ? 'en' : 'ko')}>
            {lang === 'ko' ? 'English' : '한국어'}
          </button>
          <button
            onClick={() =>
              change(defaults, [], {
                view: 'crSelection',
                tool: 'crPick',
                panel: 'crSettings',
                main: true,
              })
            }
          >
            <RotateCcw />
            {t.crReset}
          </button>
          <button aria-label={t.close} onClick={closeRange}>
            <X />
          </button>
        </header>
        <div className="cr-top">
          <Choice
            label="crSelect"
            value={o.mode}
            keys={modes}
            on={(mode) =>
              change(
                {
                  ...setMode(mode, o),
                  restrict: requires(mode),
                  localized: requires(mode) && o.localized,
                },
                undefined,
                { panel: 'crSettings' },
              )
            }
          />
          <label>
            {t.crPreset}
            <PresetList />
          </label>
          <Choice
            label="cwSource"
            value={o.source}
            keys={sources}
            on={(source) => change({ source })}
          />
          <label>
            {t.crOperation}
            <select
              value={o.operation}
              onChange={(e) => change({ operation: e.target.value as Mode })}
            >
              {operations.map((k) => (
                <option key={k} value={k}>
                  {t[labels[k]]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="cr-center">
          <div className="cr-left">
            <Preview tab={live ?? tab} overlay={overlay} />
            <Histogram />
          </div>
          <div className="cr-right">
            <Droppers />
            <div className="cr-tabs">
              {tabs.map((k) => (
                <button key={k} aria-pressed={v.panel === k} onClick={() => update({ panel: k })}>
                  {t[k]}
                  {k === 'crColors' ? ' ' + v.samples.length : ''}
                </button>
              ))}
            </div>
            <div key={v.panel} className="cr-body">
              {v.panel === 'crSettings' ? (
                <Settings />
              ) : v.panel === 'crColors' ? (
                <Samples />
              ) : v.panel === 'crAnalyze' ? (
                <Analysis />
              ) : (
                <Library />
              )}
            </div>
          </div>
        </div>
        <div role="status" className="cr-status">
          {v.committing || v.progress !== undefined ? (
            <span>
              {t.selWork} · {Math.round((v.progress ?? 0) * 100)}%
            </span>
          ) : v.error ? (
            <strong>{t[v.error]}</strong>
          ) : need ? (
            <span>{t.crNeed}</span>
          ) : m ? (
            <span>
              {m.count.toLocaleString()} px · {((100 * m.count) / m.width / m.height).toFixed(1)}% ·{' '}
              {t.crCoverage} {(m.sum / 255).toFixed(1)} px
            </span>
          ) : null}
          {v.note && <b>{t[v.note]}</b>}
          {v.result && v.result.scale > 1 && <small>{t.crApprox}</small>}
        </div>
        <footer>
          <Flag label="crInvert" value={o.invert} on={(invert) => change({ invert })} />
          <button
            title={t.crCanvas}
            aria-label={t.crCanvas}
            aria-pressed={v.main}
            onClick={() => update({ main: !v.main })}
          >
            <ScanEye />
          </button>
          <Choice
            label="crPreview"
            value={v.view}
            keys={views.filter((x) => x !== 'crSpill' || keying(o.mode))}
            on={(view) => update({ view })}
          />
          <button onClick={() => update({ panel: 'crPresets' })}>
            <Save />
            {t.crSave}
          </button>
          <button onClick={closeRange}>{t.cwCancel}</button>
          <button
            className="primary"
            disabled={need || v.committing || !v.result}
            onClick={() => void commit()}
          >
            {t.crOk}
          </button>
        </footer>
      </dialog>
    </>
  )
}
