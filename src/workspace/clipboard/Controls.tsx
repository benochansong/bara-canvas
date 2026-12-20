import { apply as selectMask } from '../../services/selection'
import { pixels } from '../../engines/selection/mask'
import { coverage, maskBounds } from '../../engines/clipboard/mask'
import { useMemo, useState, useRef, useEffect } from 'react'
import { useText, type TextKey } from '../../i18n'
import { useClipboard, memory, updateHistory, type Entry } from '../../services/clipHistory'
import { MiB } from '../../engines/file/project/limits'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { type AlphaMask, selection, maskSchema } from '../../engines/clipboard/mask'

import { translate, project } from '../../engines/transform/matrix'
import { screenPoint } from '../../engines/render/coordinates'
import { Dialog } from '../../components/Dialog'
export function Toggle({
  label,
  value,
  set,
}: {
  label: string
  value: boolean
  set: (v: boolean) => void
}) {
  return (
    <label className="so-check">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
}
export function Numeric({
  label,
  value,
  set,
  min = -1000000,
  max = 1000000,
}: {
  label: string
  value: number
  set: (v: number) => void
  min?: number
  max?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step="any"
        value={+value.toFixed(5)}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  )
}
function Thumbnail({ blob }: { blob: Blob }) {
  const [url, set] = useState('')
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    set(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return url ? <img width={56} height={56} src={url} alt="" /> : null
}
export function History({ close, choose }: { close: () => void; choose: (e: Entry) => void }) {
  const { entries, limit, budget } = useClipboard(),
    t = useText()
  const [q, query] = useState(''),
    [kind, filter] = useState(''),
    [key, pick] = useState('')
  const list = entries.filter(
    (e) =>
      (!kind || kind === e.kind) &&
      (e.part.doc.name + ' ' + e.part.doc.layers.at(-1)!.name)
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  const active = list.find((e) => e.id === key) ?? list[0]
  return (
    <Dialog title={t.clipHistory} dismiss={close} className="so-dialog clip-history">
      <div className="so-tools">
        <input
          type="search"
          placeholder={t.smartSearch}
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <select value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">{t.smartEverything}</option>
          {Array.from(new Set(entries.map((e) => e.kind))).map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="clip-items">
        {list.map((e) => (
          <button
            aria-pressed={e === active}
            key={e.id}
            onClick={() => pick(e.id)}
            onDoubleClick={() => choose(e)}
          >
            <Thumbnail blob={e.preview} />
            <span>
              {e.favorite ? '★ ' : ''}
              {e.part.doc.layers.at(-1)!.name} · {t[e.kind]} × {e.part.doc.layers.length}
              <br />
              {e.part.doc.name} · {e.part.box.width} × {e.part.box.height} ·{' '}
              {(e.bytes / MiB).toFixed(2)} MiB
              <br />
              <small>{new Date(e.time).toLocaleTimeString()}</small>
            </span>
          </button>
        ))}
      </div>
      {!list.length && <p>{t.pasteNoImage}</p>}
      <div className="so-tools">
        <button
          disabled={!active}
          onClick={() =>
            updateHistory({
              entries: entries.map((v) => (v === active ? { ...v, favorite: !v.favorite } : v)),
            })
          }
        >
          ★ {t.clipFavorite}
        </button>
        <button
          disabled={!active}
          onClick={() => updateHistory({ entries: entries.filter((v) => v !== active) })}
        >
          {t.clipRemove}
        </button>
        <button disabled={!entries.length} onClick={() => updateHistory({ entries: [] })}>
          {t.clipClear}
        </button>
      </div>
      <div className="fields">
        <Numeric
          min={5}
          max={100}
          label={t.clipLimit}
          value={limit}
          set={(limit) => updateHistory({ limit })}
        />
        <Numeric
          min={16}
          max={512}
          label={t.clipMemory}
          value={budget}
          set={(budget) => updateHistory({ budget })}
        />
      </div>
      <footer>
        ≈ {(memory(entries) / MiB).toFixed(1)} MiB<button onClick={close}>{t.cancel}</button>
        <button className="primary" disabled={!active} onClick={() => active && choose(active)}>
          {t.clipPaste}
        </button>
      </footer>
    </Dialog>
  )
}
export function Outline({ tab, mask = tab.selectionMask }: { tab: Tab; mask?: AlphaMask }) {
  const area = useWorkspace((s) => s.area)
  if (!mask || mask.pixels) return null
  const shape =
    mask.shape === 'polygon'
      ? mask.points
      : mask.shape === 'ellipse'
        ? Array.from({ length: 128 }, (_, i) => ({
            x: 0.5 + 0.5 * Math.cos((i * Math.PI) / 64),
            y: 0.5 + 0.5 * Math.sin((i * Math.PI) / 64),
          }))
        : [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 1, y: 1 },
            { x: 0, y: 1 },
          ]
  const points = shape
    .map(({ x, y }) => {
      const p = screenPoint(
        project(mask.transform, { x: x * mask.width, y: y * mask.height }),
        tab.doc,
        area,
        tab.view,
      )
      return p.x + ',' + p.y
    })
    .join(' ')
  return (
    <svg className="selection-outline">
      <polygon fill="none" stroke="black" strokeWidth="1.6" points={points} />
      <polygon fill="none" stroke="white" strokeDasharray="5 4" points={points} />
    </svg>
  )
}
export function Select({ tab, close }: { tab: Tab; close: () => void }) {
  const t = useText(),
    w = tab.doc.width,
    h = tab.doc.height
  const [m, set] = useState<AlphaMask>(
    () =>
      (tab.selectionMask?.pixels ? undefined : tab.selectionMask) ?? {
        ...selection(w / 2, h / 2),
        transform: translate(w / 4, h / 4),
      },
  )
  const [path, edit] = useState(m.points.map((p) => p.x * 100 + ',' + p.y * 100).join(' '))
  const out = useMemo(() => {
    const pts = path
      .trim()
      .split(/\s+/)
      .map((p) => {
        const [x, y] = p.split(',').map(Number)
        return { x: x! / 100, y: y! / 100 }
      })
    return maskSchema.safeParse(m.shape === 'polygon' ? { ...m, points: pts } : m)
  }, [m, path])
  const update = (p: Partial<AlphaMask>) => set({ ...m, ...p })
  useEffect(() => {
    const patch = (selectionMask: AlphaMask | undefined) =>
      useWorkspace.getState().patch(tab.session, (t) => ({ ...t, selectionMask }))
    if (out.success) patch(out.data)
    return () => {
      if (!committed.current) patch(tab.selectionMask)
    }
  }, [out, tab])
  const committed = useRef(false)
  return (
    <Dialog title={t.clipChoose} dismiss={close} className="so-dialog so-side">
      <div className="so-tools">
        {(['rectangle', 'ellipse', 'polygon'] as const).map((shape, i) => (
          <button key={shape} aria-pressed={shape === m.shape} onClick={() => update({ shape })}>
            {t[(['clipRect', 'clipEllipse', 'clipPoly'] as TextKey[])[i]!]}
          </button>
        ))}
      </div>
      <div className="clip-fields">
        <Numeric
          label="X"
          value={m.transform[2]}
          set={(x) => update({ transform: translate(x, m.transform[5]) })}
        />
        <Numeric
          label="Y"
          value={m.transform[5]}
          set={(y) => update({ transform: translate(m.transform[2], y) })}
        />
        {(['width', 'height', 'feather', 'density'] as const).map((k, i) => (
          <Numeric
            key={k}
            label={[t.width, t.height, t.clipFeather, t.clipDensity + ' (%)'][i]!}
            value={m[k] * (k === 'density' ? 100 : 1)}
            set={(v) => update({ [k]: k === 'density' ? v / 100 : v })}
          />
        ))}
      </div>
      {m.shape === 'polygon' && (
        <label>
          {t.clipPoints}
          <input value={path} onChange={(e) => edit(e.target.value)} />
        </label>
      )}
      <footer>
        <button onClick={close}>{t.cancel}</button>
        <button
          disabled={!out.success}
          className="primary"
          onClick={() => {
            committed.current = true
            if (out.success) {
              const alpha = coverage(out.data)
              selectMask(
                tab,
                pixels(tab.doc, maskBounds(out.data), (x, y) =>
                  Math.round(alpha(x + 0.5, y + 0.5) * 255),
                ),
              )
            }
            close()
          }}
        >
          {t.smartOK}
        </button>
      </footer>
    </Dialog>
  )
}
