import { useState } from 'react'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { type Mode } from '../../engines/selection/mask'
import {
  type Path,
  type Part,
  type Vector,
  path,
  count,
  copyPath,
  toggleLink,
  operations,
  kinds,
  world,
} from '../../engines/vector/model'
import { traceDefaults } from '../../engines/vector/contours'
import { layer } from '../../services/layerMask'
import {
  active,
  focus,
  store,
  documentPath,
  vector,
  vectorTarget,
  useVector,
  vx,
  setVector,
  supports,
  create,
  edit,
  properties,
  work,
  saveWork,
  deletePath,
  duplicate,
  addShape,
  transfer,
  toClipboard,
  ask,
  commit,
  cancel,
  chooseTool,
  tools,
  leave,
} from '../../services/vectorEditor'
import {
  align,
  chosen,
  reversePart,
  changePart,
  beginTransform,
  transformBox,
  delta,
  typePoint,
  unlink,
  erase,
  duplicateParts,
  reorder,
} from '../../services/vectorActions'
import { makeSelection, makeWork, rasterize, mergeParts } from '../../services/vectorJobs'
import { showPanel } from '../layout/store'
import {
  around,
  rotate,
  scale,
  translate,
  decompose,
  shear,
  pt,
  identity,
} from '../../engines/transform/matrix'
import { Dialog } from '../../components/Dialog'
import { Mini } from './Thumb'
import './vector.css'
type Props = { tab: Tab }
const num = (x: number) => Number(x.toFixed(4))
const opNames = {
  wind: 'vxRule',
  add: 'vxCombine',
  subtract: 'vxSubtract',
  intersect: 'vxIntersect',
  exclude: 'vxExclude',
} as const
const opKeys = { ...opNames, wind: 'vxEdit' } as const
export function VectorBar({ tab }: { tab: Tab }) {
  const t = useText(),
    s = useVector(),
    p = documentPath(tab)
  const confirm = s.transform || s.draft?.action === 'vxDeletePoint'
  return (
    <div className="mx-bar vx-bar">
      <strong>{t[vectorTarget(tab) ? 'vxVector' : 'vxPaths']}</strong>
      <select
        aria-label={t.vxTool}
        value={s.tool}
        onChange={(e) => chooseTool(tab, tools[e.target.selectedIndex]!)}
      >
        {tools.map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      <select
        aria-label={t.vxOperation}
        title={t.vxOpTip}
        value={s.op}
        onChange={(e) => setVector({ op: operations[e.target.selectedIndex]! })}
      >
        {operations.map((k) => (
          <option key={k} value={k}>
            {t[opNames[k]]}
          </option>
        ))}
      </select>
      <button onClick={() => showPanel('vxPaths')}>{t.vxPaths}</button>
      <button onClick={() => showPanel('properties')}>{t.properties}</button>
      <button aria-pressed={s.snap} onClick={() => setVector({ snap: !s.snap })}>
        {t.vxSnap}
      </button>
      <input
        type="color"
        aria-label={t.vxColor}
        value={s.color}
        onChange={(e) => setVector({ color: e.target.value })}
      />
      {confirm ? (
        <>
          <button className="primary" onClick={() => commit({ points: [], drawing: undefined })}>
            {t.mxApply}
          </button>
          <button onClick={cancel}>{t.cancel}</button>
        </>
      ) : (
        <>
          <button
            disabled={!p?.parts.length}
            onClick={() => {
              beginTransform(tab)
              showPanel('properties')
            }}
          >
            {t.vxTransform}
          </button>
          {s.drawing && (
            <button onClick={() => setVector({ drawing: undefined, points: [] })}>
              {t.vxDone}
            </button>
          )}
          {!layer(tab).vectorMask && (
            <button
              className="primary"
              disabled={!supports(tab) || !p?.parts.length}
              onClick={() => create(tab, 'current', t.vxVector)}
            >
              {t.vxCreate}
            </button>
          )}
          <button title={t.lmLayer} aria-label={t.lmLayer} onClick={leave}>
            ×
          </button>
        </>
      )}
    </div>
  )
}
export function VectorDialogs() {
  const { confirm, error, busy } = useVector(),
    t = useText()
  const close = () => setVector({ confirm: undefined, error: undefined })
  if (error || confirm)
    return (
      <Dialog className="lm-dialog" title={t.vxVector} dismiss={close}>
        <p>{t[error ?? confirm!.key]}</p>
        <footer>
          <button onClick={close}>{error ? t.close : t.cancel}</button>
          {!error && confirm && (
            <button
              className="primary"
              onClick={() => {
                close()
                confirm.yes()
              }}
            >
              {
                t[
                  confirm.key === 'vxConflict'
                    ? 'vxReplace'
                    : confirm.key === 'vxOpenWarn'
                      ? 'vxClose'
                      : 'vxConfirm'
                ]
              }
            </button>
          )}
        </footer>
      </Dialog>
    )
  return busy ? (
    <div className="lm-busy">
      {t.vxWait}
      <button onClick={cancel}>{t.cancel}</button>
    </div>
  ) : null
}
function Field({
  name,
  value,
  set,
  min = -1e7,
  max = 1e7,
}: {
  name: string
  value: number
  set: (v: number) => void
  min?: number
  max?: number
}) {
  return (
    <label>
      {name}
      <input
        key={num(value)}
        type="number"
        aria-label={name}
        min={min}
        max={max}
        step="any"
        defaultValue={num(value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = String(num(value))
            e.currentTarget.blur()
          }
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber
          if (Number.isFinite(n) && n !== num(value)) set(Math.max(min, Math.min(max, n)))
          else e.currentTarget.value = String(num(value))
        }}
      />
    </label>
  )
}
function Appearance({ tab, v }: { tab: Tab; v: Vector }) {
  const t = useText(),
    l = layer(tab)
  const slide = (name: string, k: 'density' | 'feather', max: number, step: number) => {
    const f = k === 'density' ? 100 : 1,
      value = v[k] * f
    const update = (v: number, done = true) =>
      properties(tab, { [k]: v / f }, k === 'density' ? 'vxDensity' : 'vxFeather', done)
    const finish = () => {
      if (vx().draft) commit()
    }
    return (
      <div className="vx-slider">
        <Field name={name} value={value} min={0} max={max} set={(n) => update(n)} />
        <input
          type="range"
          aria-label={name}
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(e) => update(e.target.valueAsNumber, false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') cancel()
          }}
          onKeyUp={finish}
          onPointerUp={finish}
          onBlur={finish}
          onPointerCancel={cancel}
        />
      </div>
    )
  }
  return (
    <details open>
      <summary>{t.vxVector}</summary>
      <Mini tab={tab} path={v.path} m={world(l, v)} v={v} large />
      <fieldset className="mx-main" disabled={!supports(tab)}>
        <div className="lm-actions">
          <button
            aria-pressed={v.enabled}
            onClick={() => properties(tab, { enabled: !v.enabled }, 'vxEnable')}
          >
            {t[v.enabled ? 'vxDisable' : 'vxEnable']}
          </button>
          <button
            aria-pressed={v.linked}
            onClick={() => properties(tab, toggleLink(l, v), 'vxLink')}
          >
            {t[v.linked ? 'vxUnlink' : 'vxLink']}
          </button>
          <button
            aria-pressed={v.inverted}
            onClick={() => properties(tab, { inverted: !v.inverted }, 'vxInvert')}
          >
            {t.vxInvert}
          </button>
          <button
            onClick={() =>
              properties(
                tab,
                {
                  density: 1,
                  feather: 0,
                  transform: v.initial,
                  origin: undefined,
                  enabled: true,
                  inverted: false,
                },
                'vxReset',
              )
            }
          >
            {t.vxReset}
          </button>
        </div>
        {slide(t.mxDensity + ' %', 'density', 100, 1)}
        {slide(t.mxFeather + ' px', 'feather', 1000, 0.1)}
      </fieldset>
    </details>
  )
}
function Transform({ tab }: Props) {
  const t = useText(),
    s = useVector(),
    q = transformBox(tab)
  if (!q || !s.transform) return null
  const g = decompose(q),
    pivot = s.transform.pivot
  const apply = (m: typeof identity) => delta(tab, around(pivot, m))
  return (
    <details open>
      <summary>{t.vxTransform}</summary>
      <div className="mx-pair">
        <Field name="X" value={q[0].x} set={(v) => delta(tab, translate(v - q[0].x, 0))} />
        <Field name="Y" value={q[0].y} set={(v) => delta(tab, translate(0, v - q[0].y))} />
        <Field
          name={t.mxWidth}
          value={g.width}
          min={0.01}
          set={(v) => apply(scale(v / g.width, 1))}
        />
        <Field
          name={t.mxHeight}
          value={g.height}
          min={0.01}
          set={(v) => apply(scale(1, v / g.height))}
        />
        <Field
          name={t.mxOrigin + ' X'}
          value={pivot.x}
          set={(v) => delta(tab, identity, pt(v, pivot.y))}
        />
        <Field
          name={t.mxOrigin + ' Y'}
          value={pivot.y}
          set={(v) => delta(tab, identity, pt(pivot.x, v))}
        />
      </div>
      <Field name={t.mxAngleValue} value={g.rotation} set={(v) => apply(rotate(v - g.rotation))} />
      <Field
        name={t.mxSkewX + ' Δ'}
        value={0}
        min={-85}
        max={85}
        set={(v) => apply(shear(Math.tan((v * Math.PI) / 180), 0))}
      />
      <Field
        name={t.mxSkewY + ' Δ'}
        value={0}
        min={-85}
        max={85}
        set={(v) => apply(shear(0, Math.tan((v * Math.PI) / 180)))}
      />
      <div className="lm-actions">
        <button onClick={() => apply(scale(-1, 1))}>{t.mxFlipX}</button>
        <button onClick={() => apply(scale(1, -1))}>{t.mxFlipY}</button>
      </div>
    </details>
  )
}
function Parts({ tab, p }: { tab: Tab; p: Path }) {
  const t = useText(),
    s = useVector(),
    a = chosen(p)
  const op = (k: Part['op']) => changePart(tab, (a) => ({ ...a, op: k }), opKeys[k])
  return (
    <>
      <details open>
        <summary>
          {p.name} · {count(p)} {t.vxAnchor}
        </summary>
        <small>
          {t.vxParts} {p.parts.length} · {t.vxClosed} {p.parts.filter((a) => a.closed).length}
        </small>
        <label>
          {t.vxRule}
          <select
            value={p.rule}
            onChange={(e) =>
              edit(tab, { ...p, rule: e.target.selectedIndex ? 'evenodd' : 'nonzero' }, 'vxEdit')
            }
          >
            <option value="nonzero">{t.vxWinding}</option>
            <option value="evenodd">{t.vxEven}</option>
          </select>
        </label>
        {a && (
          <>
            <select
              aria-label={t.vxPart}
              value={a.id}
              onChange={(e) =>
                setVector({ parts: [e.target.value], points: [], drawing: undefined })
              }
            >
              {p.parts.map((part, i) => (
                <option key={part.id} value={part.id}>
                  {i + 1} · {t[opNames[part.op]]} · {part.anchors.length} {part.closed ? '●' : '○'}
                </option>
              ))}
            </select>
            <div className="lm-actions">
              <button
                onClick={() =>
                  changePart(
                    tab,
                    (s) => ({ ...s, closed: !s.closed }),
                    a.closed ? 'vxOpen' : 'vxClose',
                  )
                }
                disabled={a.anchors.length < 3}
              >
                {t[a.closed ? 'vxOpen' : 'vxClose']}
              </button>
              <button onClick={() => reversePart(tab)}>{t.vxReverse}</button>
              <button onClick={() => reorder(tab, -1)} disabled={a === p.parts[0]}>
                ↑ {t.vxBefore}
              </button>
              <button onClick={() => reorder(tab, 1)} disabled={a === p.parts.at(-1)}>
                ↓ {t.vxAfter}
              </button>
              <button
                onClick={() =>
                  setVector({
                    parts: p.parts.map((v) => v.id),
                    points: [],
                    drawing: undefined,
                    tool: 'vxPick',
                  })
                }
              >
                {t.vxAll}
              </button>
              <button
                onClick={() => {
                  setVector({ parts: [a.id], points: [] })
                  duplicateParts(tab)
                }}
              >
                {t.vxDuplicatePart}
              </button>
              <button
                onClick={() => {
                  setVector({ parts: [a.id], points: [] })
                  erase(tab, [])
                }}
              >
                {t.vxRemovePart}
              </button>
              {!a.closed && (
                <button
                  onClick={() =>
                    setVector({ drawing: a.id, tool: 'pen', points: [], parts: [a.id] })
                  }
                >
                  {t.vxContinue}
                </button>
              )}
            </div>
          </>
        )}
      </details>
      <details open>
        <summary>{t.vxOperation}</summary>
        <div className="lm-actions" title={t.vxOpTip}>
          {operations.map((k) => (
            <button disabled={!a} aria-pressed={a?.op === k} key={k} onClick={() => op(k)}>
              {t[opNames[k]]}
            </button>
          ))}
        </div>
        <button
          disabled={p.parts.length < 2 || p.parts.some((a) => !a.closed)}
          onClick={() => mergeParts(tab)}
        >
          {t.vxMerge}
        </button>
      </details>
      <details open>
        <summary>{t.vxHandles}</summary>
        <label>
          <input
            type="checkbox"
            checked={s.preserve}
            onChange={(e) => setVector({ preserve: e.target.checked })}
          />
          {t.vxKeep}
        </label>
        <div className="mx-triple">
          {kinds.map((k, i) => (
            <button disabled={!s.points.length} key={k} onClick={() => typePoint(tab, k)}>
              {[t.vxCorner, t.vxSmooth, t.vxSym][i]}
            </button>
          ))}
        </div>
        <div className="lm-actions">
          {(['in', 'out'] as const).map((k) => (
            <button key={k} disabled={!s.points.length} onClick={() => unlink(tab, k)}>
              {k === 'in' ? t.vxIn : t.vxOut}
            </button>
          ))}
          <button disabled={!s.points.length && !s.parts.length} onClick={() => align(tab, 'x')}>
            {t.vxAlignX}
          </button>
          <button disabled={!s.points.length && !s.parts.length} onClick={() => align(tab, 'y')}>
            {t.vxAlignY}
          </button>
        </div>
      </details>
    </>
  )
}

function Convert({ tab, p, mask }: { tab: Tab; p?: Path; mask: boolean }) {
  const t = useText(),
    [mode, set] = useState<Mode>('replace'),
    [aa, antialias] = useState(true),
    [r, radius] = useState(0),
    [o, options] = useState(traceDefaults),
    [keep, retain] = useState(true),
    [effect, final] = useState(true)
  const l = layer(tab),
    s = useVector()
  return (
    <>
      <details>
        <summary>{t.vxSelect}</summary>
        <label>
          <input type="checkbox" checked={aa} onChange={(e) => antialias(e.target.checked)} />
          {t.vxAA}
        </label>
        <Field name={t.mxFeather + ' px'} value={r} set={radius} min={0} max={1000} />
        <select aria-label={t.vxArea} value={mode} onChange={(e) => set(e.target.value as Mode)}>
          <option value="replace">{t.vxNewSel}</option>
          <option value="add">{t.vxAdd}</option>
          <option value="subtract">{t.vxSubtractSel}</option>
          <option value="intersect">{t.vxIntersectSel}</option>
        </select>
        <button disabled={!p} onClick={() => makeSelection(tab, false, mode, aa, r)}>
          {t.vxRaw} · {t.vxSelect}
        </button>
        {mask && <button onClick={() => makeSelection(tab, true, mode, aa)}>{t.vxLoad}</button>}
      </details>
      <details>
        <summary>{t.vxTrace}</summary>
        <small>{t.vxTraceWarn}</small>
        <Field
          name={t.vxThreshold}
          min={1}
          max={255}
          value={o.threshold}
          set={(threshold) => options({ ...o, threshold })}
        />
        <Field
          name={t.vxTolerance}
          min={0}
          max={100}
          value={o.tolerance}
          set={(tolerance) => options({ ...o, tolerance })}
        />
        <Field
          name={t.vxMinimum}
          min={0}
          value={o.minimum}
          set={(minimum) => options({ ...o, minimum })}
        />
        <Field
          name={t.mxSmooth}
          min={0}
          max={100}
          value={o.smooth}
          set={(smooth) => options({ ...o, smooth })}
        />
        <label>
          <input
            type="checkbox"
            checked={o.corners}
            onChange={(e) => options({ ...o, corners: e.target.checked })}
          />
          {t.vxCorners}
        </label>
        <label>
          <input
            type="checkbox"
            checked={o.holes}
            onChange={(e) => options({ ...o, holes: e.target.checked })}
          />
          {t.vxHoles}
        </label>
        <button
          disabled={!tab.doc.marquee?.active?.count}
          onClick={() => makeWork(tab, o, t.vxWork)}
        >
          {t.vxTrace}
        </button>
        {s.traceError !== undefined && (
          <small>
            {t.vxError} {num(s.traceError)}px
          </small>
        )}
      </details>
      {mask && (
        <details>
          <summary>{t.vxRaster}</summary>
          <label>
            <input type="checkbox" checked={keep} onChange={(e) => retain(e.target.checked)} />
            {t.vxKeepOriginal}
          </label>
          <select
            aria-label={t.vxRaster}
            value={+effect}
            onChange={(e) => final(!!+e.target.value)}
          >
            <option value={0}>{t.vxRaw}</option>
            <option value={1}>{t.vxFinal}</option>
          </select>
          {l.pasteMask ? (
            <>
              <button onClick={() => rasterize(tab, keep, effect, 'multiply')}>
                {t.vxMultiply}
              </button>
              <button
                onClick={() =>
                  ask('vxReplaceRaster', () => rasterize(tab, keep, effect, 'replace'))
                }
              >
                {t.vxReplaceRaster}
              </button>
              <button onClick={() => rasterize(tab, keep, effect, 'select')}>{t.vxSelect}</button>
            </>
          ) : (
            <button onClick={() => rasterize(tab, keep, effect)}>{t.vxRaster}</button>
          )}
        </details>
      )}
    </>
  )
}
function Transfers({ tab }: Props) {
  const s = useVector(),
    t = useText()
  const list = tab.doc.layers.filter((a) => a !== layer(tab) && supports(tab, a))
  const [id, pick] = useState(''),
    target = list.find((a) => a.id === id) ?? list[0]
  return (
    <details>
      <summary>{t.vxMore}</summary>
      <div className="lm-actions">
        <button onClick={() => toClipboard(tab)}>{t.vxCopy}</button>
        <button disabled={!s.clip} onClick={() => transfer(tab, layer(tab).id, 'paste')}>
          {t.vxPaste}
        </button>
      </div>
      <label>
        {t.mxTarget}
        <select value={target?.id ?? ''} onChange={(e) => pick(e.target.value)} disabled={!target}>
          {list.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <div className="lm-actions">
        <button disabled={!target} onClick={() => transfer(tab, target!.id, 'copy')}>
          {t.vxCopyTo}
        </button>
        <button disabled={!target} onClick={() => transfer(tab, target!.id, 'move')}>
          {t.vxMove}
        </button>
      </div>
      <button onClick={() => ask('vxRemove', () => deletePath(tab))}>{t.vxRemove}</button>
    </details>
  )
}
export function VectorPanel({ tab, properties: props = false }: Props & { properties?: boolean }) {
  const t = useText(),
    s = useVector(),
    a = store(tab),
    l = layer(tab),
    mask = vectorTarget(tab),
    v = vector(tab),
    p = documentPath(tab),
    [title, rename] = useState('')
  const label = title.trim() || p?.name || t.vxWork
  const row = (item: Path, slot: string, label: string) => (
    <button
      key={slot}
      className="vx-row"
      aria-pressed={active(tab) && s.slot === slot}
      onClick={() => focus(tab, slot, 'vxDirect', false)}
    >
      <Mini tab={tab} path={item} m={slot === 'mask' && v ? world(l, v) : identity} />
      <span>{label}</span>
      <small>{count(item)}</small>
    </button>
  )
  const begin = () => {
    if (!active(tab)) focus(tab, 'work', 'pen', false)
  }
  const blocked = mask && !supports(tab)
  return (
    <div className="lm-panel vx-panel">
      <strong>{t[props && mask ? 'vxVector' : 'vxPaths']}</strong>
      {s.transform ? (
        <Transform tab={tab} />
      ) : (
        <>
          {!props && (
            <>
              {a.work && row(a.work, 'work', t.vxWork + ' · ' + a.work.name)}
              {l.vectorMask && row(l.vectorMask.path, 'mask', t.vxVector + ' · ' + l.name)}
              {!!a.saved.length && (
                <details open>
                  <summary>{t.vxSaved}</summary>
                  {a.saved.map((i) => row(i, i.id, i.name))}
                </details>
              )}
              <div className="lm-actions">
                <button
                  className="primary"
                  title={t.vxNewHelp}
                  onClick={() => {
                    begin()
                    work(tab, path(t.vxWork))
                  }}
                >
                  {t.vxNew}
                </button>
                <button
                  disabled={!a.work?.parts.length}
                  onClick={() => {
                    begin()
                    saveWork(tab, title.trim() || a.work!.name)
                    rename('')
                  }}
                >
                  {t.vxSave}
                </button>
                <button disabled={!p} onClick={() => duplicate(tab, label)}>
                  {t.vxDuplicate}
                </button>
                <button
                  disabled={!p}
                  onClick={() => ask(mask ? 'vxRemove' : 'vxDelete', () => deletePath(tab))}
                >
                  {t[mask ? 'vxRemove' : 'vxDelete']}
                </button>
              </div>
            </>
          )}
          {mask && v && <Appearance tab={tab} v={v} />}
          {blocked && <small>{t.vxProtected}</small>}
          <fieldset disabled={blocked || !!s.busy} className="mx-main">
            <div className="lm-actions">
              <button
                onClick={() => {
                  begin()
                  addShape(tab, false, t.vxWork)
                }}
              >
                {t.vxRectangle}
              </button>
              <button
                onClick={() => {
                  begin()
                  addShape(tab, true, t.vxWork)
                }}
              >
                {t.vxEllipse}
              </button>
            </div>
            {!l.vectorMask && (
              <details open>
                <summary>{t.vxCreate}</summary>
                <fieldset className="mx-main" disabled={!supports(tab)}>
                  <div className="lm-actions">
                    {(['show', 'hide', 'current', 'work', 'shape'] as const).map((k, i) => (
                      <button
                        key={k}
                        disabled={
                          k === 'current'
                            ? !p?.parts.length
                            : k === 'work'
                              ? !a.work?.parts.length
                              : false
                        }
                        onClick={() => create(tab, k, t.vxVector)}
                      >
                        {[t.vxShow, t.vxHide, t.vxFrom, t.vxWorkMask, t.vxMaskShape][i]}
                      </button>
                    ))}
                    <button disabled={!s.clip} onClick={() => transfer(tab, l.id, 'paste')}>
                      {t.vxPaste}
                    </button>
                  </div>
                </fieldset>
              </details>
            )}
            {p && (
              <>
                <input
                  aria-label={t.vxName}
                  maxLength={128}
                  placeholder={p.name}
                  value={title}
                  onChange={(e) => rename(e.target.value)}
                />
                <div className="lm-actions">
                  <button
                    disabled={!title.trim()}
                    onClick={() => {
                      begin()
                      edit(tab, { ...p, name: label }, 'vxRename')
                      rename('')
                    }}
                  >
                    {t.vxRename}
                  </button>
                  <button
                    aria-pressed={p.visible}
                    onClick={() => {
                      begin()
                      edit(tab, { ...p, visible: !p.visible }, 'vxEdit')
                    }}
                  >
                    {t.vxVisible}
                  </button>
                  <button
                    onClick={() =>
                      focus(tab, mask ? 'mask' : active(tab) ? s.slot : 'work', 'vxDirect', false)
                    }
                  >
                    {t.vxEdit}
                  </button>
                  <button
                    disabled={!p.parts.length}
                    onClick={() => {
                      begin()
                      beginTransform(tab)
                    }}
                  >
                    {t.vxTransform}
                  </button>
                </div>
                <Parts tab={tab} p={p} />
              </>
            )}
            <Convert tab={tab} p={p} mask={mask} />
            <div className="lm-actions">
              <button disabled={!p} onClick={() => p && setVector({ copied: copyPath(p) })}>
                {t.vxCopyPath}
              </button>
              <button
                disabled={!s.copied}
                onClick={() => work(tab, copyPath(s.copied!), 'vxDuplicate')}
              >
                {t.vxPastePath}
              </button>
            </div>
            {mask && <Transfers tab={tab} />}
          </fieldset>
        </>
      )}
    </div>
  )
}
