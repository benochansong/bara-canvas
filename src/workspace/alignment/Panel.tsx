import { lazy, Suspense, useState } from 'react'
import {
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignHorizontalDistributeStart,
  AlignHorizontalDistributeCenter,
  AlignHorizontalDistributeEnd,
  AlignVerticalDistributeStart,
  AlignVerticalDistributeCenter,
  AlignVerticalDistributeEnd,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  ScanLine,
} from 'lucide-react'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { dialogFor, useAlign, type Draft } from '../../stores/alignment'
import { useText, messages } from '../../i18n'
import { available, indexed } from '../../engines/precision/model'
import { read } from '../../engines/precision/math'
import { alignments } from '../../engines/transform/selection'
import {
  options,
  refs,
  actions,
  solve,
  type Options,
  type Task,
} from '../../engines/alignment/solver'
import { objects } from '../../engines/alignment/bounds'
import { notice, errorMessage } from '../../services/lifecycle'
import { publish } from '../../services/smart'
import { showPanel } from '../layout/store'
import type { MenuItem } from '../menus/MenuBar'
import { Choice, useFields } from '../precision/Fields'
import { Toggle } from '../clipboard/Controls'
import './align.css'
const Editor = lazy(() => import('./Editor'))
export function apply(tab: Tab, result: Draft) {
  if (result.negative && !confirm(messages().overlapGap)) return false
  if (!result.changed) return true
  try {
    publish(tab, result.type, result.after.doc, result.after.selected)
    if (result.repeat || result.path)
      useWorkspace.getState().patch(tab.session, (v) => ({
        ...v,
        repeatMatrix: result.repeat ?? v.repeatMatrix,
        snapPath: result.path ?? v.snapPath,
      }))
    return true
  } catch (e) {
    notice(errorMessage(e, 'badTransform'))
    return false
  }
}
export function useAlignment(tab: Tab | undefined, busy: boolean) {
  const dialog = useAlign((s) => s.dialog),
    preview = useAlign((s) => s.preview),
    session = useAlign((s) => s.session)
  const disabled = !tab?.selected.length || busy
  const items: MenuItem[] = [
    { key: 'alObjects', run: () => showPanel('alPanel') },
    ...actions.map((key) => ({ key, disabled, run: () => dialogFor(tab, key) })),
    { key: 'alSettings', divider: true, run: () => dialogFor(tab, 'alSettings') },
  ]
  return {
    items,
    screen: session === tab?.session ? preview?.after.doc : undefined,
    dialog:
      dialog && (dialog === 'alSettings' || (tab && session === tab.session)) ? (
        <Suspense fallback={null}>
          <Editor tab={tab} task={dialog} key={dialog} />
        </Suspense>
      ) : null,
  }
}
export function KeyPicker({ tab }: { tab: Tab }) {
  const t = useText(),
    ls = tab.doc.layers.filter((l) => tab.selected.includes(l.id))
  return (
    <label title={t.alKeyHint}>
      ◆ {t.alKey}
      <select
        value={tab.keyObject ?? ''}
        onChange={(e) => {
          const keyObject = e.target.value || undefined
          useWorkspace.getState().patch(tab.session, (v) => ({ ...v, keyObject }))
        }}
      >
        <option value="">{tab.keyObject ? t.alClearKey : t.alSetKey}</option>
        {ls.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Reference({
  tab,
  o,
  put,
}: {
  tab: Tab
  o: Options
  put: (p: Partial<Options>) => void
}) {
  const t = useText(),
    field = useFields(o, put),
    custom = useFields(o.custom, (p) => put({ custom: { ...o.custom, ...p } }))
  const guides = indexed(available(tab.doc)).filter((v) => v.visible)
  return (
    <>
      <Choice
        label={t.transformBy}
        value={o.ref}
        items={refs}
        names={refs.map((k) => t[k])}
        set={(ref) => put({ ref })}
      />
      {o.ref === 'guideManager' && (
        <Choice
          label={t.guideManager}
          value={o.guide ?? guides[0]?.id ?? ''}
          items={guides.map((g) => g.id)}
          names={guides.map(
            (g) =>
              (g.name || g.angle + '°') +
              ' · ' +
              +g.point.x.toFixed(2) +
              ', ' +
              +g.point.y.toFixed(2),
          )}
          set={(guide) => put({ guide })}
        />
      )}
      {o.ref === 'alCustom' && (
        <div className="pr-fields">
          {custom('x', 'X')}
          {custom('y', 'Y')}
          {custom('width', 'width')}
          {custom('height', 'height')}
        </div>
      )}
      <details>
        <summary>{t.alOptions}</summary>
        <div className="pr-fields">
          {field('visible', 'alVisible')}
          {field('threshold', 'alThreshold', 1, 255)}
          {field('effects', 'alEffects')}
          {field('stroke', 'alStroke')}
          {field('pixel', 'alPixel')}
          {field('single', 'alSingle')}
          {field('inside', 'alInside')}
          {field('check', 'alDetect')}
        </div>
      </details>
    </>
  )
}
const icons = [
  AlignHorizontalJustifyStart,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  ScanLine,
  AlignHorizontalDistributeStart,
  AlignHorizontalDistributeCenter,
  AlignHorizontalDistributeEnd,
  AlignVerticalDistributeStart,
  AlignVerticalDistributeCenter,
  AlignVerticalDistributeEnd,
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
]
export function Panel({ tab }: { tab: Tab }) {
  const t = useText(),
    [s, set] = useState(() => options(tab.doc)),
    [live, toggle] = useState(false),
    [gap, edit] = useState('')
  const o = { ...s, key: tab.keyObject }
  const n = objects(tab, { ...o, visible: false, effects: false, stroke: false }).items.length
  function run(k: Task) {
    try {
      const opts = {
        ...o,
        gap: gap.trim()
          ? read(gap, 'px', tab.doc.resolution, k === 'gapX' ? tab.doc.width : tab.doc.height)
          : undefined,
      }
      if (live || actions.some((v) => v === k)) dialogFor(tab, k, opts)
      else apply(tab, solve(tab, k, opts))
    } catch (e) {
      notice(errorMessage(e, 'precInvalid'))
    }
  }
  const row = (a: number, b: number) => (
    <div className="al-buttons">
      {alignments.slice(a, b).map((k, i) => {
        const Icon = icons[a + i]!
        return (
          <button
            key={k}
            title={t[k]}
            aria-label={t[k]}
            disabled={n < (a === 0 ? 1 : a === 7 ? 3 : 2)}
            onClick={() => run(k)}
          >
            <Icon />
          </button>
        )
      })}
    </div>
  )
  return (
    <div className="prec-panel al-panel">
      <h4>{t.alObjects}</h4>
      {row(0, 7)}
      <h4>{t.alSpread}</h4>
      {row(7, 13)}
      {n < 3 && <small>{t.alNeedThree}</small>}
      <h4>{t.alSpace}</h4>
      <div className="al-gap">
        <input
          aria-label={t.alShift}
          placeholder="24px / 5mm"
          value={gap}
          onChange={(e) => edit(e.target.value)}
        />
        {row(13, 15)}
      </div>
      <KeyPicker tab={tab} />
      <Reference tab={tab} o={o} put={(p) => set({ ...s, ...p })} />
      <Toggle label={t.arrPreview} value={live} set={toggle} />
      <div className="so-tools">
        {actions.map((k) => (
          <button key={k} disabled={!tab.selected.length} onClick={() => run(k)}>
            {t[k]}
          </button>
        ))}
        <button onClick={() => dialogFor(tab, 'alSettings')}>{t.alSettings}</button>
      </div>
      <p>
        {t.alKeyHint} {t.alHover}
      </p>
    </div>
  )
}
