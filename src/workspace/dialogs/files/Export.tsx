import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from '../../../components/Dialog'
import type { Tab } from '../../../stores/workspace'
import { useText } from '../../../i18n'
import { defaults, registry, type Header, type Options } from '../../../engines/file/registry'
import {
  output,
  render,
  scopeDefaults,
  isolate,
  scaleSize,
  type Scope,
} from '../../../engines/file/output'
import { decode } from '../../../engines/file/pipeline'
import { stem, Names } from '../../../engines/file/names'
import { saveExport } from '../../../services/exportFiles'
import { nativeSave, downloadProject, cancelled } from '../../../services/files'
import { errorMessage, receipt } from '../../../services/lifecycle'
import { Sizing } from './Import'
import { FormatFields, Presets } from './Options'
import { Choice, Dimensions, Num, Toggle } from '../Fields'
import type { Size } from '../../../core/types/geometry'
import { resources } from '../../../services/resources'
import type { RasterDocument } from '../../../core/document/model'
export function ScopeFields({ scope: s, on }: { scope: Scope; on: (p: Scope) => void }) {
  const t = useText()
  return (
    <>
      <Choice
        name="exportRange"
        value={s.bounds}
        items={['documentBounds', 'layerBounds', 'trimBounds']}
        on={(bounds) => on({ ...s, bounds })}
      />
      <Choice
        name="exportBackdrop"
        value={s.backdrop}
        items={['selectedResult', 'layerContent', 'withBackdrop', 'visibleComposite']}
        on={(backdrop) => on({ ...s, backdrop })}
      />
      {s.backdrop === 'selectedResult' && (
        <Choice
          name="clippingMask"
          value={s.clipping}
          items={['originalContent', 'clippedResult', 'fullChain']}
          on={(clipping) => on({ ...s, clipping })}
        />
      )}
      <Num name="padding" value={s.padding} on={(padding) => on({ ...s, padding })} />
      <Toggle name="includeHidden" value={s.hidden} on={(hidden) => on({ ...s, hidden })} />
      <Toggle name="includeParents" value={s.parent} on={(parent) => on({ ...s, parent })} />
      <p>
        {t.selectionWarn} {t.backdropWarning}
      </p>
    </>
  )
}
type Preview = { source: RasterDocument; blob: Blob; h: Header; bitmap: ImageBitmap; ms: number }
function Compare({ value: { source, bitmap, blob, h, ms } }: { value: Preview }) {
  const t = useText()
  const [mode, set] = useState('afterOutput'),
    [zoom, change] = useState(0),
    [grid, toggle] = useState(true),
    [split, move] = useState(50)
  const original = useRef<HTMLCanvasElement>(null),
    result = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const before = original.current!,
      after = result.current!
    function paint(canvas: HTMLCanvasElement, s: HTMLCanvasElement | ImageBitmap) {
      const k = zoom ? 1 : Math.min(1, 1440 / s.width, 1440 / s.height)
      canvas.width = Math.max(1, Math.round(s.width * k))
      canvas.height = Math.max(1, Math.round(s.height * k))
      canvas.getContext('2d')!.drawImage(s, 0, 0, canvas.width, canvas.height)
    }
    if (mode !== 'afterOutput') {
      const ctx = render(source)
      try {
        paint(before, ctx.canvas)
      } finally {
        ctx.canvas.width = 0
      }
    } else before.width = 0
    if (mode !== 'beforeOutput') paint(after, bitmap)
    else after.width = 0
  }, [source, bitmap, mode, zoom])
  const input = Number(source.metadata.sourceSize)
  return (
    <div className="compare">
      <div className="file-row">
        <Choice
          name="previewMode"
          value={mode}
          items={['beforeOutput', 'afterOutput', 'sideBySide', 'splitOutput']}
          on={set}
        />
        <button onClick={() => change(Math.max(0.125, (zoom || 1) / 2))} title={t.zoomOut}>
          −
        </button>
        <button onClick={() => change(Math.min(8, (zoom || 1) * 2))} title={t.zoomIn}>
          +
        </button>
        <button onClick={() => change(0)}>{t.fit}</button>
        <button onClick={() => change(1)}>100%</button>
        <Toggle name="gridPreview" value={grid} on={toggle} />
      </div>
      <div className={'file-preview ' + (grid ? 'checker' : '')}>
        <div
          className={'compare-images ' + mode}
          style={
            zoom
              ? {
                  width:
                    (mode === 'beforeOutput' ? source.width : bitmap.width) *
                    zoom *
                    (mode === 'sideBySide' ? 2 : 1),
                  height: (mode === 'beforeOutput' ? source.height : bitmap.height) * zoom,
                }
              : undefined
          }
        >
          <canvas ref={original} hidden={mode === 'afterOutput'} />
          <canvas
            ref={result}
            hidden={mode === 'beforeOutput'}
            style={mode === 'splitOutput' ? { clipPath: 'inset(0 0 0 ' + split + '%)' } : undefined}
          />
        </div>
      </div>
      {mode === 'splitOutput' && (
        <input
          type="range"
          aria-label={t.dragSplit}
          min={0}
          max={100}
          value={split}
          onChange={(e) => move(+e.target.value)}
        />
      )}
      <p>
        {t.beforeOutput} · <Dimensions value={source} />{' '}
        {input > 0 && <>· {input.toLocaleString()} B</>}
        <br />
        {registry[h.format].name} · <Dimensions value={bitmap} /> · {h.alpha ? 'α' : 'RGB'} ·{' '}
        {t.bytesActual} <strong>{blob.size.toLocaleString()}</strong>{' '}
        {input > 0 && (
          <>
            · {t.sizeRatio} {((blob.size / input) * 100).toFixed(1)}%
          </>
        )}{' '}
        · <span className="elapsed">{ms.toFixed()} ms</span>
      </p>
    </div>
  )
}
export function ExportDialog({
  tab,
  dismiss,
  kind,
}: {
  tab: Tab
  dismiss: () => void
  kind: 'export' | 'exportAs' | 'exportSelected' | 'exportPSD'
}) {
  const { doc, selected } = tab,
    t = useText(),
    initial = () => defaults(kind === 'exportPSD' ? 'psd' : 'png', doc.resolution)
  const [o, set] = useState<Options>(initial),
    [name, rename] = useState(stem(doc.name)),
    [scope, select] = useState(scopeDefaults)
  const [target, resize] = useState<Size>(),
    [writing, write] = useState(false),
    [error, fail] = useState('')
  const job = useMemo(
    () => ({ o, scope, target, doc, selected, kind }),
    [o, scope, target, doc, selected, kind],
  )
  const [result, update] = useState<{ job: typeof job; value?: Preview; error?: unknown }>()
  const current = result?.job === job ? result : undefined,
    value = current?.value
  const [base, remember] = useState<Size>({ width: doc.width, height: doc.height })
  useEffect(() => {
    const c = new AbortController(),
      signal = c.signal
    let bitmap: ImageBitmap | undefined
    const timer = setTimeout(async () => {
      const release = resources.pin(job.doc)
      try {
        const start = performance.now()
        const source =
          job.kind === 'exportSelected'
            ? await isolate(job.doc, job.selected, job.scope, signal)
            : job.doc
        if (!signal.aborted) remember({ width: source.width, height: source.height })
        const { blob, h } = await output(source, job.o, signal, job.target)
        bitmap = await decode(blob, h, signal, (h.pages?.length ?? 1) - 1)
        if (!signal.aborted)
          update({ job, value: { blob, h, source, bitmap, ms: performance.now() - start } })
        else bitmap.close()
      } catch (error) {
        if (!signal.aborted) update({ job, error })
      } finally {
        release()
      }
    }, 210)
    return () => {
      clearTimeout(timer)
      c.abort()
      bitmap?.close()
    }
  }, [job])
  const size = target ?? scaleSize(base, o.scale)
  const chosen = new Names().next(
    name.replace(/\.(png|jpe?g|tiff?|webp|bmp|tga|avif|ico|gif|svg|psd|bcanvas)$/i, ''),
    o.format,
  )
  async function save(native: boolean) {
    if (!value) return
    write(true)
    fail('')
    try {
      if (native) await saveExport(value.blob, chosen, o.format)
      else downloadProject(value.blob, chosen)
      receipt((native ? t.fileWritten : t.requestSent) + ' · ' + chosen)
      dismiss()
    } catch (e) {
      fail(cancelled(e) ? t.cancelled : errorMessage(e, 'saveError'))
      write(false)
    }
  }
  return (
    <Dialog title={t[kind]} dismiss={writing ? undefined : dismiss}>
      <div className="file-form export-layout">
        {value ? (
          <Compare value={value} />
        ) : (
          <div className="compare idle">
            {current?.error ? (
              <p role="alert" className="warning">
                {errorMessage(current.error, 'exportError')}
              </p>
            ) : (
              <>
                <progress />
                {t.previewBusy}
              </>
            )}
          </div>
        )}
        <fieldset disabled={writing} className="file-options">
          <label>
            {t.fileName}
            <input value={name} maxLength={125} onChange={(e) => rename(e.target.value)} />
          </label>
          <Presets
            o={o}
            on={(options) => {
              set(options)
              resize(undefined)
            }}
            ppi={doc.resolution}
          />
          {kind === 'exportSelected' && (
            <ScopeFields
              scope={scope}
              on={(v) => {
                select(v)
                resize(undefined)
              }}
            />
          )}
          <FormatFields o={o} on={set} />
          {!['ico', 'psd'].includes(o.format) && (
            <>
              <Sizing
                source={base}
                value={size}
                on={(s) => {
                  resize(s)
                  set({ ...o, scale: (s.width / base.width) * 100 })
                }}
              />
              {registry[o.format].density && (
                <p>
                  {t.physicalPrint} · {(size.width / o.ppi).toFixed(2)} ×{' '}
                  {(size.height / o.ppi).toFixed(2)} in
                </p>
              )}
            </>
          )}
        </fieldset>
      </div>
      <footer className="file-footer">
        <small className="warning">{error || chosen}</small>
        <button
          disabled={writing}
          onClick={() => {
            set(initial())
            resize(undefined)
            select(scopeDefaults)
            rename(stem(doc.name))
          }}
        >
          {t.resetOptions}
        </button>
        <button disabled={writing} onClick={dismiss}>
          {t.cancel}
        </button>
        {nativeSave() && (
          <button disabled={!value || writing} onClick={() => void save(true)}>
            {t.writeTo}
          </button>
        )}
        <button className="primary" disabled={!value || writing} onClick={() => void save(false)}>
          {t.export}
        </button>
      </footer>
    </Dialog>
  )
}
