import { Chains } from '../../../core/layer/clipping'
import { useState } from 'react'
import { Dialog } from '../../../components/Dialog'
import { messages, useText, type TextKey } from '../../../i18n'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import { errorMessage, notice } from '../../../services/lifecycle'
import { merge } from '../../../services/merge'
import { LayerTree } from '../../../core/layer/tree'
import { numbered, type Edit, type Merge } from '../../../core/layer/operations'
import { labels, type Label } from '../../../core/layer/model'
import { modes, type BlendMode } from '../../../core/layer/blend'
import { supportsBlend } from '../../../engines/render/compositor'
import type { MenuItem } from '../../menus/MenuBar'

export function perform(edit: Edit, ids?: string[], gesture?: string) {
  try {
    useWorkspace.getState().perform(edit, ids, gesture)
  } catch (e) {
    notice(errorMessage(e, 'layerError'))
  }
}
export const available = new Set(modes.filter(supportsBlend))
type Sheet =
  | 'newLayer'
  | 'newGroup'
  | 'deleteLayer'
  | Merge
  | 'properties'
  | 'label'
  | 'groupLayers'
  | 'ungroup'
export function useLayerMenus(
  tab: Tab | undefined,
  rename: (id: string) => void,
  insert: () => void,
  busy: boolean,
) {
  const [sheet, open] = useState<Sheet>()
  const menu: MenuItem[] = [],
    select: MenuItem[] = []
  const item = (
    key: TextKey,
    run: (gesture?: string) => void,
    shortcut?: string,
    disabled = false,
    divider = false,
  ) => menu.push({ key, run, shortcut, disabled: !tab || disabled, divider })
  const state = useWorkspace.getState()
  const doc = tab?.doc
  const tree = doc && new LayerTree(doc.layers)
  const roots = tree?.roots(tab!.selected) ?? []
  const active = tree?.get(doc!.activeLayerId)
  const none = !roots.length,
    one = roots.length === 1,
    groups = !none && roots.every((l) => l.type === 'group')
  const locked = roots.some((l) => !tree!.allowed(l))
  const allLocked = !none && roots.every((l) => l.locked)
  const orphans =
    tree && roots.some((l) => new Chains(tree).byBase.get(l.id)?.some((v) => !roots.includes(v)))
  const lock = () => notice(messages().protectedLayer)
  item('newLayer', () => open('newLayer'), 'Ctrl+Shift+N')
  item('insert', insert, undefined, busy)
  item('newGroup', () => open('newGroup'))
  item('duplicateLayer', () => perform({ kind: 'duplicateLayer' }), 'Ctrl+J', none)
  item('rename', () => (locked ? lock() : rename(active!.id)), 'F2', !one)
  item(
    'deleteLayer',
    () =>
      locked
        ? lock()
        : roots.some((l) => l.type === 'group')
          ? open('deleteLayer')
          : (() => {
              if (orphans) notice(messages().clipBreak)
              perform({ kind: 'deleteLayer' })
            })(),
    'Delete',
    none,
  )
  const group = (kind: 'groupLayers' | 'ungroup') => {
    const siblings = tree!.list(roots[0]!.parentId)
    if (
      kind === 'groupLayers'
        ? roots.some(
            (l, i) => l.blendMode !== 'normal' || l !== siblings[siblings.indexOf(roots[0]!) + i],
          )
        : roots.some(
            (l) =>
              !l.visible ||
              l.opacity !== 1 ||
              l.blendMode !== 'normal' ||
              !!l.effects?.length ||
              l.fillOpacity !== 1 ||
              tree!.list(l.id).some((c) => c.blendMode !== 'normal'),
          )
    )
      open(kind)
    else perform({ kind })
  }
  item('groupLayers', () => group('groupLayers'), 'Ctrl+G', none, true)
  item('ungroup', () => group('ungroup'), 'Ctrl+Shift+G', !groups)
  item(
    active?.visible ? 'hide' : 'show',
    () => perform({ kind: 'attributes', values: { visible: !active?.visible } }),
    undefined,
    none,
  )
  item('showAll', () =>
    perform(
      { kind: 'attributes', values: { visible: true }, includeChildren: true },
      doc!.layers.map((l) => l.id),
    ),
  )
  item(
    tab?.solo ? 'endSolo' : 'solo',
    () => state.patch(tab!.session, (t) => ({ ...t, solo: t.solo ? undefined : active?.id })),
    undefined,
    none,
  )
  item(
    allLocked ? 'unlockLayer' : 'locked',
    () => perform({ kind: 'lock', key: 'locked', value: !allLocked }),
    undefined,
    none,
  )
  item('label', () => open('label'), undefined, none || locked)
  item('properties', () => open('properties'), undefined, none)
  for (const [kind, shortcut] of [
    ['front', 'Shift+]'],
    ['moveUp', ']'],
    ['moveDown', '['],
    ['back', 'Shift+['],
  ] as const)
    item(
      kind,
      (gesture) => perform({ kind }, undefined, gesture),
      'Ctrl+' + shortcut,
      none || locked,
      kind === 'front',
    )
  item(
    'mergeDown',
    () => open('mergeDown'),
    one ? 'Ctrl+E' : undefined,
    !one || locked || !tree?.list(roots[0]!.parentId).indexOf(roots[0]!),
    true,
  )
  item(
    'mergeSelected',
    () => open('mergeSelected'),
    !one ? 'Ctrl+E' : undefined,
    roots.length < 2 || locked,
  )
  item('mergeVisible', () => open('mergeVisible'), 'Ctrl+Shift+E')
  item('mergedCopy', () => open('mergedCopy'), 'Ctrl+Alt+Shift+E')
  item('flatten', () => open('flatten'))
  for (const key of ['allLayers', 'deselect', 'selectVisible', 'similar', 'contents'] as const)
    select.push({
      key,
      disabled: !doc || (key === 'contents' && active?.type !== 'group'),
      run: () => {
        const layers =
          key === 'deselect'
            ? []
            : key === 'contents'
              ? tree!.branch(active!).slice(0, -1)
              : doc!.layers.filter((l) =>
                  key === 'similar'
                    ? l.type === active?.type
                    : key === 'selectVisible'
                      ? tree!.visible(l)
                      : true,
                )
        state.selectLayers(layers.map((l) => l.id))
      },
    })
  return {
    menu,
    select,
    dialog:
      sheet && tab ? <LayerSheet sheet={sheet} tab={tab} dismiss={() => open(undefined)} /> : null,
  }
}
function LayerSheet({ tab, sheet, dismiss }: { tab: Tab; sheet: Sheet; dismiss: () => void }) {
  const t = useText(),
    { doc } = tab,
    tree = new LayerTree(doc.layers),
    roots = tree.roots(tab.selected)
  const l = tree.get(doc.activeLayerId)
  const [name, setName] = useState(numbered(doc.layers, sheet === 'newGroup'))
  const [opacity, setOpacity] = useState(100)
  const [blendMode, setMode] = useState<BlendMode>('normal')
  const [label, setLabel] = useState<Label>(sheet === 'label' ? l.label : 'none')
  const creating = sheet === 'newLayer' || sheet === 'newGroup',
    grouping = sheet === 'groupLayers' || sheet === 'ungroup'
  const [pending, setPending] = useState(false)
  const common = (get: (l: (typeof roots)[number]) => string) =>
    roots.every((n) => get(n) === get(l)) ? get(l) : t.mixed
  if (sheet === 'properties')
    return (
      <Dialog title={t.properties} dismiss={dismiss}>
        <div className="layer-details">
          {[
            [t.layerName, common((n) => n.name)],
            [t.layerType, common((n) => t[n.type])],
            [t.width + ' × ' + t.height, common((n) => n.width + ' × ' + n.height + ' px')],
            ['X / Y', common((n) => n.x + ' / ' + n.y)],
            [t.opacity, common((n) => Math.round(n.opacity * 100) + '%')],
            [t.fillOpacity, common((n) => Math.round(n.fillOpacity * 100) + '%')],
            [t.effects, common((n) => String(n.effects?.length ?? 0))],
            [t.blend, common((n) => t[n.blendMode])],
            [t.visible, common((n) => (n.visible ? t.visible : t.hiddenLayer))],
            [
              t.locked,
              common(
                (n) =>
                  [
                    n.locked && t.locked,
                    n.positionLock && t.positionLock,
                    n.pixelLock && t.pixelLock,
                    n.alphaLock && t.alphaLock,
                    n.effectLock && t.effectLock,
                    n.transformLock && t.transformLock,
                  ]
                    .filter(Boolean)
                    .join(', ') || t.unlocked,
              ),
            ],
            [t.label, common((n) => t[n.label])],
            [t.layerResource, common((n) => n.resourceId ?? '—')],
          ].map(([key, value]) => (
            <div key={key} className="setting">
              <span>{key}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
      </Dialog>
    )
  async function submit() {
    if (creating)
      perform({ kind: sheet, values: { name, opacity: opacity / 100, blendMode, label } })
    else if (sheet === 'label') perform({ kind: 'attributes', values: { label } })
    else if (sheet === 'deleteLayer' || grouping) perform({ kind: sheet })
    else if (sheet !== 'properties') {
      setPending(true)
      try {
        await merge(tab, sheet)
      } catch (e) {
        notice(errorMessage(e, 'layerError'))
      }
    }
    dismiss()
  }
  return (
    <Dialog title={t[sheet]} dismiss={pending ? undefined : dismiss}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!pending) void submit()
        }}
      >
        {creating && (
          <>
            <label>
              {t.layerName}
              <input
                autoFocus
                maxLength={255}
                value={name}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              {t.opacity} %
              <input
                type="number"
                min={0}
                max={100}
                value={opacity}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
            </label>
            <label>
              {t.blend}
              <select value={blendMode} onChange={(e) => setMode(e.target.value as BlendMode)}>
                {modes.map((m) => (
                  <option key={m} disabled={!available.has(m)} value={m}>
                    {t[m]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {creating || sheet === 'label' ? (
          <label>
            {t.label}
            <select value={label} onChange={(e) => setLabel(e.target.value as Label)}>
              {labels.map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            {sheet === 'deleteLayer'
              ? t.removeHint
              : grouping
                ? t.groupHint
                : sheet === 'flatten'
                  ? t.flattenHint
                  : t.mergeHint}
          </p>
        )}
        <footer>
          <button type="button" disabled={pending} onClick={dismiss}>
            {t.cancel}
          </button>
          {sheet === 'deleteLayer' && roots.every((l) => l.type === 'group') && (
            <button
              type="button"
              onClick={() => {
                perform({ kind: 'ungroup' })
                dismiss()
              }}
            >
              {t.deleteOnly}
            </button>
          )}
          <button className="primary" disabled={pending || !name.trim()}>
            {creating ? t.create : sheet === 'deleteLayer' ? t.deleteContents : t[sheet]}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
