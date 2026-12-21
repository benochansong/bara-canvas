import { canRefineMask, startDraft } from '../../services/maskEditor'
import { useLayoutEffect, useRef } from 'react'
import {
  Feather,
  Pencil,
  Minus,
  CircleHelp,
  Shield,
  Eraser,
  Check,
  Undo2,
  Redo2,
  RotateCcw,
  Brush,
  Hand,
  ZoomIn,
  Lasso,
  LassoSelect,
  BrushCleaning,
  ScanLine,
  Blend,
  Focus,
  Eye,
  Maximize2,
} from 'lucide-react'
import { Wordmark } from '../../assets/brand/Wordmark'
import { get, update, useRefine, type Session } from '../../stores/refine'
import type { Tab } from '../../stores/workspace'
import { apply, close, travel, reset, display, preview, stop } from '../../services/refine'
import { blocked } from '../../engines/refine/output'
import { tools, type Tool } from '../../engines/refine/model'
import { useText, useLocale, setLanguage } from '../../i18n'
import { Bar } from './Matting'
import { Stage, zoom } from './Stage'
import { Controls, ToolSettings, brush } from './Controls'
import './studio.css'
const icons = [
  ScanLine,
  BrushCleaning,
  Brush,
  Lasso,
  LassoSelect,
  Blend,
  Hand,
  ZoomIn,
  Feather,
  Pencil,
  Minus,
  CircleHelp,
  Shield,
  Eraser,
]
const keys = ['W', 'R', 'B', 'L', '', '', 'H', 'Z']
function pick(tool: Tool) {
  const b = get()!.brush
  if (tool === 'smQuick' && ['smFG', 'smBG', 'smErase'].includes(b.mode)) brush({ mode: 'smAdd' })
  update({ tool, gesture: undefined })
}
function keyboard(e: KeyboardEvent) {
  e.stopPropagation()
  if ((e.target as HTMLElement).closest('input,textarea,select') || e.isComposing) return
  const v = get()!,
    b = v.brush,
    k = e.key.toUpperCase(),
    mod = e.ctrlKey || e.metaKey
  if (mod && k === 'Z') travel(!e.shiftKey)
  else if (mod && k === '0') zoom(0)
  else if (mod && k === '1') zoom(1)
  else if (mod || e.altKey) return
  else if (k === 'ENTER') void apply()
  else if (k === 'P') display({ before: !v.display.before })
  else if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
    const sign = e.code === 'BracketLeft' ? -1 : 1
    brush(
      e.shiftKey
        ? { hardness: Math.max(0, Math.min(100, b.hardness + sign * 10)) }
        : {
            size: Math.max(
              1,
              Math.min(2000, b.size + sign * Math.max(1, Math.round(b.size * 0.1))),
            ),
          },
    )
  } else if (keys.includes(k)) pick(tools[keys.indexOf(k)]!)
  else return
  e.preventDefault()
}
function Footer({ v }: { v: Session }) {
  const t = useText(),
    doc = v.tab.doc,
    m = v.preview?.mask ?? v.frame.working
  const status =
    v.busy === 'output'
      ? t.smDeliver
      : v.busy === 'stroke'
        ? t.smWorking
        : v.busy
          ? t.smProgress
          : v.error
            ? t[v.error]
            : t.smReady
  return (
    <footer>
      <button title={t.moFit} onClick={() => zoom(0)}>
        <Maximize2 />
      </button>
      <label>
        <input
          key={v.view.zoom}
          aria-label={t.moZoom}
          type="number"
          min={1}
          max={6400}
          step={0.5}
          defaultValue={+(v.view.zoom * 100).toFixed(2)}
          onBlur={(e) => zoom(+e.target.value / 100)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
        %
      </label>
      <button title={t.smActual} onClick={() => zoom(1)}>
        1∶1
      </button>
      <button
        title={t.smCenter}
        onClick={() => update({ view: { ...v.view, pan: { x: 0, y: 0 } } })}
      >
        <Focus />
      </button>
      <span>
        {doc.width} × {doc.height} px
      </span>
      <span>
        {t.smSelection} · {m.box.width} × {m.box.height} · {(m.sum / 255).toFixed(1)} px²
      </span>
      <div className="spacer" />
      <span className={v.error ? 'sm-warning' : ''} role="status">
        {status}
      </span>
      {v.busy ? (
        <>
          <progress max={1} value={v.progress} />
          <button
            onClick={() => {
              stop()
              update({ error: 'smStopped' })
            }}
          >
            {t.smStop}
          </button>
        </>
      ) : (
        v.error && <button onClick={() => preview(0)}>{t.smRetry}</button>
      )}
    </footer>
  )
}
export default function Studio({ tab }: { tab: Tab }) {
  const v = useRefine((s) => s.session!),
    ref = useRef<HTMLDialogElement>(null)
  const t = useText(),
    lang = useLocale((s) => s.language)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.focus()
    window.addEventListener('keydown', keyboard)
    return () => {
      window.removeEventListener('keydown', keyboard)
      el.close()
    }
  }, [tab])
  const reason = blocked(v)
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="sm-studio"
      aria-label={t.smTitle}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <header>
        <Wordmark compact />
        <h2>{t.smTitle}</h2>
        <small>{tab.doc.name}</small>
        <div className="sm-analysis-tools">
          <Bar v={v} />
        </div>
        <div className="spacer" />
        <button onClick={() => setLanguage(lang === 'ko' ? 'en' : 'ko')}>
          {lang === 'ko' ? 'English' : '한국어'}
        </button>
        <button
          disabled={!v.undo.length}
          title={t.smUndo}
          aria-label={t.smUndo}
          onClick={() => travel(true)}
        >
          <Undo2 />
        </button>
        <button
          disabled={!v.redo.length}
          title={t.smRedo}
          aria-label={t.smRedo}
          onClick={() => travel(false)}
        >
          <Redo2 />
        </button>
        <button onClick={reset}>
          <RotateCcw />
          {t.smReset}
        </button>
        <button onClick={close}>{t.cancel}</button>
        <button
          className="primary"
          title={reason && t[reason]}
          disabled={!!v.busy || !!v.error || !v.preview || !!reason}
          onClick={() => void apply()}
        >
          <Check />
          {t.moApply}
        </button>
      </header>
      <section className="sm-bar">
        <strong>{t[v.tool]}</strong>
        <ToolSettings v={v} />
        {v.output.target === 'smMask' &&
          v.initial.working === v.existing &&
          !v.undo.length &&
          !v.redo.length &&
          canRefineMask(tab) && (
            <button
              onClick={() => {
                close()
                startDraft(tab, 'mxRefine')
              }}
            >
              {t.mxRefine}
            </button>
          )}
        <div className="spacer" />
        <button
          aria-pressed={v.display.before}
          onClick={() => display({ before: !v.display.before })}
        >
          <Eye />
          {t.moOriginal} · P
        </button>
      </section>
      <div className="sm-main">
        <nav>
          {tools.map((tool, i) => {
            const Icon = icons[i]!
            return (
              <button
                key={tool}
                aria-label={t[tool]}
                title={t[tool] + (keys[i] ? ' · ' + keys[i] : '')}
                aria-pressed={tool === v.tool}
                onClick={() => pick(tool)}
              >
                <Icon />
              </button>
            )
          })}
        </nav>
        <Stage v={v} />
        <Controls v={v} />
      </div>
      <Footer v={v} />
    </dialog>
  )
}
