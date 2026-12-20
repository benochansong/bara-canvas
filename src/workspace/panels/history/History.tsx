import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Camera,
  Settings,
  History,
  Save,
  Undo2,
  Redo2,
  Trash2,
  ChevronsLeft,
  ChevronsRight,
  PenLine,
  Copy,
  FilePlus2,
  RotateCcw,
  Ellipsis,
  Layers,
  SlidersHorizontal,
} from 'lucide-react'
import { Dialog } from '../../../components/Dialog'
import { useText, messages, useLocale, type TextKey } from '../../../i18n'
import { current, useWorkspace, type Tab } from '../../../stores/workspace'
import { historyDialog, useHistoryUI, useHistoryPrefs } from '../../../stores/history'
import { entries, cleared, type Cleanup } from '../../../core/history/timeline'
import { nextName, type Snapshot } from '../../../core/history/snapshots'
import { documentEdit } from '../../../core/commands/layers'
import { usage } from '../../../core/history/memory'
import { navigate, capture, newFromSnapshot, restore, openHistory } from '../../../services/history'
import { notice } from '../../../services/lifecycle'
import { Canvas } from '../../viewport/Canvas'
import { releaseRenderSession } from '../../../engines/render/engine'
import { HistorySettings, Diagnostics, formatBytes } from './Settings'
import type { MenuItem } from '../../menus/MenuBar'
import './history.css'

function safe(work: () => unknown) {
  try {
    const result = work()
    if (result instanceof Promise) void result.catch(() => notice(messages().historyError))
  } catch {
    notice(messages().historyError)
  }
}
export function historyMenus(tab?: Tab) {
  const t = messages(),
    ko = useLocale.getState().language === 'ko'
  const step = (direction: 'undo' | 'redo', key: TextKey, shortcut?: string): MenuItem => {
    const last = (direction === 'undo' ? tab?.past : tab?.future)?.at(-1)
    const text = last && t[last.command.labelKey]
    return {
      key,
      shortcut,
      title: !text || !shortcut ? t[key] : ko ? text + ' ' + t[key] : t[key] + ' ' + text,
      disabled: !last || !!tab?.pending,
      run: () => safe(() => useWorkspace.getState().history(direction)),
    }
  }
  const edit: MenuItem[] = [
    step('undo', 'undo', 'Ctrl+Z'),
    step('redo', 'redo', 'Ctrl+Shift+Z'),
    step('undo', 'stepBack'),
    step('redo', 'stepForward'),
    {
      key: 'takeSnapshot',
      divider: true,
      disabled: !tab || !!tab.pending,
      run: () => historyDialog('takeSnapshot'),
    },
    {
      key: 'restoreSnapshot',
      disabled: !tab?.snapshots.length || !!tab.pending,
      run: () => historyDialog('restoreSnapshot'),
    },
    {
      key: 'clearHistory',
      disabled: !tab || !!tab.pending || !(tab.past.length + tab.future.length),
      run: () => historyDialog('clearHistory'),
    },
    { key: 'historySettings', run: () => historyDialog('historySettings') },
  ]
  const window: MenuItem[] = [
    { key: 'history', run: openHistory },
    { key: 'historyDiagnostics', disabled: !tab, run: () => historyDialog('historyDiagnostics') },
  ]
  return { edit, window }
}
function Preview({ snapshot, size }: { snapshot: Snapshot; size: number }) {
  const session = 'snapshot-' + snapshot.id
  useEffect(() => () => releaseRenderSession(session), [session])
  return (
    <span className="thumbnail" style={{ width: size, height: size }}>
      <Canvas session={session} doc={snapshot.doc} navigatorView={undefined} />
    </span>
  )
}
function SnapshotRow({ snapshot: s, tab }: { snapshot: Snapshot; tab: Tab }) {
  const t = useText(),
    size = useHistoryPrefs((p) => p.thumb)
  const actions = [
    ['restoreSnapshot', RotateCcw, () => restore(tab, s)],
    ['renameSnapshot', PenLine, () => historyDialog('renameSnapshot', s.id)],
    ['copySnapshot', Copy, () => capture(tab, nextName(tab), s)],
    ['fromSnapshot', FilePlus2, () => newFromSnapshot(s)],
    ['deleteSnapshot', Trash2, () => historyDialog('deleteSnapshot', s.id)],
  ] as const
  return (
    <div className="snapshot-row">
      <Preview snapshot={s} size={size} />
      <div>
        <strong title={s.name}>{s.name}</strong>
        <div>
          {new Date(s.createdAt).toLocaleTimeString()} · {s.doc.width} × {s.doc.height}
        </div>
        <div>
          {actions.map(([key, Icon, action]) => (
            <button
              key={key}
              aria-label={t[key]}
              disabled={!!tab.pending}
              title={t[key]}
              onClick={() => safe(action)}
            >
              <Icon />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
export function HistoryPanel({ tab }: { tab: Tab }) {
  const t = useText(),
    prefs = useHistoryPrefs(),
    list = entries(tab),
    cursor = tab.past.length
  const [menu, toggle] = useState(false)
  const ref = useRef<HTMLDivElement>(null),
    follow = useRef(true)
  const [point, focus] = useState(cursor)
  useLayoutEffect(() => {
    focus(cursor)
    const element = ref.current
    if (element && follow.current) element.children[cursor]?.scrollIntoView({ block: 'nearest' })
  }, [tab.stateId, cursor])
  const go = (index: number) => safe(() => navigate(tab, index))
  const actions = [
    ['historyStart', ChevronsLeft, () => go(0), cursor === 0],
    ['undo', Undo2, () => go(cursor - 1), cursor === 0],
    ['redo', Redo2, () => go(cursor + 1), cursor === list.length],
    ['historyEnd', ChevronsRight, () => go(list.length), cursor === list.length],
    ['takeSnapshot', Camera, () => historyDialog('takeSnapshot'), false],
    ['clearHistory', Trash2, () => historyDialog('clearHistory'), !list.length],
    ['historySettings', Settings, () => historyDialog('historySettings'), false],
  ] as const
  return (
    <div className="history-panel">
      <div className="history-header">
        <span>
          {t.snapshots} · {tab.snapshots.length}
        </span>
        <button
          aria-label={t.takeSnapshot}
          title={t.takeSnapshot}
          disabled={!!tab.pending}
          onClick={() => historyDialog('takeSnapshot')}
        >
          <Camera />
        </button>
        <button
          title={t.historyMenu}
          aria-label={t.historyMenu}
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          <Ellipsis />
        </button>
        {menu && (
          <div
            className="dropdown"
            onKeyDown={(e) => {
              if (e.key === 'Escape') toggle(false)
            }}
          >
            {(
              [
                'clearRedo',
                'clearSnapshots',
                'purge',
                'historyDiagnostics',
                'historySettings',
              ] as const
            ).map((k) => (
              <button
                key={k}
                disabled={!!tab.pending}
                onClick={() => {
                  toggle(false)
                  historyDialog(k)
                }}
              >
                {t[k]}
              </button>
            ))}
          </div>
        )}
      </div>
      {tab.snapshots.length > 0 && (
        <div className="snapshots">
          {tab.snapshots.map((s) => (
            <SnapshotRow key={s.id} snapshot={s} tab={tab} />
          ))}
        </div>
      )}
      <div
        className="history-list"
        ref={ref}
        role="listbox"
        aria-label={t.historyEntries}
        tabIndex={0}
        aria-activedescendant={'entry-' + point}
        onScroll={(e) => {
          const n = e.currentTarget
          follow.current = n.scrollHeight - n.clientHeight - n.scrollTop < 24
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            go(point)
            return
          }
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(e.key)) return
          e.preventDefault()
          const next =
            e.key === 'Escape'
              ? cursor
              : e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? list.length
                  : Math.max(0, Math.min(list.length, point + (e.key === 'ArrowDown' ? 1 : -1)))
          focus(next)
          ref.current?.children[next]?.scrollIntoView({ block: 'nearest' })
        }}
      >
        {[undefined, ...list].map((step, index) => {
          const id = step?.afterId ?? tab.baseId,
            c = step?.command
          const Icon = !c ? History : c.regions.length ? Layers : SlidersHorizontal
          const label = c
            ? t[c.labelKey]
            : tab.baseId === tab.initialId
              ? t.initialState
              : t.baseState
          return (
            <button
              role="option"
              id={'entry-' + index}
              aria-selected={index === cursor}
              key={id}
              tabIndex={-1}
              disabled={!!tab.pending}
              className={(index > cursor ? 'future ' : '') + (point === index ? 'point' : '')}
              onClick={() => {
                ref.current?.focus()
                focus(index)
                go(index)
              }}
              title={label + (c ? ' · ' + c.params.name : '')}
            >
              <Icon />
              <span>
                {label}
                {c && (
                  <small>
                    {c.params.name}
                    {prefs.timestamps ? ' · ' + new Date(c.createdAt).toLocaleTimeString() : ''}
                  </small>
                )}
              </span>
              {prefs.marker && id === tab.savedId && <Save aria-label={t.saved} />}
            </button>
          )
        })}
      </div>
      {prefs.memory && (
        <div className="history-budget" title={t.memoryUsage}>
          {cursor} / {list.length} · {formatBytes(usage(tab).bytes)} / {prefs.budget} MiB
        </div>
      )}
      {tab.overBudget && <p className="history-warning">{t.overBudget}</p>}
      {tab.pending && <span role="status">{t.historyBusy}</span>}
      <div className="history-tools">
        {actions.map(([k, Icon, action, disabled]) => (
          <button
            key={k}
            aria-label={t[k]}
            title={t[k]}
            disabled={disabled || !!tab.pending}
            onClick={action}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  )
}

function CleanupSheet({ tab, kind, id }: { tab: Tab; kind: Cleanup; id?: string }) {
  const t = useText(),
    next = cleared(tab, kind, id)
  const count = tab.past.length + tab.future.length - next.past.length - next.future.length
  const freed = Math.max(0, usage(tab).bytes - usage(next).bytes)
  return (
    <>
      <p>{t.clearWarning}</p>
      {[
        [t.historyEntries, count],
        [t.estimateFree, formatBytes(freed)],
        [t.snapshotsLeft, next.snapshots.length],
      ].map(([k, v]) => (
        <div className="setting" key={k}>
          <span>{k}</span>
          <strong>{v}</strong>
        </div>
      ))}
      <footer>
        <button onClick={() => historyDialog()}>{t.cancel}</button>
        <button
          className="danger"
          disabled={!!tab.pending}
          onClick={() => {
            useWorkspace.getState().maintain(tab.session, (t) => cleared(t, kind, id))
            historyDialog()
          }}
        >
          {t[kind]}
        </button>
      </footer>
    </>
  )
}
export function HistoryDialogs() {
  const { request, target } = useHistoryUI()
  const tab = useWorkspace(current),
    t = useText(),
    prefs = useHistoryPrefs()
  const close = () => historyDialog()
  if (request === 'historySettings')
    return (
      <Dialog title={t.historySettings} dismiss={close}>
        <HistorySettings dismiss={close} />
      </Dialog>
    )
  if (!tab) return null
  if (!request)
    return prefs.diagnostics ? (
      <details className="history-debug">
        <summary>{t.historyDiagnostics}</summary>
        <Diagnostics tab={tab} />
      </details>
    ) : null
  const s = tab.snapshots.find((s) => s.id === target) ?? tab.snapshots.at(-1)
  return (
    <Dialog title={t[request]} dismiss={close}>
      {request === 'historyDiagnostics' ? (
        <Diagnostics tab={tab} />
      ) : request === 'takeSnapshot' ||
        request === 'renameSnapshot' ||
        request === 'restoreSnapshot' ||
        request === 'documentProperties' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            const name = String(data.get('name') ?? '').trim()
            if (request !== 'restoreSnapshot' && !name) return
            safe(() => {
              const state = useWorkspace.getState()
              if (request === 'takeSnapshot') {
                capture(tab, name)
                openHistory()
              }
              if (request === 'restoreSnapshot')
                restore(
                  tab,
                  tab.snapshots.find((s) => s.id === data.get('snapshot'))!,
                )
              if (request === 'renameSnapshot')
                state.maintain(tab.session, (t) => ({
                  ...t,
                  snapshots: t.snapshots.map((item) =>
                    item.id === s?.id ? { ...item, name } : item,
                  ),
                }))
              if (request === 'documentProperties') {
                const cmd = documentEdit(tab, name, Number(data.get('resolution')))
                if (cmd) state.record(tab.session, cmd)
              }
              close()
            })
          }}
        >
          {request !== 'documentProperties' && <p>{t.sessionOnly}</p>}
          {request === 'restoreSnapshot' ? (
            <label>
              {t.snapshots}
              <select name="snapshot" defaultValue={s?.id}>
                {tab.snapshots.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              {request === 'documentProperties' ? t.name : t.snapshotName}
              <input
                autoFocus
                required
                maxLength={request === 'documentProperties' ? 255 : 128}
                name="name"
                defaultValue={
                  request === 'documentProperties'
                    ? tab.doc.name
                    : request === 'renameSnapshot'
                      ? s?.name
                      : nextName(tab)
                }
                onFocus={(e) => e.target.select()}
              />
            </label>
          )}
          {request === 'documentProperties' && (
            <label>
              {t.resolution} (PPI)
              <input
                type="number"
                name="resolution"
                required
                min={1}
                max={100000}
                step="any"
                defaultValue={tab.doc.resolution}
              />
            </label>
          )}
          <footer>
            <button type="button" onClick={close}>
              {t.cancel}
            </button>
            <button className="primary" disabled={!!tab.pending}>
              {request === 'documentProperties' ? t.applyHistory : t[request]}
            </button>
          </footer>
        </form>
      ) : (
        <CleanupSheet tab={tab} kind={request} id={target} />
      )}
    </Dialog>
  )
}
