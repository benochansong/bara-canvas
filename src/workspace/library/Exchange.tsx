import { useRef, useState, useEffect } from 'react'
import { useLabels, type Key } from '../../i18n/library'
import { meta, slots, type Brush, type Asset, type Assets } from '../../engines/library/definition'
import {
  decode,
  encode,
  maxBytes,
  merge,
  conflicts,
  type Bundle,
} from '../../engines/library/archive'
import { vault } from '../../engines/library/vault'
import { thumbnail, swatch } from '../../engines/library/preview'
import { canvasOf, png } from '../../engines/library/source'
import { useLibrary, persist } from '../../stores/library'
import { Fields, Thumb } from './Fields'
function download(file: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export async function exportTip(brush: Brush) {
  const assets = await vault.assets(brush)
  const canvas = assets.tip ? canvasOf(assets.tip) : swatch({ brush, assets }, 512, 512, true)
  download(await png(canvas), brush.name + '.png')
}
export function Exporter({
  items,
  close,
  pack,
}: {
  items: Brush[]
  close: () => void
  pack: boolean
}) {
  const t = useLabels(),
    s = useLibrary((l) => l.data)
  const one = !pack && items.length === 1,
    b = items[0]!
  const [info, set] = useState(() => ({
      ...meta(one ? b.name : 'BARA Brushes'),
      author: one ? b.author : '',
      description: one ? b.description : '',
    })),
    [status, note] = useState<Key>()
  const controller = useRef<AbortController>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  async function save() {
    const job = (controller.current = new AbortController())
    note('loading')
    try {
      const v = await vault.assets(b)
      const preview = new Uint8Array(
        await (await png(thumbnail({ brush: b, assets: v }, 128, 'both'))).arrayBuffer(),
      )
      const bytes = await encode(s, items, info, one, (k) => vault.asset(k), preview, job.signal)
      job.signal.throwIfAborted()
      download(
        new Blob([new Uint8Array(bytes)], { type: 'application/zip' }),
        'BARA_' + info.name.replaceAll(' ', '_') + (one ? '.bbrush' : '.bbrushpack'),
      )
      close()
    } catch {
      if (!job.signal.aborted) note('invalid')
    }
  }
  return (
    <section className="bl-exchange">
      <h3>
        {one ? t.export : t.pack} · {items.length}
      </h3>
      <Fields
        v={info}
        set={set}
        fields={[['name'], ['description'], ['author'], ['version'], ['license']]}
      />
      <p>
        {items
          .slice(0, 8)
          .map((b) => b.name)
          .join(' · ')}
      </p>
      <footer>
        {status && t[status]}
        <button
          onClick={() => {
            controller.current?.abort()
            close()
          }}
        >
          {t.cancel}
        </button>
        <button
          disabled={!info.name.trim() || status === 'loading'}
          className="primary"
          onClick={save}
        >
          {t.export}
        </button>
      </footer>
    </section>
  )
}
export async function parseFile(file: File, signal: AbortSignal) {
  if (file.size > maxBytes || !file.name.match(/\.bbrush(pack)?$/i)) throw Error('invalid')
  return decode(await file.arrayBuffer(), /\.bbrush$/i.test(file.name), signal)
}
export function Importer({ bundle, close }: { bundle: Bundle; close: () => void }) {
  const t = useLabels(),
    { data, working } = useLibrary()
  const [mode, set] = useState<(typeof conflicts)[number]>(
      bundle.manifest.backup ? 'skip' : 'both',
    ),
    [folder, newFolder] = useState(false)
  const controller = useRef<AbortController>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  const existing = bundle.items.filter((b) =>
    data.items.some((a) => a.id === b.id || a.name === b.name),
  )
  const assets = new Map<string, Asset>(bundle.assets.map((a) => [a.id, a]))
  const [failed, fail] = useState(false)
  const m = bundle.manifest
  async function accept() {
    try {
      const next = merge(data, bundle, mode, folder)
      controller.current = new AbortController()
      if (await persist(next.data, next.added, controller.current.signal)) close()
    } catch {
      fail(true)
    }
  }
  return (
    <section className="bl-exchange">
      <h3>
        {m.name} · {m.format} v{m.version}
      </h3>
      <small>
        {m.author} {m.description} {m.license}
      </small>
      <p>
        {t.existing} {data.items.length} · {t.import} {bundle.items.length} · {t.duplicates}{' '}
        {existing.length} · {t.assets} {bundle.assets.length} · {(bundle.size / 1048576).toFixed(2)}{' '}
        MiB · ✓ v{m.schemaVersion}
      </p>
      <small>
        {t.newGroup} ·{' '}
        {bundle.groups
          .filter((g) => !data.groups.some((d) => d.id === g.id))
          .map((g) => g.name)
          .join(' / ') || '—'}
      </small>
      <div className="bl-import-list">
        {bundle.items.map((b) => {
          const a: Assets = {}
          for (const k of slots) if (b.assets[k]) a[k] = assets.get(b.assets[k]!)!
          return (
            <div key={b.id}>
              <Thumb b={b} view="both" size={64} assets={a} />
              {b.name}
              {existing.includes(b) ? ' •' : ''}
            </div>
          )
        })}
      </div>
      <label>
        {t.duplicates}
        <select value={mode} onChange={(e) => set(e.target.value as typeof mode)}>
          {conflicts.map((k) => (
            <option key={k} value={k}>
              {k === 'both' ? t.keep : t[k]}
            </option>
          ))}
        </select>
      </label>
      <label className="bl-check">
        <input type="checkbox" checked={folder} onChange={(e) => newFolder(e.target.checked)} />
        {t.newFolder}
      </label>
      <footer>
        {failed && t.invalid}
        <button
          onClick={() => {
            controller.current?.abort()
            close()
          }}
        >
          {t.cancel}
        </button>
        <button className="primary" disabled={working} onClick={accept}>
          {t.import}
        </button>
      </footer>
    </section>
  )
}
