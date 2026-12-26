import { ui as chroma } from '../../stores/chroma'
import { dialogFor } from '../../stores/alignment'
import { useEffect, useState } from 'react'
import { FileBox, FolderOpen, X } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { Language } from '../../components/Language'
import { useLocale, useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { makePreview } from '../../engines/file/project/preview'
import { resources } from '../../services/resources'
import { notice, openSources, pendingRecovery } from '../../services/lifecycle'
import { invalidateRecovery } from '../../services/autosave'
import { configure, intervals, useSettings } from '../../services/storage/preferences'
import { removeRecord, trimRecent, useLibrary } from '../../services/storage/library'
import type { Recent, Recovery, Summary } from '../../services/storage/database'

const size = (bytes: number) =>
  bytes >= 1048576 ? (bytes / 1048576).toFixed(2) + ' MiB' : Math.ceil(bytes / 1024) + ' KiB'
function useDate() {
  const language = useLocale((s) => s.language)
  const t = useText()
  return (date: number | null) =>
    date
      ? new Date(date).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })
      : t.never
}
function Thumbnail({ blob }: { blob: Blob }) {
  const [url, set] = useState<string>()
  useEffect(() => {
    const src = URL.createObjectURL(blob)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [blob])
  return <img alt="" className="project-preview" src={url} />
}

interface Props {
  dismiss: () => void
}
interface Browse {
  browse: (fileName?: string) => void
}
function Entry({ item, backup = false }: { item: Summary; backup?: boolean }) {
  const t = useText()
  const date = useDate()
  return (
    <>
      <Thumbnail blob={item.preview} />
      <span className="entry-details">
        <strong>{item.name}</strong>
        <small>
          {item.width} × {item.height} px · {size(item.size)}
        </small>
        <small>
          {backup ? t.lastAuto : t.lastOpened} · {date(item.at)}
        </small>
        <small>
          {backup ? t.lastSavedAt : t.modifiedAt} ·{' '}
          {date(backup ? item.lastSavedAt : item.modifiedAt)}
        </small>
      </span>
    </>
  )
}
export function Recents({
  browse,
  inline = false,
  dismiss,
}: Props & Browse & { inline?: boolean }) {
  const t = useText()
  const recent = useLibrary((s) => s.recent)
  const [byName, sort] = useState(false)
  const list = byName ? [...recent].sort((a, b) => a.name.localeCompare(b.name)) : recent
  if (!list.length) return inline ? null : <p>{t.noRecent}</p>
  async function reopen(item: Recent) {
    dismiss()
    if (item.handle) {
      try {
        await item.handle.getFile()
        await openSources([item.handle])
        return
      } catch {
        notice(t.openError)
      }
    }
    browse(item.fileName)
  }
  return (
    <div className="library">
      <div className="library-header">
        {inline && <h2>{t.recent}</h2>}
        <select
          aria-label={t.sort}
          value={byName ? 'name' : 'date'}
          onChange={(e) => sort(e.target.value === 'name')}
        >
          <option value="date">{t.lastOpened}</option>
          <option value="name">{t.byName}</option>
        </select>
        <button
          onClick={() => {
            if (confirm(t.confirmClear)) void removeRecord('recent')
          }}
        >
          {t.clearRecent}
        </button>
      </div>
      {list.map((item) => (
        <div className="record" key={item.id}>
          <button className="record-open" onClick={() => void reopen(item)}>
            <Entry item={item} />
            <small>{item.handle ? t.available : t.reselect}</small>
          </button>
          <button
            aria-label={t.remove}
            title={t.remove}
            onClick={() => {
              if (confirm(t.confirmRemove)) void removeRecord('recent', item.id)
            }}
          >
            <X />
          </button>
        </div>
      ))}
    </div>
  )
}
export function OpenDialog({ browse, dismiss, recent }: { recent: boolean } & Props & Browse) {
  const t = useText()
  return (
    <Dialog title={recent ? t.openRecent : t.openFile} dismiss={dismiss}>
      <button
        className="browse"
        onClick={() => {
          dismiss()
          browse()
        }}
      >
        <FolderOpen />
        {t.browse}
        <small>.bcanvas · PNG · JPEG · WebP · PSD · TIFF · SVG…</small>
      </button>
      <Recents browse={browse} dismiss={dismiss} />
    </Dialog>
  )
}
export function RecoveryCenter({ dismiss }: Props) {
  const t = useText()
  useLibrary((s) => s.recovery)
  useWorkspace((s) => s.tabs)
  const list = pendingRecovery()
  function recover(entries: Recovery[]) {
    dismiss()
    void openSources(
      [...entries].sort((a, b) => (a.owner?.path.length ?? 0) - (b.owner?.path.length ?? 0)),
    )
  }
  async function discard(entries: Recovery[]) {
    if (!confirm(t.confirmDiscard)) return
    for (const item of entries) {
      invalidateRecovery(item.id)
      await removeRecord('recovery', item.id)
    }
    if (!pendingRecovery().length) dismiss()
  }
  return (
    <Dialog title={t.recoveryCenter} dismiss={dismiss}>
      <p>{t.recoveryHint}</p>
      <p>{t.sessionOnly}</p>
      {!list.length && <p>{t.noRecovery}</p>}
      {list.map((item) => (
        <div key={item.id} className="record">
          <Entry item={item} backup />
          <div className="record-actions">
            <button onClick={() => recover([item])}>{t.recover}</button>
            <button className="danger" onClick={() => void discard([item])}>
              {t.discardBackup}
            </button>
          </div>
        </div>
      ))}
      {!!list.length && (
        <footer>
          <button onClick={() => void discard(list)}>{t.discardAll}</button>
          <button className="primary" onClick={() => recover(list)}>
            {t.recoverAll}
          </button>
        </footer>
      )}
    </Dialog>
  )
}

import { HistorySettings } from '../panels/history/Settings'
import { formats } from '../../engines/file/registry'
import { fileStats } from '../../engines/file/pipeline'
import { QuickPreferences } from './files/Options'
import { TabletButtons } from '../brush/Panel'
import { DisplayPreferences } from './Display'
export function Preferences({ dismiss, manage }: Props & { manage: () => void }) {
  const t = useText()
  const settings = useSettings()
  const { recovery, recent } = useLibrary()
  const [usage, set] = useState<number>()
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then((s) => set(s.usage))
      .catch(() => set(undefined))
  }, [recovery, recent])
  return (
    <Dialog title={t.preferences} dismiss={dismiss}>
      <button
        onClick={() => {
          dismiss()
          chroma({ preferences: true })
        }}
      >
        {t.chromaSettings}
      </button>
      <div className="setting">
        {t.language}
        <Language />
      </div>
      <button
        onClick={() => {
          dismiss()
          dialogFor(undefined, 'alSettings')
        }}
      >
        {t.alSettings}
      </button>
      <TabletButtons dismiss={dismiss} />
      <DisplayPreferences />
      <QuickPreferences />
      <details className="display-prefs">
        <summary>{t.fileDiagnostics}</summary>
        <p>
          Workers {fileStats.workers} · ✓ {fileStats.completed} · × {fileStats.failed} ·{' '}
          {fileStats.ms.toFixed()} ms
        </p>
        {formats.map((f) => (
          <div className="setting" key={f.id}>
            {f.name} · {t[f.status]}
            <small>
              {f.maximum}px · {f.compression}
            </small>
          </div>
        ))}
      </details>
      <details className="display-prefs">
        <summary>{t.historySettings}</summary>
        <HistorySettings />
      </details>
      <h3>{t.handling}</h3>
      <div className="setting">
        {t.defaultFormat}
        <span>
          <FileBox /> .bcanvas
        </span>
      </div>
      <div className="setting">
        {t.autoSave}
        <select
          aria-label={t.autoSave}
          value={settings.seconds}
          onChange={(e) => configure({ seconds: Number(e.target.value) })}
        >
          {intervals.map((n) => (
            <option key={n} value={n}>
              {!n
                ? t.off
                : n === 30
                  ? '30 ' + t.seconds
                  : n / 60 + ' ' + (n === 60 ? t.minute : t.minutes)}
            </option>
          ))}
        </select>
      </div>
      <small>{t.autoHint}</small>
      <div className="setting">
        {t.startup}
        <input
          type="checkbox"
          aria-label={t.startup}
          checked={settings.recovery}
          onChange={(e) => configure({ recovery: e.target.checked })}
        />
      </div>
      <div className="setting">
        {t.limit}
        <select
          aria-label={t.limit}
          value={settings.limit}
          onChange={(e) => {
            const limit = Number(e.target.value)
            if (limit < recent.length && !confirm(t.confirmRemove)) return
            configure({ limit })
            void trimRecent()
          }}
        >
          {Array.from({ length: 20 }, (_, i) => (
            <option key={i}>{i + 1}</option>
          ))}
        </select>
      </div>
      <div className="setting">
        {t.previewGeneration}
        <small>{t.required} · 512 px</small>
      </div>
      <div className="setting">
        {t.integrity}
        <small>{t.required} · SHA-256</small>
      </div>
      <h3>{t.storage}</h3>
      <div className="setting">
        {t.storageUse}
        <small className="storage-use">{usage === undefined ? t.unknown : size(usage)}</small>
      </div>
      <div className="setting">
        {t.autoUse}
        <small>{size(recovery.reduce((n, r) => n + r.size, 0))}</small>
      </div>
      <button onClick={manage}>{t.recoveryCenter}</button>
      <button
        disabled={!recovery.length}
        onClick={() => {
          if (confirm(t.confirmDiscard)) {
            invalidateRecovery()
            void removeRecord('recovery')
          }
        }}
      >
        {t.clearRecovery}
      </button>
      <button
        disabled={!recent.length}
        onClick={() => {
          if (confirm(t.confirmClear)) void removeRecord('recent')
        }}
      >
        {t.clearRecent}
      </button>
    </Dialog>
  )
}

export function Information({ tab, dismiss }: Props & { tab: Tab }) {
  const t = useText(),
    date = useDate()
  const { doc } = tab
  const [preview, set] = useState<Blob>()
  useEffect(() => {
    let valid = true
    void makePreview(doc)
      .then((blob) => {
        if (valid) set(blob)
      })
      .catch(() => {
        if (valid) notice(t.canvasError)
      })
    return () => {
      valid = false
    }
  }, [doc, t])
  const rows = [
    [t.projectName, doc.name],
    [t.dimensions, doc.width + ' × ' + doc.height + ' px'],
    [t.resolution, doc.resolution + ' PPI'],
    [t.mode, doc.colorMode],
    [t.bitDepth, doc.bitDepth + '-bit'],
    [t.layers, doc.layers.length],
    [t.estimated, size(doc.width * doc.height * 4 + resources.bytes(doc))],
    [t.fileSize, tab.fileSize ? size(tab.fileSize) : t.unknown],
    [t.createdAt, date(doc.createdAt)],
    [t.modifiedAt, date(doc.modifiedAt)],
    [t.lastSavedAt, date(doc.lastSavedAt)],
    [t.revision, doc.revision],
    [t.formatVersion, doc.formatVersion],
  ]
  return (
    <Dialog title={t.info} dismiss={dismiss}>
      {preview && <Thumbnail blob={preview} />}
      <div className="setting">
        {t.physicalPrint}
        <span>
          {(doc.width / doc.resolution).toFixed(2)} × {(doc.height / doc.resolution).toFixed(2)} in
        </span>
      </div>
      {doc.metadata.format && (
        <details open>
          <summary>
            {t.metadata} · {doc.metadata.format}
          </summary>
          <p>
            {doc.metadata.sourceMode} {doc.metadata.sourceDepth} bit · {doc.metadata.sourceSize} B ·{' '}
            {doc.metadata.profile} · α {doc.metadata.alpha} · {doc.metadata.density} PPI
          </p>
          {Object.entries(doc.metadata)
            .filter(([k]) =>
              [
                'author',
                'copyright',
                'model',
                'date',
                'software',
                'gps',
                'exif',
                'iptc',
                'xmp',
                'orientation',
              ].includes(k),
            )
            .map(([k, v]) => (
              <div className="setting" key={k}>
                {k}
                <span>{v}</span>
              </div>
            ))}
          <p>{t.profileNote}</p>
        </details>
      )}
      {rows.map(([label, value]) => (
        <div className="setting" key={label}>
          {label}
          <span>{value}</span>
        </div>
      ))}
    </Dialog>
  )
}
