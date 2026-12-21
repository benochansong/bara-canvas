import { useEffect, useRef } from 'react'
import { maskActive, useBrush } from '../../stores/brush'
import { Blend, RotateCcw } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import {
  patch,
  usePatch,
  apply,
  calculate,
  reset,
  closePatch,
  change,
  start,
  edit,
  stop,
} from '../../stores/patch'
import { transform, scopes, interpolation } from '../../engines/clone/mapping'
import { tools, modes, outputs, type Options } from '../../engines/patch/model'
import { movedMask, transform as mapping } from '../../engines/patch/geometry'
import { modes as operations } from '../../engines/selection/mask'
import { labels, getTab } from '../../services/selection'
import { current, useWorkspace } from '../../stores/workspace'
import { Choice, Check, NumberControl } from '../clone/Panel'
import { showPanel } from '../layout/store'
import { requestEdit } from '../../engines/image/controller'
import { paint } from './preview'
import './patch.css'
export function openFill() {
  const t = getTab()
  if (t && !maskActive(t)) requestEdit(() => start(t, true))
}
export function FillEntry() {
  const t = useText(),
    selection = usePatch((s) => (s.session ? s.draft.selection : undefined)),
    tab = useWorkspace(current),
    masked = useBrush((s) => !!tab && maskActive(tab, s.mask)),
    m = tab?.doc.marquee?.active
  return (
    <button disabled={masked || !(selection ?? m)?.count} onClick={openFill}>
      {t.ptCommand}
    </button>
  )
}
export function Field({
  name,
  label,
  min = 0,
  max = 100,
  slider = true,
}: {
  name: { [K in keyof Options]: Options[K] extends number ? K : never }[keyof Options]
  label: TextKey
  min?: number
  max?: number
  slider?: boolean
}) {
  const t = useText(),
    o = usePatch((s) => s.draft.o)
  return (
    <NumberControl
      min={min}
      max={max}
      label={t[label]}
      value={o[name]}
      slider={slider}
      set={(n) => {
        const v = Math.round(n),
          position = ['sx', 'sy', 'dx', 'dy', 'rotation'].includes(name)
        change(
          o.linked && (name === 'sx' || name === 'sy') ? { sx: v, sy: v } : { [name]: v },
          position || patch().armed,
        )
      }}
    />
  )
}
function Selection({ compact = false }: { compact?: boolean }) {
  const t = useText(),
    { o } = usePatch((s) => s.draft)
  return (
    <>
      <Choice
        label={t.ptSelection}
        items={tools}
        value={o.tool}
        compact={compact}
        set={(tool) => change({ tool })}
      />
      <label>
        {!compact && t.ptOperation}
        <select
          aria-label={t.ptOperation}
          value={o.operation}
          onChange={(e) => change({ operation: e.target.value as Options['operation'] })}
        >
          {operations.map((k) => (
            <option key={k} value={k}>
              {t[labels[k]]}
            </option>
          ))}
        </select>
      </label>
      <Choice
        compact={compact}
        label={t.ptMode}
        items={['normal', 'ptAware']}
        value={o.aware || o.auto ? 'ptAware' : 'normal'}
        set={(v) => {
          if (v === 'ptAware' && (patch().draft.selection ?? getTab()?.doc.marquee?.active)?.count)
            openFill()
          else change({ aware: v === 'ptAware' })
        }}
      />
      <Choice
        compact={compact}
        label={t.patchTool}
        items={modes}
        value={o.mode}
        set={(mode) => change({ mode })}
      />
    </>
  )
}
function Adapt({ compact = false }: { compact?: boolean }) {
  return (
    <>
      <Field name="structure" label="ptStructure" min={1} max={7} slider={!compact} />
      <Field name="color" label="hlColor" max={10} slider={!compact} />
      <Field name="feather" label="ptFeather" slider={!compact} />
    </>
  )
}
export function Output() {
  const t = useText(),
    o = usePatch((s) => s.draft.o)
  return (
    <>
      <h4>{t.ptOutput}</h4>
      <Choice
        label={t.clSource}
        items={scopes}
        value={o.scope}
        set={(scope) => change({ scope })}
      />
      <label>
        {t.clDestination}
        <select
          aria-label={t.clDestination}
          value={o.output}
          onChange={(e) => change({ output: e.target.value as Options['output'] })}
        >
          {outputs.map((k) => (
            <option key={k} value={k}>
              {t[k === 'hlActive' ? 'clCurrent' : k === 'hlNew' ? 'newLayer' : k]}
            </option>
          ))}
        </select>
      </label>
      <Field name="opacity" label="opacity" />
      <Check
        label={t.ptTransparent}
        v={!o.protectAlpha}
        set={(v) => change({ protectAlpha: !v })}
      />
      {o.protectAlpha && o.output !== 'hlActive' && o.output !== 'ptDuplicate' && (
        <small>{t.hlMaskNote}</small>
      )}
    </>
  )
}
export function PatchOptions() {
  const t = useText(),
    o = usePatch((s) => s.draft.o),
    has = usePatch((s) => !!s.session),
    ready = usePatch((s) => s.armed && !s.progress),
    m = useWorkspace((s) => current(s)?.doc.marquee?.active)
  return (
    <div className="options cl-bar pt-bar" data-tool="patch">
      <button onClick={() => showPanel('ptPanel')} aria-label={t.ptPanel} title={t.ptPanel}>
        <Blend />
        <span>{t.ptPanel}</span>
      </button>
      <div className="cl-scroll">
        <Choice
          compact
          label={t.ptPreset}
          items={['ptDefault', 'ptTexture', 'ptRemoval']}
          value={o.intent === 'ptInpaint' ? 'ptDefault' : o.intent}
          set={(v) =>
            change(
              v === 'ptTexture'
                ? { intent: v, structure: 7, color: 2 }
                : v === 'ptRemoval'
                  ? { intent: v, structure: 3, color: 8 }
                  : { intent: 'ptInpaint', structure: 4, color: 5 },
            )
          }
        />
        <Selection compact />
        <Adapt compact />
        <Check
          label={t.ptAllLayers}
          v={o.scope === 'clAll'}
          set={(v) => change({ scope: v ? 'clAll' : 'clCurrent' })}
        />
      </div>
      <FillEntry />
      <button onClick={reset} title={t.ptReset} aria-label={t.ptReset}>
        <RotateCcw />
      </button>
      <button disabled={!ready} onClick={apply}>
        {t.ptApply}
      </button>
      <button disabled={!has && !m} onClick={() => closePatch()}>
        {t.cancel}
      </button>
    </div>
  )
}
export function Feedback() {
  const t = useText(),
    { draft, progress, message, results, choice } = usePatch(),
    r = results[choice]
  return (
    <span role="status">
      {t[progress?.stage ?? message ?? (draft.selection?.count ? 'ptReady' : 'ptHint')]}{' '}
      {progress?.level ? '1/' + progress.level + ' · ' + progress.iteration : ''}{' '}
      {r && (
        <>
          {' '}
          · {t.hlConfidence} {Math.round(100 * r.score)} / 100 · {t.ptBoundary}{' '}
          {Math.round(100 * r.boundary)} / 100 · {t[r.quality]} · {Math.round(r.time)} ms{' '}
          {r.missing > 0 && t.ptPartial + ' (' + r.missing + ')'}
        </>
      )}
    </span>
  )
}
function Thumb({ source = false }: { source?: boolean }) {
  const t = useText(),
    ref = useRef<HTMLCanvasElement>(null),
    { session, draft, results, choice } = usePatch()
  useEffect(() => {
    const m = draft.selection,
      c = ref.current
    if (!m?.count || !session || !c) return
    const map = mapping(m.box, draft.o),
      b = source ? map.source : map.target
    paint(c, session.snapshot, b, source ? undefined : results[choice])
  }, [draft, session, choice, results, source])
  return (
    <div>
      {source ? t.ptSource : t.ptDestination}
      <canvas ref={ref} width={116} height={72} />
    </div>
  )
}
export function PatchPanel() {
  const t = useText(),
    {
      session,
      draft: { o, selection },
      progress,
      armed,
    } = usePatch()
  return (
    <div className="cl-panel pt-panel">
      <div className="pt-row">
        <Thumb source />
        <Thumb />
      </div>
      <Feedback />
      <div className="pt-row">
        <button disabled={!session || !armed || !!progress} onClick={apply}>
          {t.ptApply}
        </button>
        <button onClick={() => (progress ? stop() : closePatch())}>{t.cancel}</button>
        <button disabled={!selection?.count} onClick={() => void calculate()}>
          {t.hlView}
        </button>
      </div>
      <FillEntry />
      <Selection />
      <Check label={t.ptAA} v={o.aa} set={(aa) => change({ aa })} />
      <Check label={t.hlCompare} v={o.review} set={(review) => change({ review })} />
      <h4>{t.ptTransformAction}</h4>
      <Field label="clDX" name="dx" min={-8192} max={8192} slider={false} />
      <Field label="clDY" name="dy" min={-8192} max={8192} slider={false} />
      <Field label="clWidth" name="sx" min={1} max={1000} />
      <Field label="clHeight" name="sy" min={1} max={1000} />
      <Check label={t.clLinked} v={o.linked} set={(linked) => change({ linked })} />
      <Field label="clRotation" name="rotation" min={-180} max={180} />
      <Check label={t.clFlipX} v={o.flipX} set={(flipX) => change({ flipX }, true)} />
      <Check label={t.clFlipY} v={o.flipY} set={(flipY) => change({ flipY }, true)} />
      <Choice
        label={t.clInterpolation}
        items={interpolation}
        value={o.interpolation}
        set={(interpolation) => change({ interpolation })}
      />
      <button onClick={() => change(transform(), false)}>{t.clReset}</button>
      <button
        disabled={!selection?.count}
        onClick={() =>
          edit({ selection: movedMask(selection!, o), o: { ...o, ...transform() } }, false)
        }
      >
        {t.ptScaleMask}
      </button>
      <h4>{t.ptAdapt}</h4>
      <Adapt />
      <Field name="texture" label="ptTextureKeep" />
      <Field name="light" label="hlLight" />
      <Field name="blend" label="ptBlend" />
      <Check label={t.hlEdge} v={o.edge} set={(edge) => change({ edge })} />
      <Output />
    </div>
  )
}
