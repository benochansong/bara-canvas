import { useState, useRef } from 'react'
import type { Tab } from '../../../stores/workspace'
import { Dialog } from '../../../components/Dialog'
import { useText } from '../../../i18n'
import { accept, outputs, registry, type Header } from '../../../engines/file/registry'
import {
  listLayers,
  naming,
  recipe,
  targets,
  types,
  entries,
  archive,
  processFile,
  dimensions,
  type Source,
  type Recipe,
  type Item,
} from '../../../engines/file/batch'
import { Names } from '../../../engines/file/names'
import { check, MiB } from '../../../engines/file/project/limits'
import { resources } from '../../../services/resources'
import { writeFolder, supportsFolder } from '../../../services/exportFiles'
import { downloadProject, cancelled } from '../../../services/files'
import { errorMessage } from '../../../services/lifecycle'
import { Choice, Dimensions, Num, Toggle } from '../Fields'
import { FormatFields } from './Options'
import { ScopeFields } from './Export'

type Row = {
  source: Source
  item?: Item
  error?: string
  header?: Header
  progress?: number
  status: 'waitingFile' | 'processingImage' | 'fileFailed' | 'fileComplete'
}
const waiting = (source: Source): Row => ({ source, status: 'waitingFile' })
export function FileBatch({
  tab,
  dismiss,
  kind,
}: {
  tab?: Tab
  dismiss: () => void
  kind: 'layersToFiles' | 'gameAssets' | 'batchExport' | 'convertFiles'
}) {
  const t = useText(),
    asset = kind === 'gameAssets',
    batch = kind === 'batchExport' || kind === 'convertFiles'
  const [r, set] = useState<Recipe>(() => {
    const v = recipe(tab?.doc.resolution)
    if (asset) v.asset = 'colorTexture'
    if (!batch) v.scope.hidden = true
    return v
  })
  const [target, select] = useState<(typeof targets)[number]>(
      asset ? 'compositeFile' : 'eachLayer',
    ),
    [subs, toggle] = useState(true)
  const [list, replace] = useState<Row[]>([]),
    [busy, run] = useState(false),
    [status, show] = useState('')
  const input = useRef<HTMLInputElement>(null),
    active = useRef<AbortController | null>(null),
    names = useRef(new Names())
  const update = (p: Partial<Recipe>) => set({ ...r, ...p })
  const done = list.flatMap((j) => (j.item ? [j.item] : []))
  const setOption = (options: Recipe['options']) => update({ options })
  async function start(action: 'all' | 'retry' | 'zip' | 'folder') {
    const c = new AbortController()
    active.current = c
    run(true)
    show('')
    const release = tab && !batch ? resources.pin(tab.doc) : undefined
    try {
      if (action === 'folder' || action === 'zip') {
        const files = entries(done)
        if (action === 'folder') {
          await writeFolder(files, c.signal, (n) => show(n + ' / ' + files.length))
          show(t.fileWritten + ' · ' + files.length)
        } else {
          show(t.packing)
          const zip = await archive(files, c.signal)
          c.signal.throwIfAborted()
          downloadProject(zip, asset ? 'GameAssets.zip' : 'BARA-images.zip')
          show(t.requestSent + ' · ' + zip.size.toLocaleString() + ' B')
        }
        return
      }
      const append = asset && action === 'all'
      const start = append ? list.length : 0
      const rows =
        action === 'retry'
          ? list.slice()
          : batch
            ? list.map((v) => waiting(v.source))
            : [...(append ? list : []), ...listLayers(tab!, target, subs).map(waiting)]
      check(rows.length > start, 'noPixels')
      if (!append && action !== 'retry') names.current = new Names()
      let bytes = rows.reduce((n, j) => n + (j.item?.blob.size ?? 0), 0)
      replace(rows.slice())
      for (const [i, j] of rows.entries()) {
        if (c.signal.aborted) break
        if (i < start || (action === 'retry' && j.status !== 'fileFailed')) continue
        const patch = (change: Partial<Row>) => {
          rows[i] = { ...rows[i]!, ...change }
          replace(rows.slice())
        }
        patch({ status: 'processingImage', error: undefined, progress: undefined })
        show(
          i +
            1 +
            ' / ' +
            rows.length +
            ' · ' +
            j.source.name +
            ' → ' +
            registry[r.options.format].name,
        )
        try {
          const item = await processFile(
            j.source,
            tab,
            r,
            names.current,
            i,
            c.signal,
            (h) => patch({ header: h }),
            (fraction) => patch({ progress: fraction }),
          )
          check(bytes + item.blob.size <= 256 * MiB, 'tooLarge')
          bytes += item.blob.size
          patch({ status: 'fileComplete', item, progress: 1 })
        } catch (e) {
          patch(
            c.signal.aborted
              ? { status: 'waitingFile', progress: undefined }
              : { status: 'fileFailed', error: errorMessage(e, 'exportError') },
          )
        }
      }
      show(c.signal.aborted ? t.cancelled : '')
    } catch (e) {
      show(cancelled(e) ? t.cancelled : errorMessage(e, 'exportError'))
    } finally {
      release?.()
      active.current = null
      run(false)
    }
  }
  const o = r.options
  return (
    <Dialog title={t[kind]} dismiss={busy ? () => active.current?.abort() : dismiss}>
      <fieldset className="file-form export-layout" disabled={busy}>
        <div className="file-jobs">
          <div className="file-row">
            {batch && (
              <>
                <input
                  ref={input}
                  hidden
                  type="file"
                  multiple
                  accept={accept}
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? [])
                    replace([
                      ...list,
                      ...files.map((file, i) =>
                        waiting({ file, name: file.name, index: list.length + i + 1 }),
                      ),
                    ])
                    e.target.value = ''
                  }}
                />
                <button onClick={() => input.current?.click()}>{t.chooseFiles}</button>
              </>
            )}
            <button
              onClick={() => {
                replace([])
                show('')
              }}
            >
              {t.clearFiles}
            </button>
            <b>
              {done.length} / {list.length}
            </b>{' '}
            · {done.reduce((n, j) => n + j.blob.size, 0).toLocaleString()} B
          </div>
          <p>{asset ? t.assetNotice : batch ? t.batchNote : t.selectionWarn}</p>
          <div className="file-queue">
            {list.map(({ source: s, item, error, header, status, progress }, i) => (
              <div key={i} className="queued-file">
                <div>
                  <strong>{s.name}</strong>{' '}
                  {s.file && <small>{s.file.size.toLocaleString()} B</small>}{' '}
                  {header && (
                    <small>
                      {registry[header.format].name} <Dimensions value={header} />
                    </small>
                  )}{' '}
                  · {t[status]}
                  {status === 'processingImage' && <progress max={1} value={progress} />}
                  {error && <span className="warning"> {error}</span>}
                  {item && (
                    <small>
                      {item.name} · <Dimensions value={dimensions(item.h)} /> ·{' '}
                      {item.blob.size.toLocaleString()} B
                    </small>
                  )}
                </div>
                {item && (
                  <button onClick={() => downloadProject(item.blob, item.name.split('/').at(-1)!)}>
                    {t.download}
                  </button>
                )}
                <button title={t.removeJob} onClick={() => replace(list.filter((_, k) => k !== i))}>
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="file-options">
          {!batch && (
            <>
              <Choice name="exportScope" value={target} items={targets} on={select} />
              {target === 'eachGroup' && <Toggle name="subgroups" value={subs} on={toggle} />}
              {target !== 'compositeFile' && (
                <>
                  <ScopeFields scope={r.scope} on={(scope) => update({ scope })} />
                  <Toggle
                    name="folderPath"
                    value={r.folders}
                    on={(folders) => update({ folders })}
                  />
                  <Choice
                    name="filenameRule"
                    value={r.rule}
                    items={naming}
                    on={(rule) => update({ rule })}
                  />
                </>
              )}
            </>
          )}
          {r.asset && (
            <>
              <Choice
                name="assetType"
                items={types}
                value={r.asset}
                on={(asset) => update({ asset })}
              />
              <Choice
                name="intent"
                items={['sRGB', 'Linear', 'Data']}
                value={r.intent}
                on={(intent) => update({ intent })}
              />
              <Toggle name="powerTwo" value={r.power} on={(power) => update({ power })} />
              <Toggle name="squarePad" value={r.square} on={(square) => update({ square })} />
              <Toggle
                name="pixelArt"
                value={o.method === 'nearest'}
                on={(on) => setOption({ ...o, method: on ? 'nearest' : 'autoFilter' })}
              />
              <label>
                {t.resolutionPreset}
                <select
                  aria-label={t.resolutionPreset}
                  value={r.mode === 'originalSize' ? '' : r.target.width}
                  onChange={(e) => {
                    const n = +e.target.value
                    update(
                      n
                        ? { target: { width: n, height: n }, mode: 'maxSize' }
                        : { mode: 'originalSize' },
                    )
                  }}
                >
                  <option value="">{t.originalSize}</option>
                  {[64, 128, 256, 512, 1024, 2048, 4096, 8192].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <FormatFields
            o={o}
            on={setOption}
            list={asset ? ['png', 'webp', 'tga'] : outputs.filter((x) => x !== 'psd')}
          />
          {o.format !== 'ico' && (
            <>
              <Choice
                name="outputSize"
                items={['originalSize', 'maxSize', 'fixedSize']}
                value={r.mode}
                on={(mode) => update({ mode })}
              />
              {r.mode !== 'originalSize' ? (
                <div className="fields">
                  {(['width', 'height'] as const).map((k) => (
                    <Num
                      key={k}
                      name={k}
                      value={r.target[k]}
                      on={(n) => update({ target: { ...r.target, [k]: n } })}
                    />
                  ))}
                </div>
              ) : (
                <Num
                  name="scalePercent"
                  value={o.scale}
                  on={(scale) => setOption({ ...o, scale })}
                />
              )}
            </>
          )}
          {(['prefix', 'suffix'] as const).map((k) => (
            <label key={k}>
              {t[k]}
              <input
                maxLength={35}
                value={r[k]}
                onChange={(e) => update({ [k]: e.target.value })}
              />
            </label>
          ))}
          <Toggle name="numbering" value={r.numbering} on={(numbering) => update({ numbering })} />
        </div>
      </fieldset>
      <footer className="file-footer">
        <small role="status">
          {status}
          {busy && <progress />}
        </small>
        <button onClick={() => (busy ? active.current?.abort() : dismiss())}>
          {busy ? t.cancel : t.close}
        </button>
        {supportsFolder() && (
          <button disabled={busy || !done.length} onClick={() => void start('folder')}>
            {t.chooseDir}
          </button>
        )}
        <button disabled={busy || !done.length} onClick={() => void start('zip')}>
          {t.zipResults}
        </button>
        <button disabled={busy || !list.some((j) => j.error)} onClick={() => void start('retry')}>
          {t.retryFiles}
        </button>
        <button
          className="primary"
          disabled={busy || (batch && !list.length)}
          onClick={() => void start('all')}
        >
          {asset ? t.addAssets : t.processList}
        </button>
      </footer>
    </Dialog>
  )
}
