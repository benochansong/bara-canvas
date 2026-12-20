import { useState } from 'react'
import { Dialog } from '../../../components/Dialog'
import { useText, type TextKey } from '../../../i18n'
import { LayerTree } from '../../../core/layer/tree'
import { locks } from '../../../core/layer/model'
import { effectTypes } from '../../../core/layer/effects'
import type { Tab } from '../../../stores/workspace'
import {
  access,
  comp,
  preview,
  effect,
  copy,
  fields,
  paste,
  togglePass,
  type Clipboard,
  type Property,
} from '../../../services/advanced'
import { rasterize, rasterActions, type RasterAction } from '../../../services/rasterize'
import { errorMessage, notice } from '../../../services/lifecycle'
import type { MenuItem } from '../../menus/MenuBar'
import { showPanel } from '../../layout/store'
import { attempt } from './Effects'
import { perform } from './actions'
import { CompExport, Editor, applyVersion } from './Comps'
type Pasting = 'pasteProperties' | 'pasteEffects' | 'pasteAppearance'
type Sheet = RasterAction | Pasting | 'exportComps' | 'createComp'
function SheetDialog({
  tab,
  sheet,
  dismiss,
  clip,
}: {
  tab: Tab
  sheet: Sheet
  dismiss: () => void
  clip: Clipboard
}) {
  const t = useText(),
    [error, fail] = useState(''),
    [documentBounds, bounds] = useState(false)
  const keys = fields.filter(
    (k) =>
      Object.hasOwn(clip, k) &&
      (sheet === 'pasteEffects'
        ? k === 'effects'
        : sheet === 'pasteAppearance'
          ? k !== 'label'
          : true),
  )
  const [selected, set] = useState<Property[]>(keys)
  const pasting = sheet.startsWith('paste')
  if (sheet === 'createComp') return <Editor sheet={sheet} tab={tab} dismiss={dismiss} />
  if (sheet === 'exportComps') return <CompExport tab={tab} dismiss={dismiss} />
  async function submit() {
    try {
      if (pasting) paste(tab, clip, selected, sheet as Pasting)
      else await rasterize(tab, sheet as RasterAction, documentBounds)
      dismiss()
    } catch (e) {
      fail(errorMessage(e, 'layerError'))
    }
  }
  return (
    <Dialog title={t[sheet]} dismiss={tab.pending ? undefined : dismiss}>
      <div className="comp-form">
        {pasting ? (
          keys.map((k) => (
            <label key={k}>
              {t[k === 'blendMode' ? 'blend' : k]}
              <input
                type="checkbox"
                checked={selected.includes(k)}
                onChange={(e) =>
                  set(e.target.checked ? [...selected, k] : selected.filter((x) => x !== k))
                }
              />
            </label>
          ))
        ) : (
          <>
            {sheet !== 'rasterizeNew' &&
              tab.doc.layers.some((l) => l.smart && tab.selected.includes(l.id)) && (
                <p>{t.smartLoss}</p>
              )}
            <p>{sheet === 'rasterizeNew' ? t.rasterNewHint : t.rasterWarning}</p>
            {sheet !== 'rasterizeEffects' && (
              <label>
                {t.exportRange}
                <select
                  value={String(documentBounds)}
                  onChange={(e) => bounds(e.target.value === 'true')}
                >
                  <option value="false">{t.visualBounds}</option>
                  <option value="true">{t.documentBounds}</option>
                </select>
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <footer>
        <button disabled={!!tab.pending} onClick={dismiss}>
          {t.cancel}
        </button>
        <button
          className="primary"
          disabled={!!tab.pending || (pasting && !selected.length)}
          onClick={() => void submit()}
        >
          {t[sheet]}
        </button>
      </footer>
    </Dialog>
  )
}
export function useAdvanced(tab?: Tab) {
  const t = useText(),
    [clip, save] = useState<Clipboard>({}),
    [sheet, open] = useState<Sheet>()
  const tree = tab && new LayerTree(tab.doc.layers),
    l = tree?.get(tab!.doc.activeLayerId),
    roots = tree?.roots(tab!.selected) ?? []
  const one = tab?.selected.length === 1 && !!l,
    can = roots.map((v) => access(tab!, tree!, v))
  const menu: MenuItem[] = []
  const add = (
    key: TextKey,
    run: () => void,
    disabled = false,
    section?: MenuItem['section'],
    checked?: boolean,
  ) => menu.push({ key, section, run, disabled: !tab || !!tab.pending || disabled, checked })
  const versions = tab?.doc.comps ?? [],
    index = versions.findIndex((c) => c.id === tab?.doc.activeComp)
  add('createComp', () => open('createComp'), versions.length >= 100, 'designStates')
  for (const key of ['prevComp', 'nextComp'] as const)
    add(
      key,
      () => {
        const n =
          key === 'prevComp'
            ? index <= 0
              ? versions.length - 1
              : index - 1
            : (index + 1) % versions.length
        applyVersion(tab!, versions[n]!)
      },
      !versions.length,
      'designStates',
    )
  add(
    'updateComp',
    () => attempt(() => comp(tab!, { op: 'updateComp', id: versions[index]!.id })),
    index < 0,
    'designStates',
  )
  add(
    'restoreComp',
    () => attempt(() => comp(tab!, { op: 'restoreComp' })),
    !tab?.previousComp,
    'designStates',
  )
  const noEffects = !one || !can[0]?.effects
  for (const type of effectTypes)
    add(
      type,
      () => {
        if (attempt(() => effect(tab!, { op: 'addEffect', type }))) showPanel('properties')
      },
      noEffects || (l?.effects?.length ?? 0) >= 32,
      'effects',
    )
  add(
    'addEffect',
    () => {
      showPanel('properties')
      requestAnimationFrame(() =>
        document.querySelector<HTMLSelectElement>('.selected-props .effects-box select')?.focus(),
      )
    },
    noEffects,
    'effects',
  )
  add('fxPanel', () => showPanel('properties'), !one, 'effects')
  for (const op of ['disableEffects', 'clearEffects'] as const)
    add(op, () => attempt(() => effect(tab!, { op })), noEffects || !l?.effects?.length, 'effects')
  add(
    'bypassEffects',
    () => preview(tab!, { bypassEffects: !tab!.bypassEffects }),
    false,
    'effects',
    tab?.bypassEffects,
  )
  for (const key of ['copyProperties', 'copyAppearance', 'copyEffects'] as const)
    add(
      key,
      () => {
        save(
          copy(
            l!,
            key === 'copyEffects'
              ? ['effects']
              : key === 'copyAppearance'
                ? fields.filter((k) => k !== 'label')
                : fields,
          ),
        )
        notice(t.fxCopy)
      },
      !one || (key === 'copyEffects' && !l?.effects?.length),
      'propertyTransfer',
    )
  for (const key of ['pasteProperties', 'pasteAppearance', 'pasteEffects'] as const)
    add(
      key,
      () => open(key),
      !can.length ||
        !Object.keys(clip).length ||
        can.some((c) => !c.edit) ||
        (key === 'pasteEffects' && (!clip.effects || can.some((c) => !c.effects))),
      'propertyTransfer',
    )
  for (const key of rasterActions)
    add(
      key,
      () => open(key),
      !one ||
        !can[0]?.rasterize ||
        (key === 'rasterizeEffects' && (!l?.resourceId || !l.effects?.length)) ||
        (key === 'rasterizeTransform' && (!l?.resourceId || !!l.effects?.length)),
      'rasterize',
    )
  for (const key of locks.slice(1)) {
    const on = roots.every((v) => v[key])
    add(
      key,
      () => perform({ kind: 'lock', key, value: !on }),
      !can.length || can.some((c) => !c.edit),
      'layerLocks',
      !!roots.length && on,
    )
  }
  add(
    'isolate',
    () =>
      preview(tab!, {
        isolation: { ids: roots.map((l) => l.id), mode: 'hideOthers' },
        solo: undefined,
      }),
    !roots.length,
  )
  add(
    'exitIsolation',
    () => preview(tab!, { isolation: undefined, solo: undefined }),
    !tab?.isolation,
  )
  if (l?.type === 'group')
    add(
      'passThrough',
      () => attempt(() => togglePass(tab!)),
      !one || !can[0]?.edit,
      undefined,
      l.composition === 'passThrough',
    )
  const file: MenuItem = {
    key: 'exportComps',
    run: () => open('exportComps'),
    disabled: !tab?.doc.comps?.length || !!tab.pending,
    section: 'exportGroup',
  }
  return {
    menu,
    file,
    dialog:
      sheet && tab ? (
        <SheetDialog tab={tab} sheet={sheet} clip={clip} dismiss={() => open(undefined)} />
      ) : null,
  }
}
export function Isolation({ tab, panel = false }: { tab: Tab; panel?: boolean }) {
  const t = useText(),
    isolation = tab.isolation
  if (!isolation && !tab.bypassEffects) return null
  const names = tab.doc.layers
    .filter((l) => isolation?.ids.includes(l.id))
    .map((l) => l.name)
    .join(', ')
  return (
    <div className={panel ? 'only-strip' : 'only-banner'}>
      {isolation && (
        <>
          {!panel && <b title={names}>{names}</b>}
          {panel && (
            <select
              aria-label={t.isolate}
              value={isolation.mode}
              onChange={(e) =>
                preview(tab, {
                  isolation: { ...isolation, mode: e.target.value as typeof isolation.mode },
                })
              }
            >
              <option value="hideOthers">{t.hideOthers}</option>
              <option value="dimOthers">{t.dimOthers}</option>
            </select>
          )}
          <button onClick={() => preview(tab, { isolation: undefined, solo: undefined })}>
            {t.exitIsolation} ×
          </button>
        </>
      )}
      {tab.bypassEffects && (
        <button onClick={() => preview(tab, { bypassEffects: false })}>{t.fxPreview} ×</button>
      )}
    </div>
  )
}
