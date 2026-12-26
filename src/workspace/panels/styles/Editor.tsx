import { Advanced } from './Advanced'
import { vector } from '../../../engines/styles/model'
import { useEffect, useState } from 'react'
import { Eye, EyeOff, Trash2 } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { useText } from '../../../i18n'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import type { Layer } from '../../../core/layer/model'
import type { Action } from '../../../core/commands/layers'
import { LayerTree } from '../../../core/layer/tree'
import {
  ready,
  copyStyle,
  makeStyle,
  makeFx,
  supported,
  sunlight,
  effectSchema,
  type Style,
  type Kind,
  type Fx,
} from '../../../engines/styles/model'
import { access } from '../../../services/advanced'
import { changeStyle, type Draft } from '../../../services/styles'
import { ModeList } from '../blending/Selector'
import { attempt } from '../layers/Effects'
import type { MenuItem } from '../../menus/MenuBar'
import { Patterns, Swatch, Library, useShelf } from './Shelf'
import { Num, Color, GradientEdit } from './Fields'
import './styles.css'
type Target = { tab: Tab; l: Layer }
function Blend({
  value,
  set,
}: {
  value: Layer['blendMode']
  set: (v: Layer['blendMode']) => void
}) {
  const t = useText()
  return (
    <label>
      {t.blend}
      <select value={value} onChange={(e) => set(e.target.value as Layer['blendMode'])}>
        <ModeList />
      </select>
    </label>
  )
}
function Params({
  tab,
  l,
  e,
  patch,
}: Target & { e: Fx; patch: (v: Record<string, unknown>) => void }) {
  const t = useText()
  return (
    <>
      <Blend value={e.blendMode} set={(blendMode) => patch({ blendMode })} />
      <Num label={t.opacity} v={e.opacity} set={(opacity) => patch({ opacity })} />
      {e.type === 'colorOverlay' && <Color value={e.color} set={(color) => patch({ color })} />}
      {e.type === 'gradientOverlay' && e.chromaGradient && (
        <>
          <p>
            {t.gradientEdit} · {e.chromaGradient.name}
          </p>
          <label>
            <input
              type="checkbox"
              checked={e.chromaGradient.reverse}
              onChange={() =>
                patch({
                  chromaGradient: { ...e.chromaGradient, reverse: !e.chromaGradient!.reverse },
                })
              }
            />
            {t.styleReverse}
          </label>
        </>
      )}
      {e.type === 'gradientOverlay' && !e.chromaGradient && (
        <>
          <GradientEdit g={e.gradient} set={(gradient) => patch({ gradient })} />
          <label>
            {t.styleGrad}
            <select value={e.kind} onChange={(ev) => patch({ kind: ev.target.value })}>
              {(['linear', 'radial', 'angular', 'reflected', 'diamond'] as const).map((k) => (
                <option key={k} value={k}>
                  {k === 'linear' ? t.styleLinear : t[k]}
                </option>
              ))}
            </select>
          </label>
          <div className="st-actions">
            <label>
              <input
                type="checkbox"
                checked={e.reverse}
                onChange={() => patch({ reverse: !e.reverse })}
              />
              {t.styleReverse}
            </label>
            <label>
              <input
                type="checkbox"
                checked={e.dither}
                onChange={() => patch({ dither: !e.dither })}
              />
              {t.styleDither}
            </label>
          </div>
        </>
      )}
      {e.type === 'patternOverlay' && (
        <Patterns tab={tab} l={l} value={e.pattern} set={(pattern) => patch({ pattern })} />
      )}
      {((e.type === 'gradientOverlay' && !e.chromaGradient) || e.type === 'patternOverlay') && (
        <>
          <Num
            label={t.styleAngle}
            v={e.angle}
            max={360}
            unit="°"
            set={(angle) => patch({ angle })}
          />
          <Num
            label={t.styleScale}
            v={e.scale}
            min={1}
            max={1000}
            set={(scale) => patch({ scale })}
          />
          <Num label="X" v={e.x} min={-100000} max={100000} unit="px" set={(x) => patch({ x })} />
          <Num label="Y" v={e.y} min={-100000} max={100000} unit="px" set={(y) => patch({ y })} />
          <div className="st-actions">
            <label>
              <input
                type="checkbox"
                checked={e.linked}
                onChange={() => patch({ linked: !e.linked })}
              />
              {e.type === 'patternOverlay' ? t.styleLink : t.styleAlign}
            </label>
            <button onClick={() => patch({ x: 0, y: 0 })}>
              {e.type === 'patternOverlay' ? t.styleSnap : t.styleResetAlign}
            </button>
          </div>
        </>
      )}
    </>
  )
}
function Sheet({ l, tab, initial, close }: Target & { initial: string; close: () => void }) {
  const t = useText(),
    shelf = useShelf(),
    [live, preview] = useState(true),
    [saving, save] = useState(false),
    [name, rename] = useState('')
  const [original] = useState(() => ({
    id: l.id,
    style: l.style ?? makeStyle(),
    light: tab.doc.globalLight ?? sunlight,
    opacity: l.opacity,
    fillOpacity: l.fillOpacity,
    blendMode: l.blendMode,
  }))
  const [d, edit] = useState(original),
    [id, select] = useState(initial),
    [op, setOp] = useState<Action>('layerStyle')
  const [shape, setShape] = useState('stRect'),
    [zoom, magnify] = useState(1),
    [bg, backdrop] = useState('stDark')
  const [drag, place] = useState(false)
  const [begin, anchor] = useState<{
    x: number
    y: number
    draft: typeof d
    dx: number
    dy: number
  }>()
  const session = tab.session
  const style = d.style,
    list = style.effects,
    e = list.find((f) => f.id === id)
  const { patch } = useWorkspace.getState()
  useEffect(() => {
    const raf = requestAnimationFrame(() =>
      patch(session, (v) => ({ ...v, styleDraft: live ? d : undefined })),
    )
    return () => cancelAnimationFrame(raf)
  }, [session, live, d, patch])
  useEffect(() => () => patch(session, (v) => ({ ...v, styleDraft: undefined })), [session, patch])
  function change(p: Partial<typeof original>, action: Action = 'layerStyle') {
    edit({ ...d, ...p })
    setOp(action)
  }
  function replace(values: Style['effects'], action: Action = 'layerStyle') {
    change({ style: { ...style, effects: values } }, action)
  }
  function update(p: Record<string, unknown>) {
    replace(list.map((f) => (f === e ? effectSchema.parse({ ...e, ...p }) : f)))
  }
  function add(k: Kind, fx?: Fx) {
    const fresh = fx ? { ...structuredClone(fx), id: crypto.randomUUID() } : makeFx(k)
    change(
      { style: { ...style, enabled: true, effects: [...list, fresh] } },
      fx ? 'duplicateStyleFx' : 'addStyleFx',
    )
    select(fresh.id)
  }
  function apply() {
    const value: Draft = {
      ...d,
      style: list.length || (l.style && style === l.style) ? style : undefined,
    }
    if (attempt(() => changeStyle(tab, op, () => value.style, value))) close()
  }
  return (
    <Dialog
      title={t.layerStyle + ' · ' + l.name}
      className={'style-editor' + (drag ? ' st-dragging' : '')}
      dismiss={() => {
        if (drag) {
          if (begin) edit(begin.draft)
          anchor(undefined)
          place(false)
        } else close()
      }}
    >
      {drag && e && supported(e) && e.type === 'dropShadow' && (
        <div
          className="st-shadow-drag"
          aria-label={t.stDrag}
          onPointerDown={(ev) => {
            const v = vector(e.global ? d.light.angle : e.angle, e.distance)
            ev.currentTarget.setPointerCapture(ev.pointerId)
            anchor({ x: ev.clientX, y: ev.clientY, draft: d, dx: v.x, dy: v.y })
          }}
          onPointerMove={(ev) => {
            if (!begin || !ev.currentTarget.hasPointerCapture(ev.pointerId)) return
            const z = (tab.view.zoom * style.scale) / 100,
              x = begin.dx + (ev.clientX - begin.x) / z,
              y = begin.dy + (ev.clientY - begin.y) / z
            const angle =
              (Math.round((Math.atan2(y, -x) * 180) / Math.PI / (ev.shiftKey ? 15 : 1)) *
                (ev.shiftKey ? 15 : 1) +
                360) %
              360
            const distance = Math.min(3000, Math.round(Math.hypot(x, y)))
            change({
              light: e.global ? { ...d.light, angle } : d.light,
              style: {
                ...style,
                effects: list.map((q) =>
                  q === e ? { ...e, distance, angle: e.global ? e.angle : angle } : q,
                ),
              },
            })
          }}
          onPointerUp={() => {
            anchor(undefined)
            place(false)
          }}
          onPointerCancel={() => {
            if (begin) edit(begin.draft)
            anchor(undefined)
            place(false)
          }}
        >
          <span>
            {t.stDrag} · {e.global ? d.light.angle : e.angle}° · {e.distance}px
          </span>
        </div>
      )}
      <div
        className="st-shell"
        onKeyDown={(ev) => {
          if (
            ev.key === 'Enter' &&
            !ev.nativeEvent.isComposing &&
            !['BUTTON', 'SELECT'].includes((ev.target as HTMLElement).tagName) &&
            !saving
          ) {
            ev.preventDefault()
            apply()
          }
        }}
      >
        <aside>
          {(['blendingOptions', 'styleLibrary', 'globalLight', 'scaleStyle'] as const).map((k) => (
            <button key={k} aria-pressed={id === k} onClick={() => select(k)}>
              {t[k]}
            </button>
          ))}
          <label>
            <input
              type="checkbox"
              checked={style.enabled}
              onChange={() =>
                change(
                  { style: { ...style, enabled: !style.enabled } },
                  style.enabled ? 'disableStyles' : 'enableStyles',
                )
              }
            />
            {t.styleStack}
          </label>
          {list.map((f) => (
            <div className="st-entry" key={f.id}>
              {supported(f) && (
                <input
                  type="checkbox"
                  aria-label={t.toggleStyle + ' · ' + t[f.type]}
                  checked={f.enabled}
                  onChange={() =>
                    replace(
                      list.map((a) => (a === f ? { ...f, enabled: !f.enabled } : a)),
                      'toggleStyle',
                    )
                  }
                />
              )}
              <button
                aria-pressed={id === f.id}
                disabled={!supported(f)}
                onClick={() => select(f.id)}
              >
                {supported(f) ? (f.name ?? t[f.type]) : t.styleUnavailable}
              </button>
            </div>
          ))}
          <hr />
          {ready.map((k) => (
            <button key={k} disabled={list.length >= 32} onClick={() => add(k)}>
              ＋ {t[k]}
            </button>
          ))}
        </aside>
        <section key={id}>
          {e && supported(e) && (
            <>
              <h3>{t[e.type]}</h3>
              <div className="st-actions">
                <button disabled={list.length >= 32} onClick={() => add(e.type, e)}>
                  {t.styleCopy}
                </button>
                <button
                  onClick={() => {
                    replace(
                      list.filter((f) => f !== e),
                      'removeStyleFx',
                    )
                    select('blendingOptions')
                  }}
                >
                  {t.styleRemove}
                </button>
                <button onClick={() => update(makeFx(e.type, { id: e.id }))}>{t.styleReset}</button>
              </div>
              <div className="st-actions">
                <input
                  aria-label={t.styleName}
                  placeholder={t[e.type]}
                  value={e.name ?? ''}
                  maxLength={80}
                  onChange={(ev) =>
                    update({ name: ev.target.value.trim() ? ev.target.value : undefined })
                  }
                />
                {[-1, 1].map((dir) => (
                  <button
                    key={dir}
                    disabled={!list[list.indexOf(e) + dir]}
                    title={dir < 0 ? t.stFirst : t.stLast}
                    onClick={() => {
                      const a = list.slice(),
                        i = a.indexOf(e)
                      a.splice(i, 1)
                      a.splice(i + dir, 0, e)
                      replace(a)
                    }}
                  >
                    {dir < 0 ? '↑' : '↓'}
                  </button>
                ))}
              </div>
              {e.type === 'dropShadow' && (
                <button
                  onClick={() => {
                    preview(true)
                    place(true)
                  }}
                >
                  {t.stDrag}
                </button>
              )}
              <Params tab={tab} l={l} e={e} patch={update} />
              <Advanced
                e={e}
                tab={tab}
                l={l}
                hasStroke={list.some((f) => f.type === 'stroke' && f.enabled)}
                patch={update}
                light={d.light}
                setLight={(light) => change({ light }, 'globalLight')}
              />
            </>
          )}
          {id === 'styleLibrary' && <Library apply={(style) => change({ style }, 'applyStyle')} />}
          {id === 'blendingOptions' && (
            <>
              <h3>{t.blendingOptions}</h3>
              <Blend value={d.blendMode} set={(blendMode) => change({ blendMode })} />
              <Num
                label={t.opacity}
                v={d.opacity * 100}
                set={(n) => change({ opacity: n / 100 })}
              />
              <Num
                label={t.fillOpacity}
                v={d.fillOpacity * 100}
                set={(n) => change({ fillOpacity: n / 100 })}
              />
              <p>{t.styleNoItem}</p>
            </>
          )}
          {id === 'scaleStyle' && (
            <>
              <h3>{t.scaleStyle}</h3>
              <label>
                <input
                  type="checkbox"
                  checked={!!style.withGeometry}
                  onChange={() =>
                    change({ style: { ...style, withGeometry: !style.withGeometry } }, 'scaleStyle')
                  }
                />
                {t.styleFine}
              </label>
              <Num
                label={t.styleScale}
                v={style.scale}
                min={1}
                max={1000}
                set={(scale) => change({ style: { ...style, scale } }, 'scaleStyle')}
              />
            </>
          )}
          {id === 'globalLight' && (
            <>
              <h3>{t.globalLight}</h3>
              <Num
                label={t.styleAngle}
                v={d.light.angle}
                max={360}
                unit="°"
                set={(angle) => change({ light: { ...d.light, angle } }, 'globalLight')}
              />
              <Num
                label={t.styleAltitude}
                v={d.light.altitude}
                max={90}
                unit="°"
                set={(altitude) => change({ light: { ...d.light, altitude } }, 'globalLight')}
              />
              <button onClick={() => change({ light: sunlight }, 'globalLight')}>
                {t.styleReset}
              </button>
            </>
          )}
        </section>
        <aside className="st-commit">
          <button className="primary" onClick={apply}>
            {t.styleOK}
          </button>
          <button onClick={close}>{t.cancel}</button>
          <button
            onClick={() => {
              edit(original)
              select('blendingOptions')
            }}
          >
            {t.styleReset}
          </button>
          <button disabled={!list.length} onClick={() => save(!saving)}>
            {t.newStyle}
          </button>
          {saving && (
            <>
              <input
                autoFocus
                value={name}
                maxLength={80}
                placeholder={t.styleName}
                onChange={(e) => rename(e.target.value)}
              />
              <button
                disabled={!name.trim()}
                onClick={() => {
                  if (
                    shelf.write({
                      styles: [
                        ...shelf.styles,
                        { name: name.trim(), value: style, category: 'Custom' },
                      ],
                    })
                  ) {
                    save(false)
                    select('styleLibrary')
                  }
                }}
              >
                {t.save}
              </button>
            </>
          )}
          {shelf.error && <p role="alert">{t.styleError}</p>}
          <label>
            <input type="checkbox" checked={live} onChange={() => preview(!live)} />
            {t.stylePreview}
          </label>
          <select
            aria-label={t.stSample}
            value={shape}
            onChange={(ev) => setShape(ev.target.value)}
          >
            {(['stRect', 'stRound', 'stStar', 'stRing', 'stCurrent'] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
          <div className={bg}>
            <Swatch
              shape={shape}
              zoom={zoom}
              current={shape === 'stCurrent' ? { tab, l } : undefined}
              style={live ? style : original.style}
              light={live ? d.light : original.light}
              w={136}
              h={112}
              fill={live ? d.fillOpacity : original.fillOpacity}
              opacity={live ? d.opacity : original.opacity}
            />
          </div>
          <select aria-label={t.stView} value={zoom} onChange={(ev) => magnify(+ev.target.value)}>
            {[1, 2, 4].map((k) => (
              <option key={k} value={k}>
                {k * 100}%
              </option>
            ))}
          </select>
          <select aria-label={t.stBG} value={bg} onChange={(ev) => backdrop(ev.target.value)}>
            {(['stClear', 'stBright', 'stDark'] as const).map((k) => (
              <option key={k} value={k}>
                {t[k]}
              </option>
            ))}
          </select>
        </aside>
      </div>
    </Dialog>
  )
}
export function StyleList({ l, tab, edit }: Target & { edit: (id: string) => void }) {
  const t = useText(),
    s = l.style!
  function set(style: Style | undefined, op: Action) {
    attempt(() => changeStyle(tab, op, () => style))
  }
  return (
    <div className="st-list">
      <button
        onClick={() =>
          set({ ...s, enabled: !s.enabled }, s.enabled ? 'disableStyles' : 'enableStyles')
        }
      >
        {s.enabled ? <Eye /> : <EyeOff />}
        {t.layerStyle}
      </button>
      {s.effects.map((e, i) => (
        <div
          key={e.id}
          draggable
          onDragStart={(ev) => {
            ev.stopPropagation()
            ev.dataTransfer.setData('application/bara-style', e.id)
          }}
          onDragOver={(ev) => ev.preventDefault()}
          onDrop={(ev) => {
            ev.preventDefault()
            ev.stopPropagation()
            const index = s.effects.findIndex(
              (f) => f.id === ev.dataTransfer.getData('application/bara-style'),
            )
            if (index < 0) return
            const effects = s.effects.slice(),
              item = effects[index]!
            if (!ev.altKey) effects.splice(index, 1)
            effects.splice(i, 0, ev.altKey ? { ...item, id: crypto.randomUUID() } : item)
            set({ ...s, effects }, ev.altKey ? 'duplicateStyleFx' : 'layerStyle')
          }}
        >
          {supported(e) ? (
            <>
              <button
                title={t.toggleStyle}
                onClick={() =>
                  set(
                    {
                      ...s,
                      effects: s.effects.map((f) => (f === e ? { ...e, enabled: !e.enabled } : f)),
                    },
                    'toggleStyle',
                  )
                }
              >
                {e.enabled ? <Eye /> : <EyeOff />}
              </button>
              <button onDoubleClick={() => edit(e.id)}>{e.name ?? t[e.type]}</button>
              <button
                title={t.styleCopy}
                disabled={s.effects.length >= 32}
                onClick={() => {
                  const effects = s.effects.slice()
                  effects.splice(i + 1, 0, { ...e, id: crypto.randomUUID() })
                  set({ ...s, effects }, 'duplicateStyleFx')
                }}
              >
                ＋
              </button>
              <button
                title={t.styleRemove}
                onClick={() =>
                  set(
                    s.effects.length === 1
                      ? undefined
                      : { ...s, effects: s.effects.filter((f) => f !== e) },
                    'removeStyleFx',
                  )
                }
              >
                <Trash2 />
              </button>
            </>
          ) : (
            t.styleUnavailable
          )}
        </div>
      ))}
    </div>
  )
}
export function useStyles(tab?: Tab) {
  const [buffer, copy] = useState<Style>(),
    [sheet, open] = useState<string>()
  const tree = tab && new LayerTree(tab.doc.layers),
    roots = tree?.roots(tab!.selected) ?? [],
    l = roots[0]
  const off = !l || roots.some((r) => !access(tab!, tree!, r).effects),
    one = off || roots.length !== 1
  const menu: MenuItem[] = [
    {
      key: 'layerStyle',
      run: (id) => open(id && l?.style?.effects.some((f) => f.id === id) ? id : 'styleLibrary'),
      disabled: one,
      hint: one ? 'styleBlocked' : undefined,
    },
    {
      key: 'copyStyle',
      run: () => copy(structuredClone(l!.style)),
      disabled: roots.length !== 1 || !l?.style,
    },
    ...(['pasteStyle', 'pasteStyles', 'clearStyle', 'disableStyles', 'enableStyles'] as const).map(
      (key) => {
        const paste = key === 'pasteStyles' || key === 'pasteStyle'
        return {
          key,
          disabled:
            off ||
            (paste
              ? !buffer || (key === 'pasteStyle') !== (roots.length === 1)
              : !roots.some((l) => l.style)),
          run: () =>
            attempt(() =>
              changeStyle(tab!, key, (l) =>
                paste
                  ? copyStyle(buffer!)
                  : key === 'clearStyle' || !l.style
                    ? undefined
                    : { ...l.style, enabled: key === 'enableStyles' },
              ),
            ),
        }
      },
    ),
    { key: 'scaleStyle', disabled: one || !l?.style, run: () => open('scaleStyle') },
    { key: 'globalLight', disabled: one, run: () => open('globalLight') },
  ]
  for (const item of menu.slice(1)) item.section = 'styleTools'
  return {
    menu,
    dialog:
      tab && l && sheet ? (
        <Sheet
          key={l.id + tab.session}
          tab={tab}
          l={l}
          initial={sheet}
          close={() => open(undefined)}
        />
      ) : null,
  }
}
