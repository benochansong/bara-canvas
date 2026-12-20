import { active as blendingActive } from '../../../engines/blend/settings'
import { useState } from 'react'
import { Link2, Unlink2 } from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { useText, type TextKey } from '../../../i18n'
import { Chains, editClips, clipImpact, type ClipMode } from '../../../core/layer/clipping'
import { linkIndex, type Link } from '../../../core/layer/links'
import { LayerTree } from '../../../core/layer/tree'
import {
  clip,
  link,
  bakeChain,
  toggleIndependent,
  previewChain,
  type ChainRange,
} from '../../../services/relationships'
import { errorMessage } from '../../../services/lifecycle'
import { useWorkspace, type Tab } from '../../../stores/workspace'
import { attempt } from './Effects'
import type { MenuItem } from '../../menus/MenuBar'
import { access } from '../../../services/advanced'

type Sheet =
  'clearLinks' | 'mergeLinks' | 'manageLinks' | 'rasterChain' | 'releaseClip' | 'unlinkGroup'
function LinkDialog({ tab, sheet, dismiss }: { tab: Tab; sheet: Sheet; dismiss: () => void }) {
  const t = useText(),
    tree = new LayerTree(tab.doc.layers)
  const groups = tab.doc.links ?? [],
    selected = groups.find((g) => g.ids.includes(tab.doc.activeLayerId)) ?? groups[0]
  const [id, choose] = useState(selected?.id),
    g = groups.find((g) => g.id === id)
  const [name, rename] = useState(g?.name ?? ''),
    [enabled, toggle] = useState(g?.enabled ?? true)
  const [policy, mode] = useState<Link['policy']>(g?.policy ?? 'transform')
  const [range, area] = useState<ChainRange>('baseBounds'),
    [error, fail] = useState('')
  const state = useWorkspace.getState()
  function select() {
    if (g) state.selectLayers(g.ids, g.reference)
    dismiss()
  }
  async function submit() {
    try {
      if (sheet === 'rasterChain') await bakeChain(tab, range)
      else if (sheet === 'releaseClip') clip(tab, 'releaseClip')
      else if (sheet === 'manageLinks' && g) {
        link(tab, { op: 'updateLink', name, policy, enabled, groupId: g.id })
      } else
        link(tab, { op: sheet === 'clearLinks' || sheet === 'unlinkGroup' ? sheet : 'linkLayers' })
      dismiss()
    } catch (e) {
      fail(errorMessage(e, 'layerError'))
    }
  }
  return (
    <Dialog title={t[sheet]} dismiss={tab.pending ? undefined : dismiss}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="comp-form">
          {sheet === 'manageLinks' && g ? (
            <>
              <label>
                {t.linkGroup}
                <select
                  value={id}
                  onChange={(e) => {
                    const next = groups.find((v) => v.id === e.target.value)!
                    choose(next.id)
                    rename(next.name)
                    mode(next.policy)
                    toggle(next.enabled)
                  }}
                >
                  {groups.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.ids.length}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.linkName}
                <input value={name} maxLength={128} onChange={(e) => rename(e.target.value)} />
              </label>
              <label>
                {t.linkOn}
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => toggle(e.target.checked)}
                />
              </label>
              <label>
                {t.linkGroup}
                <select value={policy} onChange={(e) => mode(e.target.value as Link['policy'])}>
                  <option value="transform">{t.linkPolicy}</option>
                  <option value="move">{t.linkMotion}</option>
                </select>
              </label>
              <div className="link-names">
                {g.ids.map((id) => (
                  <button
                    type="button"
                    key={id}
                    onClick={() => {
                      state.selectLayer(id)
                      dismiss()
                    }}
                  >
                    {tree.get(id).name}
                  </button>
                ))}
              </div>
              <button type="button" onClick={select}>
                {t.selectLinked}
              </button>
            </>
          ) : sheet === 'rasterChain' ? (
            <>
              <p>{t.clipBakeHint}</p>
              <label>
                {t.exportRange}
                <select value={range} onChange={(e) => area(e.target.value as ChainRange)}>
                  {(['baseBounds', 'documentBounds', 'trimBounds'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t[k]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : sheet === 'releaseClip' ? (
            <p>{t.clipShift}</p>
          ) : (
            <>
              <p>{sheet === 'mergeLinks' ? t.mergeLinkHint : t.unlinkHint}</p>
              {groups
                .filter(
                  (g) =>
                    sheet === 'clearLinks' ||
                    (sheet === 'unlinkGroup'
                      ? g === selected
                      : g.ids.some((i) => tab.selected.includes(i))),
                )
                .map((v) => (
                  <div key={v.id}>
                    {v.name} · {v.ids.length}
                  </div>
                ))}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <footer>
          <button type="button" disabled={!!tab.pending} onClick={dismiss}>
            {t.cancel}
          </button>
          <button className="primary" disabled={!!tab.pending}>
            {sheet === 'manageLinks' ? t.updateLink : t[sheet]}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
const views: ClipMode[] = [
  'alphaPreview',
  'originalContent',
  'clippedResult',
  'withBase',
  'fullChain',
  'baseBounds',
]
export function useRelations(tab: Tab | undefined, exportSelected: () => void) {
  const [sheet, open] = useState<Sheet>()
  const tree = tab && new LayerTree(tab.doc.layers),
    active = tree?.get(tab!.doc.activeLayerId),
    ids = tab?.selected ?? []
  const index = linkIndex(tab?.doc.links),
    g = active && index.get(active.id)
  const groups = new Set(ids.flatMap((id) => (index.has(id) ? [index.get(id)!] : [])))
  const chain = active ? new Chains(tree!).chain(active) : []
  const paused = g && tab?.independent?.includes(g.id)
  const menu: MenuItem[] = []
  function add(
    key: TextKey,
    run: () => void,
    blocked: boolean,
    section?: MenuItem['section'],
    checked?: boolean,
    shortcut?: string,
  ) {
    menu.push({ key, run, disabled: !tab || !!tab.pending || blocked, section, checked, shortcut })
  }
  const canLink =
    ids.length > 1 &&
    ids.every((id) => access(tab!, tree!, tree!.get(id)).link) &&
    !(groups.size === 1 && ids.every((id) => index.has(id)))
  add(
    'linkLayers',
    () => (groups.size > 1 ? open('mergeLinks') : attempt(() => link(tab!, { op: 'linkLayers' }))),
    !canLink,
  )
  add('unlinkLayers', () => attempt(() => link(tab!, { op: 'unlinkLayers' })), !groups.size)
  const group = 'relations'
  add(
    'selectLinked',
    () =>
      useWorkspace.getState().selectLayers(
        [...groups].flatMap((g) => g.ids),
        active?.id,
      ),
    !groups.size,
    group,
  )
  add('linkToggle', () => toggleIndependent(tab!, g!.id), !g?.enabled, group, paused)
  add('manageLinks', () => open('manageLinks'), !index.size, group)
  add('unlinkActive', () => attempt(() => link(tab!, { op: 'unlinkActive' })), !g, group)
  add('unlinkGroup', () => open('unlinkGroup'), !g, group)
  add('clearLinks', () => open('clearLinks'), !index.size, group)
  let reason: TextKey = 'badClip'
  let create = false,
    release = false,
    rebase = false
  if (tree && ids.length) {
    try {
      create = editClips(tree, ids, 'createClip') !== tree.layers
    } catch (e) {
      if (e instanceof Error && e.message === 'protectedLayer') reason = 'protectedLayer'
      create = false
    }
    try {
      const after = editClips(tree, ids, 'releaseClip')
      release = after !== tree.layers
      rebase = !!clipImpact(tree.layers, after).changed
    } catch {
      release = false
    }
  }
  const make = () => attempt(() => clip(tab!, 'createClip'))
  const remove = () => (rebase ? open('releaseClip') : attempt(() => clip(tab!, 'releaseClip')))
  add('createClip', make, !create)
  if (!create) menu.at(-1)!.hint = reason
  add('releaseClip', remove, !release)
  const off = chain.length < 2
  add(
    'clipToggle',
    active?.clip ? remove : make,
    active?.clip ? !release : !create,
    group,
    !!active?.clip,
    'Ctrl+Alt+G',
  )
  add('releaseChain', () => attempt(() => clip(tab!, 'releaseChain', [active!.id])), off, group)
  add('selectBase', () => useWorkspace.getState().selectLayer(chain[0]!.id), off, group)
  add(
    'selectChain',
    () =>
      useWorkspace.getState().selectLayers(
        chain.map((l) => l.id),
        active?.id,
      ),
    off,
    group,
  )
  add(
    'selectClips',
    () => useWorkspace.getState().selectLayers(chain.slice(1).map((l) => l.id)),
    off,
    group,
  )
  add(
    'rasterChain',
    () => open('rasterChain'),
    off ||
      chain[0]?.blendMode !== 'normal' ||
      blendingActive(chain[0]?.blending) ||
      !chain.every((l) => tree!.branch(l).every((v) => tree!.allowed(v, 'merge'))),
    group,
  )
  add('exportClip', exportSelected, !active?.clip, group)
  for (const mode of views)
    add(
      mode,
      () => previewChain(tab!, mode),
      off || (!active?.clip && ['originalContent', 'clippedResult', 'withBase'].includes(mode)),
      'clipPreview',
      tab?.clipPreview?.mode === mode,
    )
  add('exitClip', () => previewChain(tab!), !tab?.clipPreview, 'clipPreview')
  return {
    menu,
    dialog:
      sheet && tab ? (
        <LinkDialog key={tab.session} tab={tab} sheet={sheet} dismiss={() => open(undefined)} />
      ) : null,
  }
}
export function LinkSwitch({ tab }: { tab: Tab }) {
  const t = useText(),
    g = linkIndex(tab.doc.links).get(tab.doc.activeLayerId)
  if (!g?.enabled) return null
  const paused = tab.independent?.includes(g.id),
    title = paused ? t.resumeLink : t.independent
  return (
    <button
      disabled={!!tab.pending}
      title={title}
      aria-label={title}
      aria-pressed={!!paused}
      onClick={() => toggleIndependent(tab, g.id)}
    >
      {paused ? <Unlink2 /> : <Link2 />} {g.ids.length}
    </button>
  )
}
export function PreviewExit({ tab }: { tab: Tab }) {
  const t = useText()
  if (!tab.clipPreview) return null
  return (
    <button className="clip-exit" onClick={() => previewChain(tab)}>
      {t[tab.clipPreview.mode]} · {t.exitClip} ×
    </button>
  )
}
export function Relations({ tab, menu }: { tab: Tab; menu: MenuItem[] }) {
  const t = useText(),
    tree = new LayerTree(tab.doc.layers),
    index = linkIndex(tab.doc.links),
    chains = new Chains(tree)
  const active = tree.get(tab.doc.activeLayerId),
    g = index.get(active.id),
    chain = chains.chain(active),
    base = chain[0]!
  const mixed = tab.selected.some((id) => index.get(id) !== g)
  const clipsMixed = tab.selected.some((id) => tree.get(id).clip?.base !== active.clip?.base)
  function button(key: TextKey) {
    const m = menu.find((v) => v.key === key)
    return (
      <button
        key={key}
        title={m?.hint && t[m.hint]}
        disabled={!m || m.disabled || !!tab.pending}
        onClick={() => m?.run?.()}
      >
        {t[key]}
      </button>
    )
  }
  return (
    <details className="relations" open={!!g || chain.length > 1}>
      <summary>{t.relations}</summary>
      <div>
        {t.linkGroup} · {mixed ? t.mixed : g ? g.name + ' (' + g.ids.length + ')' : '—'}
      </div>
      {g && (
        <>
          <div>
            {g.enabled ? t[g.policy === 'move' ? 'linkMotion' : 'linkPolicy'] : t.independent}
          </div>
          <small>{g.ids.map((id) => tree.get(id).name).join(' · ')}</small>
          <LinkSwitch tab={tab} />
          {button('manageLinks')}
          {button('selectLinked')}
        </>
      )}
      {button(mixed || !g ? 'linkLayers' : 'unlinkLayers')}
      <div>
        {t.clippingMask} ·{' '}
        {clipsMixed ? t.mixed : active.clip ? t.clipLayers : chain.length > 1 ? t.clipBase : '—'}
      </div>
      {chain.length > 1 && (
        <>
          <div>
            {t.clipBase} · {base.name}
          </div>
          <small>{base.id}</small>
          <div>
            {t.clipParts} · {chain.indexOf(active)} / {chain.length - 1}
          </div>
          {button('selectBase')}
          {button('selectChain')}
          <select
            aria-label={t.clipPreview}
            value={tab.clipPreview?.mode ?? ''}
            onChange={(e) => previewChain(tab, (e.target.value as ClipMode) || undefined)}
          >
            <option value="">{t.normalView}</option>
            {views.map((k) => (
              <option key={k} value={k} disabled={menu.find((m) => m.key === k)?.disabled}>
                {t[k]}
              </option>
            ))}
          </select>
          <small>{t.clipAlphaInfo}</small>
        </>
      )}
      {button(active.clip ? 'releaseClip' : 'createClip')}
    </details>
  )
}
