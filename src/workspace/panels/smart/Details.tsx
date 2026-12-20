import { File as Paper, FileWarning, Link2, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useText, type TextKey } from '../../../i18n'
import type { MenuItem } from '../../menus/MenuBar'
import { type Tab, useWorkspace } from '../../../stores/workspace'
import {
  type Asset,
  type SmartLayer,
  type LinkState,
  uniqueAssets,
} from '../../../engines/smart/model'
import { statusOf, useLinks, inspectLink } from '../../../engines/smart/links'
import { corners, decompose, reference } from '../../../engines/transform/matrix'
import { instances } from '../../../services/smart'
import { resources } from '../../../services/resources'
const labels: Record<LinkState, TextKey> = {
  AVAILABLE: 'smartAvailable',
  CACHED: 'smartCache',
  MODIFIED: 'smartModified',
  MISSING: 'smartAbsent',
  ERROR: 'smartFailed',
  PERMISSION_REQUIRED: 'smartPermission',
  UNSUPPORTED: 'smartUnsupported',
}
export function Badge({ a }: { a: Asset }) {
  const status = useLinks(() => statusOf(a)),
    t = useText()
  const linked = a.kind === 'linked'
  const Icon = !linked
    ? Paper
    : status === 'MODIFIED'
      ? RefreshCw
      : status === 'AVAILABLE'
        ? Link2
        : FileWarning
  const label = linked ? t.smartLinked + ' · ' + t[labels[status]] : t.smartEmbedded
  return (
    <i className="so-badge" title={label} data-state={linked ? status : 'embedded'}>
      <Icon aria-label={label} size={12} />
    </i>
  )
}
const pretty = (x: number) => +x.toFixed(2)
function Thumb({ l }: { l: SmartLayer }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const img = resources.get(l.resourceId),
      k = Math.min(48 / l.width, 48 / l.height)
    ref.current
      ?.getContext('2d')
      ?.drawImage(img, (48 - k * l.width) / 2, (48 - k * l.height) / 2, l.width * k, l.height * k)
  }, [l])
  return <canvas width={48} height={48} ref={ref} />
}
export function Details({ tab, l, menu }: { tab: Tab; l: SmartLayer; menu?: MenuItem[] }) {
  const a = l.smart.asset,
    t = useText(),
    q = corners(l),
    v = decompose(q),
    p = l.pivot ?? reference(q)
  const status = useLinks(() => statusOf(a))
  return (
    <div className="so-details">
      <strong>
        <Badge a={a} /> {a.name}
      </strong>
      <span>
        {a.kind === 'linked' ? t.smartLinked : t.smartEmbedded} · {a.format} ·{' '}
        {pretty(a.bytes / 1024)} KiB
      </span>
      <span>
        {t.smartActual} {a.width} × {a.height} · {t.smartCurrent} {pretty(v.width)} ×{' '}
        {pretty(v.height)}
      </span>
      <span>
        X {pretty(l.x)} · Y {pretty(l.y)} · {pretty(v.rotation)}° · ⊙ {pretty(p.x)}, {pretty(p.y)}
      </span>
      <span>
        {pretty((v.width / a.width) * 100)}% × {pretty((v.height / a.height) * 100)}% ·{' '}
        {t.smartCount} {instances(tab, a).length} · {t.smartRev} {a.revision}
      </span>
      <span>
        {a.filename}
        {a.kind === 'linked' ? ' · ' + t[labels[status]] : ''}
      </span>
      {a.kind === 'linked' && status !== 'AVAILABLE' && (
        <span className="so-warning">{t.smartCached}</span>
      )}
      <small>
        {t.smartUpdated} · {new Date(a.updated).toLocaleString()}
        <br />
        {t.smartEstimate} ≈ {pretty((a.width * a.height * 4) / 1048576)} MiB
        <br />
        {a.id}
      </small>
      {!!a.children.length && (
        <details>
          <summary>
            {t.smartDependency} · {a.children.length}
          </summary>
          {a.children.map((id) => (
            <div key={id}>{id}</div>
          ))}
        </details>
      )}
      {menu && (
        <div className="so-tools">
          {menu
            .filter((m) =>
              [
                'smartEdit',
                'smartReplace',
                'smartCopy',
                'smartReset',
                'smartFilters',
                'smartUpdate',
                'smartRelink',
                'smartEmbed',
                'smartExport',
                'smartRaster',
              ].includes(m.key),
            )
            .map((m) => (
              <button key={m.key} disabled={m.disabled} title={m.title} onClick={() => m.run?.()}>
                {t[m.key]}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
export function Assets({
  tab,
  run,
  close,
  mode,
}: {
  tab: Tab
  run: (key: TextKey, l: SmartLayer) => void
  close: () => void
  mode: TextKey
}) {
  const t = useText(),
    [term, search] = useState(''),
    [sort, order] = useState('name'),
    [filter, choose] = useState(
      mode === 'smartAll' ? 'linked' : mode === 'smartMissing' ? 'MISSING' : 'all',
    )
  const [id, set] = useState('')
  useLinks()
  const items = uniqueAssets(tab.doc.layers)
  const linked = items.filter((a) => a.kind === 'linked')
  const check = () => Promise.all(linked.map((a) => inspectLink(a)))
  useEffect(() => {
    if (mode !== 'smartAssets')
      void Promise.all(
        uniqueAssets(tab.doc.layers)
          .filter((a) => a.kind === 'linked')
          .map((a) => inspectLink(a)),
      )
  }, [tab, mode])
  const visible = items
    .filter(
      (a) =>
        (filter === 'all' ||
          filter === a.kind ||
          (a.kind === 'linked' &&
            (filter === statusOf(a) || (filter === 'MISSING' && statusOf(a) === 'CACHED')))) &&
        (a.name + ' ' + a.filename).toLowerCase().includes(term.toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'bytes'
        ? b.bytes - a.bytes
        : sort === 'time'
          ? b.updated - a.updated
          : a.name.localeCompare(b.name),
    )
  const a = visible.find((a) => a.id === id) ?? visible[0],
    rows = a ? instances(tab, a) : [],
    l = rows[0]
  return (
    <>
      <div className="so-tools">
        <input
          type="search"
          aria-label={t.smartSearch}
          placeholder={t.smartSearch}
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label={t.smartType} value={filter} onChange={(e) => choose(e.target.value)}>
          {Object.entries({
            all: t.smartEverything,
            embedded: t.smartEmbedded,
            linked: t.smartLinked,
            MODIFIED: t.smartModified,
            MISSING: t.smartAbsent,
            unused: t.smartUnused,
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select aria-label={t.smartSort} value={sort} onChange={(e) => order(e.target.value)}>
          <option value="name">A – Z</option>
          <option value="bytes">{t.smartFileSize}</option>
          <option value="time">{t.smartUpdated}</option>
        </select>
        <button disabled={!linked.length} onClick={() => void check()}>
          {t.smartCheck}
        </button>
      </div>
      {mode === 'smartAll' && <p>{t.smartCheckAll}</p>}
      <div className="so-assets">
        <section>
          {visible.map((item) => (
            <button key={item.id} aria-pressed={item === a} onClick={() => set(item.id)}>
              <Thumb l={instances(tab, item)[0]!} />
              <span>
                <Badge a={item} /> {item.name}
                <br />
                <small>
                  {item.width} × {item.height} · {item.format} · {instances(tab, item).length}×{' '}
                  {item.kind === 'linked' ? t[labels[statusOf(item)]] : ''}
                </small>
              </span>
            </button>
          ))}
          {!l && <p>{t.smartNoAsset}</p>}
        </section>
        {l && a && (
          <section>
            <Details l={l} tab={tab} />
            <div className="so-tools">
              <button
                onClick={() => {
                  close()
                  useWorkspace.getState().selectLayers(rows.map((r) => r.id))
                }}
              >
                {t.smartSelect}
              </button>
              {(
                [
                  'smartEdit',
                  'smartReplace',
                  'smartRename',
                  'smartExport',
                  ...(a.kind === 'linked'
                    ? ['smartUpdate', 'smartRelink', 'smartEmbed']
                    : ['smartLink']),
                ] as TextKey[]
              ).map((k) => (
                <button key={k} onClick={() => run(k, l)}>
                  {t[k]}
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
      <p>{t.smartAutomatic}</p>
    </>
  )
}
