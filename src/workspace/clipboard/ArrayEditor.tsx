import { angleSnap } from '../../engines/alignment/path'
import { useMove } from '../../engines/transform/session'
import { useEffect, useMemo, useState, useRef } from 'react'
import { z } from 'zod'
import { Dialog } from '../../components/Dialog'
import { useText, type TextKey } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { finishArray } from '../../services/clipboard'
import { live } from '../../services/smart'
import { errorMessage } from '../../services/lifecycle'
import { resources } from '../../services/resources'
import { createDocument } from '../../core/document/model'
import {
  type ArrayType,
  type Settings,
  defaults,
  presets,
  settings,
} from '../../engines/clipboard/arrays'
import { type Fragment, assemble } from '../../engines/clipboard/transfer'
import { screenPoint, screenToDocument } from '../../engines/render/coordinates'
import { Numeric, Toggle } from './Controls'
type Set = (patch: Partial<Settings>) => void
function Handles({ tab, s, set }: { tab: Tab; s: Settings; set: Set }) {
  const drag = useRef(''),
    area = useWorkspace((v) => v.area)
  const el = document.querySelector('.stage')
  if (!el) return null
  const rect = el.getBoundingClientRect(),
    k = tab.view.zoom
  const p = screenPoint({ x: s.centerX, y: s.centerY }, tab.doc, area, tab.view)
  const r = s.radius * k,
    sign = s.clockwise ? 1 : -1,
    end = s.start + sign * s.arc
  function handle(name: string, angle: number, radius: number, color: string) {
    const a = (angle * Math.PI) / 180,
      x = p.x + Math.cos(a) * radius,
      y = p.y + Math.sin(a) * radius
    return (
      <g>
        <line stroke={color} x1={p.x} y1={p.y} x2={x} y2={y} strokeDasharray="3 5" />
        <circle
          data-handle={name}
          cx={x}
          cy={y}
          r={7}
          stroke="#101522"
          strokeWidth="2"
          fill={color}
          onPointerDown={(e) => {
            drag.current = name
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onLostPointerCapture={() => (drag.current = '')}
          onPointerMove={(e) => {
            if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
            const pt = screenToDocument(
              { x: e.clientX, y: e.clientY },
              rect,
              tab.doc,
              area,
              tab.view,
            )
            if (name === 'center') {
              set({ centerX: pt.x, centerY: pt.y })
              return
            }
            const dx = pt.x - s.centerX,
              dy = pt.y - s.centerY
            if (name === 'radius') {
              set({ radius: Math.hypot(dx, dy) })
              return
            }
            let a = (Math.atan2(dy, dx) * 180) / Math.PI
            if (e.shiftKey) a = angleSnap(a, useMove.getState().settings.angleStep)
            set(
              name === 'start'
                ? { start: a }
                : { arc: ((((a - s.start) * sign) % 360) + 360) % 360 || 360 },
            )
          }}
        />
      </g>
    )
  }
  return (
    <svg
      className="array-guides"
      style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
    >
      <circle
        cx={p.x}
        cy={p.y}
        r={Math.max(0, r)}
        fill="none"
        stroke="#6bdcf6"
        strokeDasharray="5 4"
      />
      <text
        x={p.x + 12}
        y={p.y - 12}
        fill="white"
        stroke="#111"
        strokeWidth={3}
        paintOrder="stroke"
      >
        {s.count} × {+s.arc.toFixed(1)}°
      </text>
      {handle('radius', s.start + 90, r, '#ffffff')}
      {handle('start', s.start, r, '#79ecb1')}
      {handle('end', end, r + 19, '#ffbd70')}
      {handle('center', 0, 0, '#6bdcf6')}
    </svg>
  )
}
const stored = z
  .array(z.object({ name: z.string().max(120), value: settings, favorite: z.boolean() }))
  .max(100)
type Saved = z.infer<typeof stored>
const key = 'bara.arrays.1'
function read(): Saved {
  try {
    return stored.parse(JSON.parse(localStorage.getItem(key) ?? '[]'))
  } catch {
    return []
  }
}
export function ArrayEditor({
  tab,
  part,
  kind,
  close,
}: {
  tab: Tab
  part: Fragment
  kind: ArrayType
  close: () => void
}) {
  const t = useText(),
    [s, replace] = useState(() => defaults(kind, part.box)),
    [preview, show] = useState(true),
    [why, fail] = useState('')
  const [to, target] = useState(tab.session),
    [saved, save] = useState(read),
    [chosen, pick] = useState('')
  const tabs = useWorkspace.getState().tabs
  const dest = useMemo(
    () =>
      to === 'new'
        ? {
            ...tab,
            doc: createDocument({
              ...tab.doc,
              name: part.doc.layers.at(-1)!.name,
              background: 'transparent',
              color: '#000000',
            }),
            session: 'new',
            selected: [],
          }
        : useWorkspace.getState().tabs.find((t) => t.session === to)!,
    [to, part, tab],
  )
  const set: Set = (v) => {
    fail('')
    replace({ ...s, ...v })
  }
  const draft = useMemo(() => {
    try {
      return {
        out: assemble(dest, part, {
          settings: s.mode === 'regular' ? { ...s, mode: 'shared' } : s,
          name: t[s.kind],
        }),
      }
    } catch (e) {
      return { problem: errorMessage(e, 'arrInvalid') }
    }
  }, [dest, s, part, t])
  useEffect(() => {
    const state = useWorkspace.getState()
    if (!preview || dest.session !== tab.session || !draft.out) return
    const frame = requestAnimationFrame(() =>
      state.patch(tab.session, (v) => ({ ...v, smartPreview: draft.out.doc })),
    )
    return () => {
      cancelAnimationFrame(frame)
      state.patch(tab.session, (v) => ({ ...v, smartPreview: undefined }))
    }
  }, [draft, preview, tab, dest])
  const [saving, pending] = useState(false)
  async function done() {
    if (saving || !draft.out) return
    pending(true)
    try {
      live(tab)
      await finishArray(dest, draft.out, s)
      close()
    } catch (e) {
      fail(errorMessage(e, 'arrInvalid'))
      pending(false)
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Enter' && !(e.target instanceof HTMLSelectElement)) {
        e.preventDefault()
        done()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const n = (k: keyof Settings, label: TextKey) => (
    <Numeric label={t[label]} value={s[k] as number} set={(v) => set({ [k]: v })} />
  )
  const check = (k: keyof Settings, label: TextKey) => (
    <Toggle label={t[label]} value={s[k] as boolean} set={(v) => set({ [k]: v })} />
  )
  const choice = (k: keyof Settings, label: TextKey, items: Record<string, TextKey>) => (
    <label>
      {t[label]}
      <select value={s[k] as string} onChange={(e) => set({ [k]: e.target.value })}>
        {Object.entries(items).map(([v, title]) => (
          <option key={v} value={v}>
            {t[title]}
          </option>
        ))}
      </select>
    </label>
  )
  const built = presets(part.box),
    all = [...built, ...saved]
  const index = Number(chosen) - built.length,
    custom = chosen && saved[index]
  function store(list: Saved) {
    try {
      localStorage.setItem(key, JSON.stringify(stored.parse(list)))
      save(list)
      pick('')
    } catch {
      fail(t.tooLarge)
    }
  }
  const radial = s.kind === 'radialArray',
    grid = s.kind === 'gridArray',
    linear = s.kind === 'linearArray',
    repeat = !linear && !grid && !radial
  const advanced = kind === 'advancedDuplicate'
  const total = (grid ? s.rows * s.columns : s.count) + (repeat || !s.include ? 1 : 0)
  return (
    <Dialog
      title={t[s.kind]}
      dismiss={saving ? undefined : close}
      className="array-editor so-dialog so-side"
    >
      {radial && preview && <Handles s={s} tab={tab} set={set} />}
      {advanced ? (
        <label>
          {t.arrTarget}
          <select value={to} onChange={(e) => target(e.target.value)}>
            {tabs.map((v) => (
              <option value={v.session} key={v.session}>
                {v.doc.name}
              </option>
            ))}
            <option value="new">{t.arrNew}</option>
          </select>
        </label>
      ) : (
        <>
          <label>
            {t.arrPreset}
            <select
              value={chosen}
              onChange={(e) => {
                pick(e.target.value)
                if (e.target.value) replace(all[+e.target.value]!.value)
              }}
            >
              <option value="">—</option>
              {all.map((v, i) => (
                <option key={i} value={i}>
                  {saved[i - built.length]?.favorite ? '★ ' : ''}
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <div className="so-tools">
            <button
              onClick={() => {
                const name = prompt(t.arrPreset, t[s.kind])?.trim()
                if (name) store([...saved, { name, value: s, favorite: false }])
              }}
            >
              {t.save}
            </button>
            <button
              disabled={chosen === ''}
              onClick={() =>
                store([
                  ...saved,
                  { name: all[+chosen]!.name + ' ' + t.copy, value: s, favorite: false },
                ])
              }
            >
              {t.copy}
            </button>
            {custom && (
              <>
                <button
                  onClick={() => {
                    const name = prompt(t.rename, custom.name)?.trim()
                    if (name) store(saved.map((v) => (v === custom ? { ...v, name, value: s } : v)))
                  }}
                >
                  {t.rename}
                </button>
                <button
                  onClick={() =>
                    store(saved.map((v) => (v === custom ? { ...v, favorite: !v.favorite } : v)))
                  }
                >
                  ★
                </button>
                <button onClick={() => store(saved.filter((v) => v !== custom))}>
                  {t.clipRemove}
                </button>
              </>
            )}
          </div>
        </>
      )}
      <div className="clip-fields">
        {!grid && n('count', repeat ? 'arrCopies' : 'arrCount')}
        {repeat && (
          <>
            {n('dx', 'arrDX')}
            {n('dy', 'arrDY')}
            {n('angle', 'arrAngle')}
            {n('scaleX', 'arrScaleX')}
            {n('scaleY', 'arrScaleY')}
            {n('centerX', 'arrCenterX')}
            {n('centerY', 'arrCenterY')}
            {check('local', 'arrLocal')}
          </>
        )}
        {grid && (
          <>
            {n('rows', 'arrRows')}
            {n('columns', 'arrCols')}
            {choice('distribution', 'arrDistribution', {
              spacing: 'arrSpacing',
              gap: 'arrGap',
              total: 'arrTotal',
            })}
            {s.distribution === 'gap' ? (
              <>
                {n('gapX', 'arrGapX')}
                {n('gapY', 'arrGapY')}
              </>
            ) : (
              <>
                {n('dx', s.distribution === 'total' ? 'width' : 'arrDX')}
                {n('dy', s.distribution === 'total' ? 'height' : 'arrDY')}
              </>
            )}
            {n('offsetX', 'arrOffsetX')}
            {n('offsetY', 'arrOffsetY')}
          </>
        )}
        {linear && (
          <>
            {choice('distribution', 'arrDistribution', {
              spacing: 'arrSpacing',
              gap: 'arrGap',
              length: 'arrLength',
              distance: 'arrDistance',
            })}
            {s.distribution === 'spacing' ? (
              <>
                {n('dx', 'arrDX')}
                {n('dy', 'arrDY')}
              </>
            ) : (
              <>
                {n('angle', 'arrAngle')}
                {s.distribution === 'length'
                  ? n('length', 'arrLength')
                  : s.distribution === 'gap'
                    ? n('gapX', 'arrGap')
                    : n('distance', 'arrDistance')}
              </>
            )}
          </>
        )}
        {radial && (
          <>
            {n('radius', 'arrRadius')}
            {n('centerX', 'arrCenterX')}
            {n('centerY', 'arrCenterY')}
            {n('start', 'arrStart')}
            {n('arc', 'arrArc')}
            <Numeric
              label={t.arrEnd}
              value={s.start + (s.clockwise ? 1 : -1) * s.arc}
              set={(v) =>
                set({ arc: Math.min(360, Math.abs(v - s.start)), clockwise: v >= s.start })
              }
            />
            {choice('orientation', 'arrOrientation', {
              fixed: 'arrFixed',
              radial: 'arrRadial',
              tangent: 'arrTangent',
            })}
            {check('clockwise', 'arrClock')}
            {check('endpoint', 'arrEnds')}
          </>
        )}
      </div>
      {radial && <p>{t.arrTip}</p>}
      {choice('mode', 'smartObject', {
        shared: 'arrShared',
        independent: 'arrIndependent',
        regular: 'arrRegular',
      })}
      <div className="clip-fields">
        {!repeat && check('include', 'arrInclude')}
        {check('group', 'arrGroup')}
        {check('links', 'arrLinks')}
        {check('clipping', 'arrClip')}
      </div>
      {advanced && s.count === 1 && (
        <label>
          {t.rename}
          <input
            maxLength={150}
            value={s.prefix}
            placeholder={part.doc.layers.at(-1)?.name}
            onChange={(e) => set({ names: 'prefix', prefix: e.target.value })}
          />
        </label>
      )}
      {(!advanced || s.count !== 1) &&
        choice('names', 'arrName', {
          number: 'arrNumber',
          prefix: 'arrPrefix',
          cell: 'arrCell',
          angle: 'arrIndex',
          template: 'arrTemplate',
        })}
      {(!advanced || s.count !== 1) && s.names !== 'number' && (
        <label>
          {t.arrPrefix}
          <input
            placeholder="{name}_{n}"
            value={s.prefix}
            onChange={(e) => set({ prefix: e.target.value })}
          />
        </label>
      )}
      <p>
        {t.arrCount} {total} · {t.layers} {draft.out?.doc.layers.length ?? '—'} · ≈{' '}
        {Math.ceil(resources.bytes(part.doc) / 1024)} KiB
      </p>
      {(why || draft.problem) && (
        <p role="alert" className="so-warning">
          {why || draft.problem}
        </p>
      )}
      <footer>
        {to === tab.session && checkPreview()}
        <button
          onClick={() => {
            replace(defaults(kind, part.box))
            pick('')
          }}
        >
          {t.smartResetOne}
        </button>
        <button disabled={saving} onClick={close}>
          {t.cancel}
        </button>
        <button className="primary" disabled={!draft.out || saving} onClick={done}>
          {t.smartOK}
        </button>
      </footer>
    </Dialog>
  )
  function checkPreview() {
    return <Toggle label={t.arrPreview} value={preview} set={show} />
  }
}
