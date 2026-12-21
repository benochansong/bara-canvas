import { useState, useRef, useLayoutEffect, type KeyboardEvent } from 'react'
import {
  Brush,
  Eraser,
  Lasso,
  LassoSelect,
  Shield,
  ShieldOff,
  Hand,
  ZoomIn,
  Undo2,
  Redo2,
  RotateCcw,
  ArrowLeftRight,
  Check as Done,
} from 'lucide-react'
import { Wordmark } from '../../assets/brand/Wordmark'
import { Language } from '../../components/Language'
import { useText } from '../../i18n'
import { invert, build } from '../../engines/selection/mask'
import {
  usePatch,
  edit,
  change,
  stop,
  closePatch,
  apply,
  history,
  reset,
  calculate,
  weakSelection,
  update,
} from '../../stores/patch'
import { angles, areas, colors, guards, mirrors, uses, views } from '../../engines/patch/model'
import { qualities, radii } from '../../engines/healing/model'
import { Choice, Check, NumberControl } from '../clone/Panel'
import { Field, Output, Feedback } from './Panel'
import { Stage, view, type View } from './Stage'
import '../refine/studio.css'
import './patch.css'
const icons = {
  ptBrush: Brush,
  ptErase: Eraser,
  ptLasso: Lasso,
  ptPolygonLasso: LassoSelect,
  ptProtect: Shield,
  ptUnprotect: ShieldOff,
  hand: Hand,
  zoom: ZoomIn,
}
export default function FillStudio() {
  const t = useText(),
    ref = useRef<HTMLDialogElement>(null),
    held = useRef<View['tool'] | undefined>(undefined)
  const { session: s, draft: d, progress, results, choice, past, future, weak } = usePatch(),
    { o } = d
  const [v, viewState] = useState(view),
    [z, scale] = useState(1)
  const set = (p: Partial<View>) => viewState((a) => ({ ...a, ...p }))
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    el.focus()
    return () => el.close()
  }, [])
  function keys(e: KeyboardEvent) {
    if ((e.target as HTMLElement).closest('input,select,textarea,[contenteditable]')) return
    const k = e.key.toLowerCase()
    if (k === 'escape') closePatch()
    else if (k === 'enter') apply()
    else if (k === 'z') {
      if (e.ctrlKey || e.metaKey) history(e.shiftKey)
      else set({ tool: 'zoom' })
    } else if (k === ' ') {
      held.current ??= v.tool
      set({ tool: 'hand' })
    } else return
    e.stopPropagation()
    e.preventDefault()
  }
  if (!s) return null
  const doc = s.tab.doc
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className="sm-studio pt-studio"
      aria-label={t.ptFill}
      onCancel={(e) => {
        e.preventDefault()
        closePatch()
      }}
      onKeyDown={keys}
      onKeyUp={(e) => {
        if (e.key === ' ' && held.current) {
          set({ tool: held.current })
          held.current = undefined
        }
      }}
    >
      <header>
        <Wordmark compact />
        <h2>{t.ptFill}</h2>
        <small>{doc.name}</small>
        <Language />
        <button
          title={t.undo}
          aria-label={t.undo}
          disabled={!past.length}
          onClick={() => history()}
        >
          <Undo2 />
        </button>
        <button
          title={t.redo}
          aria-label={t.redo}
          disabled={!future.length}
          onClick={() => history(true)}
        >
          <Redo2 />
        </button>
        <button
          title={t.hlReset}
          aria-label={t.hlReset}
          onClick={() => {
            reset()
            set(view)
          }}
        >
          <RotateCcw />
        </button>
        <button onClick={() => closePatch()}>{t.cancel}</button>
        <button
          className="pt-accent"
          disabled={!!progress || !results.length || !o.opacity}
          onClick={apply}
        >
          <Done />
          {t.ptApply}
        </button>
      </header>
      <div className="sm-bar">
        <Choice label={t.hlView} items={views} value={v.view} set={(view) => set({ view })} />
        <button title={t.ptSwap} aria-label={t.ptSwap} onClick={() => set({ swap: !v.swap })}>
          <ArrowLeftRight />
        </button>
        <button
          onPointerDown={() => set({ hold: true })}
          onPointerUp={() => set({ hold: false })}
          onPointerLeave={() => set({ hold: false })}
        >
          {t.ptHold}
        </button>
        <button onClick={() => set({ zoom: 0, pan: { x: 0, y: 0 } })}>{t.ptFit}</button>
        <button onClick={() => set({ zoom: 1 })}>100%</button>
        <NumberControl
          label={t.ptSizeBrush}
          min={1}
          max={500}
          value={v.size}
          set={(size) => set({ size })}
        />
        <Check label={t.hlAffected} v={v.highlight} set={(highlight) => set({ highlight })} />
        <Check label={t.hlLow} v={v.low} set={(low) => set({ low })} />
      </div>
      <div className="pt-main">
        <div className="pt-tools">
          {(Object.keys(icons) as View['tool'][]).map((tool) => {
            const Icon = icons[tool]
            return (
              <button
                key={tool}
                title={t[tool]}
                aria-label={t[tool]}
                aria-pressed={v.tool === tool}
                onClick={() => set({ tool })}
              >
                <Icon />
              </button>
            )
          })}
        </div>
        <div className="pt-panes">
          {v.view === 'ptPair' ? (
            <>
              <Stage v={v} set={set} side="left" scale={scale} />
              <Stage v={v} set={set} side="right" scale={scale} />
            </>
          ) : (
            <Stage v={v} set={set} side="single" scale={scale} />
          )}
        </div>
        <div className="cl-panel pt-panel">
          <h4>{t.ptRestoration}</h4>
          <Choice
            label={t.ptPreset}
            items={uses}
            value={o.intent}
            set={(intent) =>
              change({
                intent,
                grow: intent === 'ptRemoval' ? 3 : 0,
                texture: intent === 'ptTexture' ? 100 : 95,
                strength: intent === 'ptInpaint' ? 85 : 65,
              })
            }
          />
          <Field label="ptGrow" name="grow" />
          <Choice
            label={t.ptQuality}
            items={qualities}
            value={o.quality}
            set={(quality) => change({ quality })}
          />
          <Choice
            label={t.ptFinal}
            items={qualities}
            value={o.final}
            set={(final) => change({ final })}
          />
          <div className="pt-row">
            <button disabled={!!progress} onClick={() => void calculate('alternatives')}>
              {t.ptAlternatives}
            </button>
            <button onClick={() => change({ seed: o.seed + 1 })}>{t.ptRegen}</button>
          </div>
          <div className="pt-row">
            <button
              aria-label={t.hlPrevious}
              disabled={choice === 0}
              onClick={() => update({ choice: choice - 1, weak: undefined })}
            >
              ‹
            </button>
            {results.map((r, i) => (
              <button
                key={r.seed}
                title={t.hlCandidate + ' ' + (i + 1)}
                aria-pressed={i === choice}
                onClick={() => update({ choice: i, weak: undefined })}
              >
                {i + 1} · {Math.round(r.score * 100)}
              </button>
            ))}
            <button
              aria-label={t.hlNext}
              disabled={choice + 1 >= results.length}
              onClick={() => update({ choice: choice + 1, weak: undefined })}
            >
              ›
            </button>
          </div>
          <small>{t.hlRelative}</small>
          <div className="pt-row">
            <button disabled={!results.length} onClick={weakSelection}>
              {t.ptWeak}
            </button>
            <button disabled={!weak?.count || !!progress} onClick={() => void calculate('weak')}>
              {t.ptRetry}
            </button>
          </div>
          {weak && (
            <small>
              {weak.count} px · {t.ptFrozen}
            </small>
          )}
          <h4>
            <i style={{ background: '#39d98a' }} />
            {t.ptSample}
          </h4>
          <Choice
            label={t.ptSample}
            items={areas}
            value={o.area}
            set={(area) =>
              edit({ o: { ...o, area }, include: undefined, exclude: undefined, invert: false })
            }
          />
          <Check label={t.ptShowSample} v={v.overlay} set={(overlay) => set({ overlay })} />
          <NumberControl
            label={t.clOpacity}
            min={0}
            max={100}
            slider
            value={v.opacity}
            set={(opacity) => set({ opacity })}
          />
          <div className="pt-row">
            <button onClick={() => edit({ invert: !d.invert })}>{t.ptInvertSample}</button>
            <button
              onClick={() =>
                edit({
                  o: { ...o, area: 'hlAuto' },
                  include: undefined,
                  exclude: undefined,
                  invert: false,
                })
              }
            >
              {t.ptResetSample}
            </button>
          </div>
          <h4>
            <i style={{ background: '#ff5252' }} />
            {t.ptProtected}
          </h4>
          <Choice
            label={t.ptProtected}
            items={guards}
            value={o.guard}
            set={(guard) => change({ guard })}
          />
          <Check label={t.ptProtected} v={v.protect} set={(protect) => set({ protect })} />
          <div className="pt-row">
            <button onClick={() => edit({ protection: d.selection })}>{t.ptRegister}</button>
            <button onClick={() => edit({ protection: invert(d.protection ?? build(doc)) })}>
              {t.ptInvertProtect}
            </button>
            <button onClick={() => edit({ protection: undefined })}>{t.ptClearProtect}</button>
          </div>
          <h4>{t.ptSettings}</h4>
          <Choice
            label={t.hlColor}
            items={colors}
            value={o.adapt}
            set={(adapt) => change({ adapt })}
          />
          <Choice
            label={t.ptAngle}
            items={angles}
            value={o.angle}
            set={(angle) => change({ angle })}
          />
          <Choice
            label={t.ptMirror}
            items={mirrors}
            value={o.mirror}
            set={(mirror) => change({ mirror })}
          />
          <Check label={t.ptScale} v={o.scale} set={(scale) => change({ scale })} />
          <Check label={t.hlEdge} v={o.edge} set={(edge) => change({ edge })} />
          <Field label="ptAdapt" name="strength" />
          <Field label="ptTextureKeep" name="texture" />
          <Field label="ptRepeat" name="repeat" />
          <Field label="ptBlend" name="blend" />
          <Field label="hlLight" name="light" />
          <Choice
            label={t.hlRadius}
            items={radii}
            value={o.radius}
            set={(radius) => change({ radius })}
          />
          {o.radius === 'hlCustom' && <Field label="hlCustom" name="distance" min={4} max={1500} />}
          <Field label="hlPatch" name="patch" min={3} max={45} />
          <Field label="ptIterations" name="iterations" min={1} max={8} />
          <Field label="ptSeed" name="seed" min={1} max={2147483647} slider={false} />
          <Output />
        </div>
      </div>
      <footer>
        <b>{Math.round(z * 100)}%</b>
        <span>
          {doc.width} × {doc.height} px
        </span>
        <Feedback />
        {progress ? (
          <>
            <progress />
            <button onClick={stop}>{t.ptStop}</button>
          </>
        ) : (
          <button onClick={() => void calculate()}>{t.hlView}</button>
        )}
      </footer>
    </dialog>
  )
}
