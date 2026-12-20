import { useEffect, useState, useMemo } from 'react'
import { type Tab, useWorkspace } from '../../../stores/workspace'
import { useText, type TextKey } from '../../../i18n'
import {
  type Asset,
  type Filter,
  filterTypes,
  newFilter,
  policies,
  type Policy,
  type SmartLayer,
} from '../../../engines/smart/model'
import { minimum } from '../../../core/layer/effects'
import { modes } from '../../../core/layer/blend'
import {
  around,
  rotate,
  transformed,
  mul,
  translate,
  reference,
  corners,
  scale,
} from '../../../engines/transform/matrix'
import { resources } from '../../../services/resources'
import { errorMessage } from '../../../services/lifecycle'
import { instances, placement, publish, replacement } from '../../../services/smart'
import type { RasterDocument } from '../../../core/document/model'
export const filterKey = (f: Filter['type']) => (f === 'gaussianBlur' ? 'smartGaussian' : f)
export type Draft = { doc: RasterDocument; selected: string[] }
type Props = { tab: Tab; done: (draft: Draft) => boolean | void }
function usePreview(tab: Tab, doc?: RasterDocument) {
  useEffect(() => {
    const patch = (smartPreview?: RasterDocument) =>
      useWorkspace.getState().patch(tab.session, (t) => ({ ...t, smartPreview }))
    patch(doc)
    return () => patch()
  }, [doc, tab])
}
function Apply({ draft, done, place }: { draft?: Draft; done: Props['done']; place?: boolean }) {
  const t = useText()
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.key === 'Enter' &&
        (!(e.target instanceof HTMLButtonElement) || e.target.closest('header')) &&
        !(e.target instanceof HTMLSelectElement) &&
        draft
      ) {
        e.preventDefault()
        done(draft)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [done, draft])
  return (
    <footer>
      <button className="primary" disabled={!draft} onClick={() => draft && done(draft)}>
        {place ? t.smartApply : t.smartOK} ↵
      </button>
    </footer>
  )
}
export function Place({ tab, asset, rid, done }: Props & { asset: Asset; rid: string }) {
  const t = useText(),
    [values, set] = useState([tab.doc.width / 2, tab.doc.height / 2, 100, 0])
  const draft = useMemo(() => {
    try {
      return placement(tab, asset, rid, (l) => {
        const p = reference(corners(l))
        return transformed(
          l,
          mul(
            translate(values[0]! - p.x, values[1]! - p.y),
            around(p, mul(rotate(values[3]!), scale(values[2]! / 100))),
          ),
        )
      })
    } catch {
      return undefined
    }
  }, [tab, asset, rid, values])
  usePreview(tab, draft?.doc)
  return (
    <>
      <strong>
        {asset.name} · {asset.width} × {asset.height}
      </strong>
      {['X', 'Y', t.smartScalePct + ' (%)', t.smartTurn + ' (°)'].map((label, i) => (
        <label key={i}>
          {label}
          <input
            type="number"
            step="any"
            min={i === 2 ? 0.01 : undefined}
            value={values[i]}
            onChange={(e) => set(values.map((v, j) => (j === i ? Number(e.target.value) : v)))}
          />
        </label>
      ))}
      {(!draft || values[2]! <= 0) && <p>{t.invalidSize}</p>}
      <Apply draft={values[2]! > 0 ? draft : undefined} done={done} place />
    </>
  )
}
export function Replace({
  tab,
  asset,
  inside,
  l,
  done,
}: Props & { asset: Asset; inside: RasterDocument; l: SmartLayer }) {
  const t = useText(),
    [policy, fit] = useState<Policy>('fit'),
    [all, set] = useState(true),
    [isolated] = useState(() => crypto.randomUUID())
  const [draft, ready] = useState<Draft>(),
    [error, fail] = useState('')
  const shared = instances(tab, l.smart.asset).length > 1
  const [kept] = useState(() => new Set<string>())
  useEffect(() => {
    const ids: string[] = []
    let stale = false
    const release = () => {
      for (const id of ids.splice(0)) if (!kept.has(id)) resources.release(id)
    }
    ready(undefined)
    fail('')
    const next = all ? asset : { ...asset, id: isolated, revision: 1 }
    void replacement(tab, l, next, inside, ids, policy, all)
      .then((doc) => {
        if (stale) release()
        else ready({ doc, selected: tab.selected })
      })
      .catch((e) => {
        release()
        if (!stale) fail(errorMessage(e, 'smartError'))
      })
    return () => {
      stale = true
      release()
    }
  }, [tab, asset, inside, policy, l, all, isolated, kept])
  usePreview(tab, draft?.doc)
  return (
    <>
      <strong>
        {asset.filename} · {asset.width} × {asset.height}
      </strong>
      {shared && (
        <label>
          {t.smartScope}
          <select value={all ? 'all' : 'one'} onChange={(e) => set(e.target.value === 'all')}>
            <option value="one">{t.smartOnly}</option>
            <option value="all">{t.smartShared}</option>
          </select>
        </label>
      )}
      <label>
        {t.smartLayout}
        <select value={policy} onChange={(e) => fit(e.target.value as Policy)}>
          {policies.map((k, i) => (
            <option key={k} value={k}>
              {
                t[
                  (
                    [
                      'smartFit',
                      'smartFill',
                      'smartStretch',
                      'smartActual',
                      'smartPreserve',
                    ] as TextKey[]
                  )[i]!
                ]
              }
            </option>
          ))}
        </select>
      </label>
      {!draft && <p>{error || t.smartPreparing}</p>}
      <Apply
        draft={draft}
        done={(d) => {
          for (const v of d.doc.layers) if (v.resourceId) kept.add(v.resourceId)
          if (done(d) === false) kept.clear()
        }}
      />
    </>
  )
}
export function Filters({
  tab,
  l,
  focus,
  close,
}: {
  tab: Tab
  l: SmartLayer
  focus?: string
  close: () => void
}) {
  const t = useText(),
    [fs, set] = useState(l.smart.filters),
    [index, pick] = useState(
      Math.max(
        0,
        l.smart.filters.findIndex((f) => f.id === focus),
      ),
    )
  const f = fs[index]
  const draft = useMemo(
    () => ({
      doc: {
        ...tab.doc,
        layers: tab.doc.layers.map((n) =>
          n === l
            ? {
                ...n,
                smart: { ...l.smart, filters: fs },
                thumbnailRevision: n.thumbnailRevision + 1,
              }
            : n,
        ),
      },
      selected: tab.selected,
    }),
    [tab, l, fs],
  )
  usePreview(tab, draft.doc)
  function add(v: Filter) {
    pick(fs.length)
    set([...fs, v])
  }
  function patch(change: Partial<Filter>) {
    set(fs.map((v, i) => (i === index ? { ...v, ...change, revision: v.revision + 1 } : v)))
  }
  function move(i: number) {
    const list = fs.slice()
    list.splice(i, 0, ...list.splice(index, 1))
    pick(i)
    set(list)
  }
  return (
    <>
      <div className="so-tools">
        {filterTypes.map((k) => (
          <button disabled={fs.length >= 32} key={k} onClick={() => add(newFilter(k))}>
            + {t[filterKey(k)]}
          </button>
        ))}
      </div>
      <section className="so-stack">
        {fs.map((v, i) => (
          <button key={v.id} aria-pressed={i === index} onClick={() => pick(i)}>
            {v.enabled ? '●' : '○'} {t[filterKey(v.type)]} · {v.amount} / {v.opacity}%
          </button>
        ))}
      </section>
      {f && (
        <>
          <label className="so-check">
            <input
              type="checkbox"
              checked={f.enabled}
              onChange={(e) => patch({ enabled: e.target.checked })}
            />
            {t[filterKey(f.type)]}
          </label>
          <label>
            {t.smartFilterSize} · {f.amount}
            <input
              type="range"
              max="100"
              min={f.type === 'gaussianBlur' ? 0 : minimum(f.type)}
              value={f.amount}
              onChange={(e) => patch({ amount: +e.target.value })}
            />
          </label>
          <label>
            {t.opacity} · {f.opacity}%
            <input
              type="range"
              value={f.opacity}
              onChange={(e) => patch({ opacity: +e.target.value })}
            />
          </label>
          <label>
            {t.blend}
            <select
              value={f.blendMode}
              onChange={(e) => patch({ blendMode: e.target.value as Filter['blendMode'] })}
            >
              {modes.map((m) => (
                <option key={m} value={m}>
                  {t[m]}
                </option>
              ))}
            </select>
          </label>
          <div className="so-tools">
            <button disabled={!index} title={t.moveUp} onClick={() => move(index - 1)}>
              ↑
            </button>
            <button
              disabled={index === fs.length - 1}
              title={t.moveDown}
              onClick={() => move(index + 1)}
            >
              ↓
            </button>
            <button
              disabled={fs.length >= 32}
              onClick={() => add({ ...f, id: crypto.randomUUID() })}
            >
              ＋ {t[filterKey(f.type)]}
            </button>
            <button onClick={() => patch({ ...newFilter(f.type), id: f.id })}>
              {t.smartResetOne}
            </button>
            <button
              title={t.deleteLayer}
              onClick={() => {
                set(fs.filter((v) => v !== f))
                pick(Math.max(0, index - 1))
              }}
            >
              −
            </button>
          </div>
        </>
      )}
      <Apply
        draft={draft}
        done={(d) => {
          if (fs !== l.smart.filters) publish(tab, 'smartFilters', d.doc)
          close()
        }}
      />
    </>
  )
}
