import { notice } from '../../../services/lifecycle'
import { messages } from '../../../i18n'
export function applyVersion(tab: Tab, c: LayerComp) {
  const status = compStatus(tab.doc, c)
  if (
    attempt(() => comp(tab, { op: 'applyComp', id: c.id })) &&
    (status.incompatible || status.missing)
  )
    notice(messages().compHistoryWarning)
}
import { useState, useEffect, useRef } from 'react'
import {
  Copy,
  Plus,
  Trash2,
  RefreshCw,
  PenLine,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
} from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { useText } from '../../../i18n'
import { materialize, captureAll, compStatus, type LayerComp } from '../../../core/layer/comps'
import { composite } from '../../../engines/render/compositor'
import { exportComps, compDefaults } from '../../../engines/file/comps'
import { downloadProject } from '../../../services/files'
import { comp } from '../../../services/advanced'
import { errorMessage } from '../../../services/lifecycle'
import type { Tab } from '../../../stores/workspace'
import { attempt } from './Effects'
function Thumbnail({ tab, c }: { tab: Tab; c: LayerComp }) {
  const ref = useRef<HTMLCanvasElement>(null),
    doc = tab.doc
  useEffect(() => {
    const el = ref.current!
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      const ctx = el.getContext('2d')
      if (!ctx) return
      ctx.resetTransform()
      ctx.clearRect(0, 0, el.width, el.height)
      try {
        const scale = Math.min(el.width / doc.width, el.height / doc.height)
        ctx.translate((el.width - doc.width * scale) / 2, (el.height - doc.height * scale) / 2)
        ctx.scale(scale, scale)
        composite(ctx, materialize(doc, c))
      } catch {
        ctx.resetTransform()
        ctx.fillStyle = '#ffb75c'
        ctx.fillText('!', 10, 18)
      }
      observer.disconnect()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [c, doc])
  return <canvas width={112} height={76} ref={ref} />
}
type Sheet = 'createComp' | 'renameComp' | 'deleteComp' | 'exportComps'
type Props = { tab: Tab; dismiss: () => void }
export function CompExport({ tab, dismiss }: Props) {
  const t = useText(),
    list = tab.doc.comps ?? []
  const [ids, set] = useState(list.map((c) => c.id)),
    [o, options] = useState(compDefaults)
  const [controller, start] = useState<AbortController>(),
    [count, progress] = useState(0),
    [error, fail] = useState('')
  const selected = list.filter((c) => ids.includes(c.id))
  async function save() {
    const abort = new AbortController()
    start(abort)
    progress(0)
    fail('')
    try {
      const files = await exportComps(tab.doc, selected, o, abort.signal, progress)
      if (!abort.signal.aborted) for (const f of files) downloadProject(f.blob, f.name)
      dismiss()
    } catch (e) {
      if (!abort.signal.aborted) fail(errorMessage(e, 'exportError'))
    } finally {
      start(undefined)
    }
  }
  return (
    <Dialog title={t.exportComps} dismiss={controller ? undefined : dismiss}>
      <fieldset disabled={!!controller} className="comp-form">
        <label>
          {t.outputFormat}
          <select
            value={o.format}
            onChange={(e) => options({ ...o, format: e.target.value as typeof o.format })}
          >
            {['png', 'jpeg', 'webp'].map((k) => (
              <option key={k} value={k}>
                {k.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
        {(['scale', 'quality'] as const).map((k) => (
          <label key={k}>
            {k === 'scale' ? t.scalePercent : t.quality}
            <input
              type="number"
              disabled={k === 'quality' && o.format === 'png'}
              min="1"
              max={k === 'scale' ? 800 : 100}
              value={o[k] || ''}
              onChange={(e) => options({ ...o, [k]: +e.target.value })}
            />
          </label>
        ))}
        {(['prefix', 'suffix'] as const).map((k) => (
          <label key={k}>
            {t[k]}
            <input
              maxLength={25}
              value={o[k]}
              onChange={(e) => options({ ...o, [k]: e.target.value })}
            />
          </label>
        ))}
        {(['alpha', 'numbered', 'zip'] as const).map((k) => (
          <label key={k}>
            {k === 'numbered' ? t.compSequence : k === 'zip' ? t.zipResults : t.alpha}
            <input
              type="checkbox"
              disabled={k === 'alpha' && o.format === 'jpeg'}
              checked={k === 'alpha' && o.format === 'jpeg' ? false : o[k]}
              onChange={(e) => options({ ...o, [k]: e.target.checked })}
            />
          </label>
        ))}
        {!o.zip && <small>{t.compZipHint}</small>}
        <label>
          {t.all} · {selected.length}/{list.length}
          <input
            type="checkbox"
            checked={ids.length === list.length}
            onChange={(e) => set(e.target.checked ? list.map((c) => c.id) : [])}
          />
        </label>
        <div className="comp-checks">
          {list.map((c) => {
            const s = compStatus(tab.doc, c)
            return (
              <label key={c.id}>
                {c.name} {!!(s.missing + s.incompatible) && t.compMissing}
                <input
                  type="checkbox"
                  checked={ids.includes(c.id)}
                  onChange={(e) =>
                    set(e.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id))
                  }
                />
              </label>
            )
          })}
        </div>
      </fieldset>
      {controller && <progress value={count} max={selected.length} />}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button onClick={() => (controller ? controller.abort() : dismiss())}>{t.cancel}</button>
        <button
          className="primary"
          disabled={!ids.length || !!controller}
          onClick={() => void save()}
        >
          {o.zip ? t.zipResults : t.export}
        </button>
      </footer>
    </Dialog>
  )
}
export function Editor({ tab, sheet, dismiss, c }: Props & { sheet: Sheet; c?: LayerComp }) {
  const t = useText(),
    create = sheet === 'createComp',
    remove = sheet === 'deleteComp'
  const [name, set] = useState(
    create ? t.compVersion + ' ' + ((tab.doc.comps?.length ?? 0) + 1) : (c?.name ?? ''),
  )
  const [description, describe] = useState(create ? '' : (c?.description ?? '')),
    [capture, choose] = useState(captureAll)
  const [error, fail] = useState('')
  if (sheet === 'exportComps') return <CompExport tab={tab} dismiss={dismiss} />
  const labels = {
    visibility: t.visible,
    links: t.linkLayers,
    clipping: t.clippingMask,
    position: t.compPosition,
    appearance: t.compAppearance,
    effects: t.effects,
  }
  return (
    <Dialog title={t[sheet]} dismiss={dismiss}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          try {
            if (create) comp(tab, { op: sheet, name, description, capture })
            else if (c)
              comp(
                tab,
                remove ? { op: sheet, id: c.id } : { op: sheet, id: c.id, name, description },
              )
            dismiss()
          } catch (ex) {
            fail(errorMessage(ex, 'layerError'))
          }
        }}
      >
        <div className="comp-form">
          {remove ? (
            <p>
              {c?.name} · {t.compDeleteHint}
            </p>
          ) : (
            <>
              <label>
                {t.compName}
                <input
                  autoFocus
                  value={name}
                  maxLength={128}
                  onChange={(e) => set(e.target.value)}
                />
              </label>
              <label>
                {t.compDescription}
                <input
                  value={description}
                  maxLength={512}
                  onChange={(e) => describe(e.target.value)}
                />
              </label>
              {create &&
                (Object.keys(labels) as (keyof typeof capture)[]).map((k) => (
                  <label key={k}>
                    {labels[k]}
                    <input
                      type="checkbox"
                      checked={capture[k]}
                      onChange={(e) => choose({ ...capture, [k]: e.target.checked })}
                    />
                  </label>
                ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          <button type="button" onClick={dismiss}>
            {t.cancel}
          </button>
          <button
            className="primary"
            disabled={!remove && (!name.trim() || !Object.values(capture).some(Boolean))}
          >
            {t[sheet]}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
export function Comps({ tab }: { tab: Tab }) {
  const t = useText(),
    [q, search] = useState(''),
    [sheet, open] = useState<Sheet>(),
    [menu, toggle] = useState(false)
  const list = tab.doc.comps ?? [],
    index = list.findIndex((c) => c.id === tab.doc.activeComp),
    active = list[index]
  const apply = (c: LayerComp) => applyVersion(tab, c)
  function cycle(d: number) {
    if (list.length)
      apply(list[((index < 0 ? (d > 0 ? -1 : 0) : index) + d + list.length) % list.length]!)
  }
  const actions = [
    ['prevComp', ChevronLeft, () => cycle(-1), !list.length],
    ['nextComp', ChevronRight, () => cycle(1), !list.length],
    ['createComp', Plus, () => open('createComp'), list.length >= 100],
    [
      'updateComp',
      RefreshCw,
      () => attempt(() => comp(tab, { op: 'updateComp', id: active!.id })),
      !active,
    ],
    ['renameComp', PenLine, () => open('renameComp'), !active],
    [
      'duplicateComp',
      Copy,
      () => attempt(() => comp(tab, { op: 'duplicateComp', id: active!.id })),
      !active || list.length >= 100,
    ],
    ['deleteComp', Trash2, () => open('deleteComp'), !active],
    ['exportComps', Download, () => open('exportComps'), !list.length],
  ] as const
  return (
    <section className="comp-panel">
      <div className="fx-bar">
        <input
          type="search"
          aria-label={t.compSearch}
          placeholder={t.compSearch}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <button aria-label={t.compMenu} onClick={() => toggle(!menu)}>
          <Ellipsis />
        </button>
      </div>
      {menu && (
        <button
          disabled={!tab.previousComp || !!tab.pending}
          onClick={() => {
            attempt(() => comp(tab, { op: 'restoreComp' }))
            toggle(false)
          }}
        >
          {t.restoreComp}
        </button>
      )}
      <div className="comp-rows">
        {!list.length && <p>{t.compEmpty}</p>}
        {list
          .filter((c) => (c.name + ' ' + c.description).toLowerCase().includes(q.toLowerCase()))
          .map((c) => {
            const s = compStatus(tab.doc, c)
            return (
              <button
                key={c.id}
                disabled={!!tab.pending}
                aria-pressed={active === c}
                title={c.name + ' · ' + c.description}
                onClick={() => apply(c)}
              >
                <Thumbnail tab={tab} c={c} />
                <span>
                  <b>{c.name}</b>
                  <small>{c.description}</small>
                  {active === c && <small>{s.modified ? t.compModified : t.compApplied}</small>}
                  {!!(s.missing + s.incompatible) && (
                    <small className="warning">
                      {t.compMissing} ({s.missing + s.incompatible})
                    </small>
                  )}
                </span>
              </button>
            )
          })}
      </div>
      <div className="comp-tools">
        {actions.map(([key, Icon, fn, disabled]) => (
          <button
            key={key}
            title={t[key]}
            aria-label={t[key]}
            disabled={disabled || !!tab.pending}
            onClick={fn}
          >
            <Icon />
          </button>
        ))}
      </div>
      {sheet && <Editor tab={tab} sheet={sheet} c={active} dismiss={() => open(undefined)} />}
    </section>
  )
}
