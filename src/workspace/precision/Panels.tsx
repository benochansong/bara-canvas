import { SelectionStats } from '../selection/Overlay'
import { useEffect, useState } from 'react'
import { useText } from '../../i18n'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { settings, usePrecision, ui, configure, open } from '../../stores/precision'
import { available, indexed, type Group, type Guide } from '../../engines/precision/model'
import { group } from '../../engines/precision/layouts'
import { documentToPhysical } from '../../engines/precision/math'
import { screenToDocument, percent } from '../../engines/render/coordinates'
import { pt, add, decompose } from '../../engines/transform/matrix'
import { composite } from '../../engines/render/compositor'
import {
  commit,
  activeMark,
  changeGuides,
  removeGuides,
  editable,
  describe,
  ranges,
} from '../../services/precision'
import { Numeric, Toggle } from '../clipboard/Controls'
import { Choice } from './Fields'
import type { Point } from '../../core/types/geometry'
export function Info({ tab }: { tab: Tab }) {
  const t = useText(),
    { doc, view } = tab,
    s = available(doc),
    id = usePrecision((s) => s.mark),
    mark = activeMark(s, id)
  const [{ p, rgb }, set] = useState<{ p?: Point; rgb?: string }>({})
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>('.stage')
    if (!stage) return
    let frame = 0
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    const c = canvas.getContext('2d', { willReadFrequently: true })!
    function cursor(e: PointerEvent) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const p = screenToDocument(
          pt(e.clientX, e.clientY),
          stage!.getBoundingClientRect(),
          doc,
          useWorkspace.getState().area,
          view,
        )
        const x = Math.floor(p.x),
          y = Math.floor(p.y)
        if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return set({ p })
        c.resetTransform()
        c.clearRect(0, 0, 1, 1)
        c.translate(-x, -y)
        composite(c, doc, undefined, { x, y, width: 1, height: 1 })
        const a = c.getImageData(0, 0, 1, 1).data
        const rgb = Array.from(a.slice(0, 3))
        set({
          p,
          rgb:
            rgb.join(', ') +
            ' · #' +
            rgb
              .map((v) => v.toString(16).padStart(2, '0'))
              .join('')
              .toUpperCase() +
            ' · α ' +
            a[3] +
            '/255',
        })
      })
    }
    function leave() {
      cancelAnimationFrame(frame)
      set({})
    }
    stage.addEventListener('pointermove', cursor)
    stage.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      stage.removeEventListener('pointermove', cursor)
      stage.removeEventListener('pointerleave', leave)
      canvas.width = canvas.height = 0
    }
  }, [doc, view])
  const { layer, mask, sel } = ranges(tab),
    first = sel.leaves[0],
    tr = first && decompose(sel.quad)
  const n = (v: number) => +v.toFixed(4),
    convert = (v: number, w: number) => n(documentToPhysical(v, s.unit, doc.resolution, w))
  return (
    <div className="prec-panel pr-info">
      <SelectionStats tab={tab} />
      <b>{t.precCursor}</b>
      <div>{p ? 'X ' + n(p.x) + '  Y ' + n(p.y) + ' px' : '—'}</div>
      <div>
        {t.precOrigin} ·{' '}
        {p
          ? convert(p.x - s.origin.x, doc.width) +
            ', ' +
            convert(p.y - s.origin.y, doc.height) +
            ' ' +
            s.unit
          : '—'}
      </div>
      <div>RGB · {rgb ?? '—'}</div>
      {[layer, mask].map(
        (b, i) =>
          b && (
            <div key={i}>
              <b>{i ? t.precSelection : t.precObject}</b>X {n(b.x)} · Y {n(b.y)}
              <br />
              {n(b.width)} × {n(b.height)} px
            </div>
          ),
      )}
      {tr && first && (
        <div>
          {t.smartTurn} {n(tr.rotation)}°
          {sel.leaves.length === 1 &&
            ' · X ' +
              n((tr.width * 100) / first.width) +
              '% · Y ' +
              n((tr.height * 100) / first.height) +
              '%'}
        </div>
      )}
      {mark && (
        <>
          <b>{t.precLast}</b>
          <div>{describe(mark, s, doc)}</div>
        </>
      )}
      <b>{doc.name}</b>
      {doc.width} × {doc.height} px · {doc.resolution} PPI
      <br />
      {t.precScaleLabel}{' '}
      {s.mode === 'calibrated' ? s.mmPerPixel + ' mm/px' : s.numerator + ':' + s.denominator} ·{' '}
      {percent(view.zoom)}
    </div>
  )
}
export function GuideManager({ tab }: { tab: Tab }) {
  const t = useText(),
    p = available(tab.doc),
    ids = usePrecision((s) => s.selected),
    f = usePrecision((s) => s.prefs)
  const [term, search] = useState(''),
    [sorted, sort] = useState(false),
    [kind, filter] = useState(''),
    [owner, pick] = useState('')
  const [dx, X] = useState(10),
    [dy, Y] = useState(10)
  const all = p.guides.map((g) => g.id),
    set = new Set(ids)
  const sel = p.guides.filter((g) => set.has(g.id)),
    target = sel[0],
    map = new Map(p.groups.map((g) => [g.id, g])),
    active = map.get(owner)
  const members = p.guides.filter((g) => g.group === owner),
    position = (q: Guide) => (q.angle === 90 ? q.point.x : q.point.y)
  const type = (g: Guide) =>
    g.angle === 90 ? t.precVertical : g.angle === 0 ? t.precHorizontal : t.precAngle
  const list = indexed(p).filter(
    (g) =>
      (!kind || kind === type(g)) &&
      (g.name + ' ' + (map.get(g.group ?? '')?.name ?? '') + ' ' + g.tag)
        .toLowerCase()
        .includes(term.toLowerCase()),
  )
  if (sorted) list.sort((a, b) => position(a) - position(b))
  function flag(patch: Partial<Group>) {
    commit(tab, 'guideGroup', {
      ...p,
      groups: p.groups.map((g) => (g.id === owner ? { ...g, ...patch } : g)),
    })
  }
  function clone(items: Guide[], newGroup?: Group) {
    const guides = items.map((g) => ({
      ...g,
      id: crypto.randomUUID(),
      group: newGroup?.id ?? g.group,
      point: add(g.point, pt(dx, dy)),
      revision: 1,
    }))
    if (
      commit(tab, 'guideCopy', {
        ...p,
        guides: [...p.guides, ...guides],
        groups: newGroup ? [...p.groups, newGroup] : p.groups,
      })
    ) {
      ui({ selected: guides.map((g) => g.id) })
      if (newGroup) pick(newGroup.id)
    }
  }
  function move(items: Guide[]) {
    const allowed = editable(
      p,
      items.map((g) => g.id),
    )
    if (!allowed.size) return
    commit(tab, 'precMove', {
      ...p,
      guides: p.guides.map((g) =>
        allowed.has(g.id) ? { ...g, point: add(g.point, pt(dx, dy)), revision: g.revision + 1 } : g,
      ),
    })
  }
  const choose = (selected: string[]) => ui({ selected, mark: undefined })
  return (
    <div className="prec-panel">
      <div className="so-tools">
        <button disabled={f.lock} onClick={() => open('precNew')}>
          ＋ {t.precNew}
        </button>
        <button disabled={f.lock} onClick={() => open('precLayoutNew')}>
          {t.precLayoutNew}
        </button>
      </div>
      <div className="pr-fields">
        <input
          type="search"
          value={term}
          placeholder={t.precSearch}
          onChange={(e) => search(e.target.value)}
        />
        <select value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">{t.smartEverything}</option>
          {[t.precHorizontal, t.precVertical, t.precAngle].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="so-tools">
        <button onClick={() => choose(list.map((v) => v.id))}>{t.precSelect}</button>
        <button aria-pressed={sorted} onClick={() => sort(!sorted)}>
          {t.precSort}
        </button>
      </div>
      <div className="pr-list">
        {list.map((g) => (
          <button
            key={g.id}
            aria-pressed={set.has(g.id)}
            onClick={(e) =>
              choose(
                e.shiftKey || e.ctrlKey
                  ? set.has(g.id)
                    ? ids.filter((k) => k !== g.id)
                    : [...ids, g.id]
                  : [g.id],
              )
            }
            onDoubleClick={() => {
              choose([g.id])
              if (!g.locked) open('guideEdit')
            }}
          >
            <i style={{ background: g.color }} />
            {!g.visible ? '◌ ' : ''}
            {g.locked ? '◆ ' : ''}
            {g.name || type(g)} · {+position(g).toFixed(3)} px · {g.angle}°
            <small>
              {type(g)} · {map.get(g.group ?? '')?.name} ·{' '}
              {(
                {
                  document: t.precDocument,
                  layer: t.precObject,
                  mask: t.precSelection,
                  center: t.precCenter,
                  origin: t.precOrigin,
                } as Record<string, string>
              )[g.reference] ?? g.reference}
            </small>
          </button>
        ))}
      </div>
      {!target ? (
        <p>{t.precPick}</p>
      ) : (
        <>
          <div className="so-tools">
            <button
              disabled={sel.length !== 1 || f.lock || !editable(p, ids).size}
              onClick={() => open('guideEdit')}
            >
              {t.guideEdit}
            </button>
            <button disabled={f.lock} onClick={() => clone(sel)}>
              {t.guideCopy}
            </button>
            <button disabled={f.lock} onClick={() => removeGuides(tab, ids)}>
              {t.guideDelete} ({sel.length})
            </button>
          </div>
          <div className="pr-fields">
            <Toggle
              label={t.precVisible}
              value={target.visible}
              set={(visible) => changeGuides(tab, ids, { visible })}
            />
            <Toggle
              label={t.precLockOne}
              value={target.locked}
              set={(locked) => changeGuides(tab, ids, { locked })}
            />
            <label>
              {t.color}
              <input
                type="color"
                value={target.color}
                onChange={(e) => changeGuides(tab, ids, { color: e.target.value })}
              />
            </label>
            <button onClick={() => move(sel)}>{t.precMove}</button>
          </div>
        </>
      )}
      <div className="pr-fields">
        <Numeric label="Δ X (px)" value={dx} set={X} />
        <Numeric label="Δ Y (px)" value={dy} set={Y} />
      </div>
      <div className="so-tools">
        <button
          onClick={() => {
            const name = prompt(t.precGroupAdd)?.trim()
            if (!name) return
            const g = group(name, target?.color ?? '#00d5ff'),
              allowed = editable(p, ids)
            if (
              commit(tab, 'guideGroup', {
                ...p,
                groups: [...p.groups, g],
                guides: p.guides.map((v) =>
                  allowed.has(v.id) ? { ...v, group: g.id, revision: v.revision + 1 } : v,
                ),
              })
            )
              pick(g.id)
          }}
        >
          {t.precGroupAdd}
        </button>
        <button
          disabled={!target}
          onClick={() => changeGuides(tab, ids, { group: owner || undefined }, 'guideGroup')}
        >
          {owner ? t.precAssign : t.precUngroup}
        </button>
      </div>
      <Choice
        label={t.precGroup}
        items={['', ...map.keys()]}
        names={['—', ...p.groups.map((v) => v.name)]}
        value={owner}
        set={pick}
      />
      {active && (
        <>
          <div className="pr-fields">
            <Toggle
              label={t.precVisible}
              value={active.visible}
              set={(visible) => flag({ visible })}
            />
            <Toggle
              label={t.precLockOne}
              value={active.locked}
              set={(locked) => flag({ locked })}
            />
            <label>
              {t.color}
              <input
                type="color"
                value={active.color}
                onChange={(e) => flag({ color: e.target.value })}
              />
            </label>
            <button onClick={() => choose(members.map((g) => g.id))}>
              {t.precSelect} ({members.length})
            </button>
          </div>
          <div className="so-tools">
            <button
              onClick={() => {
                const name = prompt(t.precRename, active.name)?.trim()
                if (name) flag({ name })
              }}
            >
              {t.precRename}
            </button>
            <button disabled={active.locked || f.lock} onClick={() => move(members)}>
              {t.precMove}
            </button>
            <button
              disabled={f.lock}
              onClick={() =>
                clone(members, { ...active, id: crypto.randomUUID(), name: active.name + ' 2' })
              }
            >
              {t.copyPreset}
            </button>
            <button
              disabled={active.locked || f.lock}
              onClick={() => {
                commit(tab, 'guideGroup', {
                  ...p,
                  groups: p.groups.filter((g) => g !== active),
                  guides: p.guides.map((g) => (g.group === owner ? { ...g, group: undefined } : g)),
                })
                pick('')
              }}
            >
              {t.precUngroup}
            </button>
          </div>
        </>
      )}
      <div className="so-tools">
        <button onClick={() => configure({ lock: !settings().prefs.lock })} aria-pressed={f.lock}>
          {t.precLock}
        </button>
        <button onClick={() => changeGuides(tab, all, { locked: true })}>{t.precLockAll}</button>
        <button onClick={() => changeGuides(tab, all, { locked: false })}>{t.precUnlockAll}</button>
        <button onClick={() => changeGuides(tab, all, { visible: true })}>{t.precShow}</button>
        <button onClick={() => changeGuides(tab, all, { visible: false })}>{t.precHide}</button>
        <button disabled={f.lock || !all.length} onClick={() => removeGuides(tab, all)}>
          {t.precClear}
        </button>
      </div>
    </div>
  )
}
