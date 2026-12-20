import { useRef, useState } from 'react'
import { zipSync } from 'fflate'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { batchFile, batchName, type BatchSettings, type Job } from '../../engines/image/batch'
import { filters } from '../../engines/image/filters'
import { fits, size } from '../../engines/image/units'
import { openImage, errorKey } from '../../engines/image/controller'
import { Choice, Dimensions, Toggle, Num } from './Fields'

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function Batch() {
  const t = useText()
  const [settings, set] = useState<BatchSettings>({
    target: size(1024, 1024),
    fit: 'fitInside',
    format: 'png',
    quality: 95,
    preserve: true,
    prefix: '',
    suffix: '_resized',
    numbering: true,
    method: 'autoFilter',
  })
  const [jobs, replace] = useState<(Job & { error?: string })[]>([])
  const [busy, run] = useState(false),
    abort = useRef<AbortController | null>(null),
    input = useRef<HTMLInputElement>(null)
  const [error, show] = useState('')
  const update = (u: Partial<BatchSettings>) => set({ ...settings, ...u })
  async function start(retry = false) {
    const controller = new AbortController()
    abort.current = controller
    run(true)
    show('')
    try {
      for (const [i, j] of jobs.entries()) {
        if (controller.signal.aborted) break
        if (retry && j.status !== 'fileFailed') continue
        const patch = (p: Partial<typeof j>) =>
          replace((list) => list.map((v, k) => (i !== k ? v : { ...v, ...p })))
        patch({ status: 'processingImage', progress: 0, error: undefined, blob: undefined })
        try {
          const blob = await batchFile(
            j.file,
            settings,
            controller.signal,
            (progress) => patch({ progress }),
            (source, target) => patch({ source, target }),
          )
          patch({ blob, status: 'fileComplete', progress: 1, name: batchName(j.file, i, settings) })
        } catch (e) {
          patch(
            controller.signal.aborted
              ? { status: 'waitingFile', progress: 0 }
              : { status: 'fileFailed', error: t[errorKey(e)] },
          )
        }
      }
    } finally {
      run(false)
      abort.current = null
    }
  }
  const done = jobs.filter((j) => j.blob)
  async function archive() {
    try {
      const files: Record<string, Uint8Array> = {}
      if (done.reduce((n, j) => n + j.blob!.size, 0) > 256 * 1024 * 1024) throw Error('tooLarge')
      for (const j of done) {
        let name = j.name!,
          i = 1
        while (Object.hasOwn(files, name)) name = i++ + '_' + j.name
        files[name] = new Uint8Array(await j.blob!.arrayBuffer())
      }
      const data = zipSync(files, { level: 0 })
      download(new Blob([new Uint8Array(data)], { type: 'application/zip' }), 'BARA-images.zip')
    } catch (e) {
      show(t[errorKey(e)])
    }
  }
  return (
    <Dialog title={t.batchResize} dismiss={busy ? undefined : () => openImage()}>
      <fieldset className="image-form batch" disabled={busy}>
        <div className="image-fields">
          <Toggle
            name="percentUnit"
            value={settings.percent !== undefined}
            on={(on) => update({ percent: on ? 50 : undefined })}
          />
          {settings.percent === undefined ? (
            (['width', 'height'] as const).map((axis) => (
              <Num
                key={axis}
                name={axis}
                value={settings.target[axis]}
                on={(n) => update({ target: { ...settings.target, [axis]: Math.round(n) } })}
              />
            ))
          ) : (
            <Num label="%" value={settings.percent} on={(percent) => update({ percent })} />
          )}
          <Choice name="fitMode" value={settings.fit} items={fits} on={(fit) => update({ fit })} />
          <Choice
            name="transformQuality"
            items={filters}
            value={settings.method}
            on={(method) => update({ method })}
          />
          <Choice
            name="format"
            items={['png', 'jpeg'] as const}
            value={settings.format}
            on={(format) => update({ format })}
          />
          {settings.format === 'jpeg' ? (
            <Num
              name="quality"
              value={settings.quality}
              on={(v) => update({ quality: Math.max(1, Math.min(100, v)) })}
            />
          ) : (
            <Toggle
              name="keepAlpha"
              value={settings.preserve}
              on={(preserve) => update({ preserve })}
            />
          )}
          {(['prefix', 'suffix'] as const).map((k) => (
            <label key={k}>
              {k === 'prefix' ? t.prefixName : t.suffixName}
              <input value={settings[k]} onChange={(e) => update({ [k]: e.target.value })} />
            </label>
          ))}
          <Toggle
            name="numberFiles"
            value={settings.numbering}
            on={(numbering) => update({ numbering })}
          />
        </div>
        <div>
          <div className="image-inline">
            <input
              ref={input}
              type="file"
              hidden
              multiple
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                replace((v) => [
                  ...v,
                  ...files.map((file) => ({ file, progress: 0, status: 'waitingFile' as const })),
                ])
              }}
            />
            <button onClick={() => input.current?.click()}>{t.addBatch}</button>
            <button onClick={() => replace([])}>{t.clearBatch}</button>
            <span>
              {done.length} / {jobs.length}
            </span>
          </div>
          <div className="batch-list">
            {jobs.map((job, i) => (
              <div key={i} className="batch-job">
                <strong>{job.file.name}</strong> · {t[job.status]}
                <small>
                  {job.source && <Dimensions value={job.source} />} →{' '}
                  {job.target && <Dimensions value={job.target} />} {job.error}
                </small>
                <progress value={job.progress} max={1} />
                {job.blob && (
                  <button onClick={() => download(job.blob!, job.name!)}>{t.download}</button>
                )}
                <button title={t.remove} onClick={() => replace(jobs.filter((_, k) => k !== i))}>
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      </fieldset>
      {error && <span role="alert">{error}</span>}
      <footer>
        <button onClick={() => (busy ? abort.current?.abort() : openImage())}>
          {busy ? t.cancel : t.close}
        </button>
        <button disabled={busy || !done.length} onClick={() => void archive()}>
          {t.downloadBatch}
        </button>
        <button
          disabled={busy || !jobs.some((j) => j.status === 'fileFailed')}
          onClick={() => void start(true)}
        >
          {t.retryBatch}
        </button>
        <button className="primary" disabled={busy || !jobs.length} onClick={() => void start()}>
          {t.startBatch}
        </button>
      </footer>
    </Dialog>
  )
}
