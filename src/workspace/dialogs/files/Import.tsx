import { useEffect, useState } from 'react'
import { Dialog } from '../../../components/Dialog'
import { useText } from '../../../i18n'
import { validSize } from '../../../core/document/model'
import { firstPage, registry, sideLimit } from '../../../engines/file/registry'
import {
  defaultPlace,
  useImport,
  type ImportRequest,
  type Choice as Result,
} from '../../../engines/file/importer'
import { Choice, Dimensions, Num, Toggle } from '../Fields'
import { scaleSize } from '../../../engines/file/output'
import type { Size } from '../../../core/types/geometry'

export function Sizing({
  source,
  value,
  on,
}: {
  source: Size
  value: Size
  on: (s: Size) => void
}) {
  const [lock, toggle] = useState(true)
  return (
    <>
      <div className="fields">
        <Num
          name="width"
          value={value.width}
          on={(width) =>
            on(
              lock
                ? { width, height: Math.max(1, Math.round((width * source.height) / source.width)) }
                : { ...value, width },
            )
          }
        />
        <Num
          name="height"
          value={value.height}
          on={(height) =>
            on(
              lock
                ? {
                    height,
                    width: Math.max(1, Math.round((height * source.width) / source.height)),
                  }
                : { ...value, height },
            )
          }
        />
      </div>
      <Toggle name="lockRatio" value={lock} on={toggle} />
      <Num
        name="scalePercent"
        value={(value.width / source.width) * 100}
        on={(v) => on(scaleSize(source, v))}
      />
    </>
  )
}
export function ImportDialog() {
  const req = useImport((s) => s.request)
  return req ? <Settings data={req} /> : null
}
function Settings({ data: { file, h, report, preview, insert, finish } }: { data: ImportRequest }) {
  const t = useText(),
    [url, setUrl] = useState('')
  const [v, set] = useState<Result>({
    ...firstPage(h),
    page: 0,
    kind: report && !report.editable ? 'reference' : 'editable',
    placement: defaultPlace,
    ppi: h.ppi && h.ppi <= 100000 ? h.ppi : 72,
  })
  const update = (p: Partial<Result>) => set({ ...v, ...p })
  const { placement: p } = v
  useEffect(() => {
    if (!preview) return
    const u = URL.createObjectURL(preview)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [preview])
  return (
    <Dialog
      title={report ? t.psdReport : h.format === 'svg' ? t.svgRaster : t.importSettings}
      dismiss={() => finish()}
    >
      <div className="file-form">
        {url && (
          <div className="checker import-thumb">
            <img src={url} alt={file.name} />
          </div>
        )}
        <h3>{file.name}</h3>
        <p className={h.mismatch ? 'warning' : ''}>
          {t.detectedFormat} · {registry[h.format].name} · {t[registry[h.format].status]} ·{' '}
          {(file.size / 1024).toFixed(1)} KiB · <Dimensions value={v} /> · {h.mode} {h.depth}-bit{' '}
          {h.alpha ? ' + α' : ''} · {h.profile ?? '—'}
        </p>
        {(h.frames ?? 1) > 1 && (
          <p className="warning">
            {t.frameWarning} ({h.frames})
          </p>
        )}
        {h.depth > 8 && <p className="warning">{t.precisionWarning}</p>}
        {(!!h.profile || h.mode === 'CMYK' || h.format === 'avif') && <p>{t.profileNote}</p>}
        {report && (
          <>
            <p>
              {t.layers} {report.count} · {t.groups} {report.groups}{' '}
              {report.difference !== undefined && (
                <>
                  · {t.changedPixels} {report.difference.toFixed(3)}%
                </>
              )}
            </p>
            <p>{t.psdNote}</p>
            {!!report.warnings.length && (
              <p className="warning">
                {t.appearance} ·{' '}
                {report.warnings
                  .map((key) =>
                    key === 'noPixels' ? t.blankLayer : key === 'limit64' ? t.fileLimit : key,
                  )
                  .join(', ')}
              </p>
            )}
            <label>
              {t.sourceFile}
              <select
                aria-label={t.sourceFile}
                value={v.kind}
                onChange={(e) => update({ kind: e.target.value as Result['kind'] })}
              >
                <option value="editable" disabled={!report.editable}>
                  {t.editable}
                </option>
                <option value="reference" disabled={!report.reference}>
                  {t.reference}
                </option>
                {!insert && (
                  <option value="both" disabled={!report.reference || !report.editable}>
                    {t.both}
                  </option>
                )}
              </select>
            </label>
          </>
        )}
        {h.pages && (
          <label>
            {t.pageIndex}
            <select
              aria-label={t.pageIndex}
              value={v.page}
              onChange={(e) => update({ ...firstPage(h, +e.target.value), page: +e.target.value })}
            >
              {h.pages.map((s, i) => (
                <option key={i} value={i}>
                  {i + 1} · {s.width} × {s.height}
                </option>
              ))}
            </select>
          </label>
        )}
        {h.format === 'svg' && (
          <>
            <Sizing source={h} value={v} on={update} />
            <Toggle
              name="alpha"
              value={!v.matte}
              on={(yes) => update({ matte: yes ? undefined : '#ffffff' })}
            />
            {v.matte && (
              <label>
                {t.matte}
                <input
                  type="color"
                  value={v.matte}
                  onChange={(e) => update({ matte: e.target.value })}
                />
              </label>
            )}
          </>
        )}
        <Num name="resolution" value={v.ppi} on={(ppi) => update({ ppi })} />
        {insert && (
          <>
            <Choice
              name="placement"
              items={['originalSize', 'fitInside', 'fillImage']}
              value={p.mode}
              on={(mode) => update({ placement: { ...p, mode } })}
            />
            <Choice
              name="anchor"
              items={['centerItem', 'topLeft', 'customPosition']}
              value={p.anchor}
              on={(anchor) => update({ placement: { ...p, anchor } })}
            />
            {p.anchor === 'customPosition' && (
              <div className="fields">
                <Num label="X" value={p.x} on={(x) => update({ placement: { ...p, x } })} />
                <Num label="Y" value={p.y} on={(y) => update({ placement: { ...p, y } })} />
              </div>
            )}
          </>
        )}
        <footer>
          <button onClick={() => finish()}>{t.cancel}</button>
          <button
            className="primary"
            disabled={!validSize(v, sideLimit()) || v.ppi <= 0 || v.ppi > 100000}
            onClick={() => finish(v)}
          >
            {insert ? t.placeImage : t.openNow}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
