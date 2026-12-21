import { useState, type ChangeEvent } from 'react'
import { ArrowUp, ArrowDown } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { useText, type TextKey } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import { useDisplay, display } from '../../stores/display'
import type { Menus } from '../menus/MenuBar'
import { studio, useStudio, updateLayout, stats, dialog, commitLayout, setStudio } from './store'
import { panelIds, locations, toolbarDefaults, scales, themes, preset, ensure } from './model'
import { decodeWorkspace, customLayout, removeWorkspace, maxFile, encodeWorkspace } from './storage'
import { spaceName, WorkspacePicker, resetLayout } from './menus'
import { definitions, keyFor, chord, reserved, verifyKeys } from './shortcuts'
import { gesture } from './gesture'

function download(name: string, content: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([content], { type: 'application/json' }))
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
const close = () => dialog()
function FileButton({
  label,
  accept,
  read,
}: {
  label: TextKey
  accept: string
  read: (text: string) => void
}) {
  const t = useText()
  async function select(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      ensure(file.size <= maxFile && file.name.toLowerCase().endsWith(accept))
      const text = await file.text()
      read(text)
    } catch {
      setStudio({ warning: 'invalidWorkspace' })
      close()
    }
  }
  return (
    <button
      onClick={(e) => {
        if (e.target === e.currentTarget) e.currentTarget.querySelector('input')!.click()
      }}
    >
      {t[label]}
      <input hidden type="file" accept={accept} onChange={select} />
    </button>
  )
}
function Manager({ menus }: { menus: Menus }) {
  const { data: c, save } = useStudio(),
    l = c.active,
    t = useText()
  const [name, set] = useState(l.type === 'custom' ? l.name : ''),
    [include, check] = useState(false),
    [error, warn] = useState(false)
  function saveAs(action: 'new' | 'rename' | 'save', value = name) {
    try {
      const next = customLayout(c, value, action)
      commitLayout(next)
      set(next.active.name)
      warn(false)
    } catch {
      warn(true)
    }
  }
  function importFile(text: string) {
    const { layout, keys } = decodeWorkspace(text)
    let name = spaceName(layout),
      n = 1
    while (c.custom.some((l) => l.name.toLowerCase() === name.toLowerCase()))
      name = spaceName(layout).slice(0, 45) + ' ' + ++n
    const next = customLayout(c, name, 'new', layout)
    if (keys && confirm(t.importKeysQuestion)) next.bindings = verifyKeys(keys, definitions(menus))
    commitLayout(next)
    set(name)
  }
  const custom = l.type === 'custom'
  return (
    <>
      <p>{t.spaceHint}</p>
      <div className="setting">
        {t.workspace}
        <WorkspacePicker />
      </div>
      <label>
        {t.spaceName}
        <input
          autoFocus
          maxLength={54}
          value={name}
          onChange={(e) => {
            set(e.target.value)
            warn(false)
          }}
        />
      </label>
      {error && (
        <p className="warning" role="alert">
          {t.workspaceNameError}
        </p>
      )}
      <div className="space-buttons">
        <button className="primary" onClick={() => saveAs('new')}>
          {custom ? t.saveSpaceAs : t.saveNew}
        </button>
        <button disabled={!custom} onClick={() => saveAs('save', l.name)}>
          {t.saveSpace}
        </button>
        <button disabled={!custom} onClick={() => saveAs('rename')}>
          {t.renameSpace}
        </button>
        <button onClick={() => saveAs('new', spaceName(l).slice(0, 44) + ' ' + t.copy)}>
          {t.duplicateSpace}
        </button>
        <button onClick={() => resetLayout()}>{t.resetSpace}</button>
        <button
          disabled={!custom}
          onClick={() => {
            if (confirm(t.removeWarning)) commitLayout(removeWorkspace(c, l.id))
          }}
        >
          {t.deleteSpace}
        </button>
      </div>
      <label className="setting">
        {t.withKeys}
        <input type="checkbox" checked={include} onChange={(e) => check(e.target.checked)} />
      </label>
      <div className="space-buttons">
        <button
          onClick={() =>
            download(
              spaceName(l) + '.bworkspace',
              encodeWorkspace(l, include ? c.bindings : undefined),
            )
          }
        >
          {t.exportSpace}
        </button>
        <FileButton label="importSpace" accept=".bworkspace" read={importFile} />
      </div>
      <footer>
        <small>{t[save]}</small>
        <button onClick={close}>{t.close}</button>
      </footer>
    </>
  )
}
function Appearance() {
  const t = useText(),
    a = studio().data.active.appearance
  const [v, set] = useState(a),
    [background, surround] = useState(useDisplay.getState().background)
  return (
    <>
      <label className="setting">
        {t.uiScale}
        <select value={v.scale} onChange={(e) => set({ ...v, scale: +e.target.value })}>
          {scales.map((x) => (
            <option value={x} key={x}>
              {x}%
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        {t.theme}
        <select
          value={v.theme}
          onChange={(e) => set({ ...v, theme: e.target.value as typeof v.theme, panelColor: null })}
        >
          {themes.map((x) => (
            <option value={x} key={x}>
              {t[x]}
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        {t.fontSize}
        <select value={v.font} onChange={(e) => set({ ...v, font: +e.target.value })}>
          {[11, 12, 13, 14, 15, 16].map((x) => (
            <option value={x} key={x}>
              {x} px
            </option>
          ))}
        </select>
      </label>
      <label className="setting">
        {t.workspaceColor}
        <input type="color" value={background} onChange={(e) => surround(e.target.value)} />
      </label>
      {(['accent', 'panelColor'] as const).map((k) => (
        <label className="setting" key={k}>
          {t[k]}
          <input
            type="color"
            value={v[k] ?? '#1c1f26'}
            onChange={(e) => set({ ...v, [k]: e.target.value })}
          />
        </label>
      ))}
      {(['compact', 'icons', 'borders'] as const).map((k) => (
        <label className="setting" key={k}>
          {t[k]}
          <input
            type="checkbox"
            checked={v[k]}
            onChange={(e) => set({ ...v, [k]: e.target.checked })}
          />
        </label>
      ))}
      <footer>
        <button
          onClick={() => {
            set(preset().appearance)
            surround('#2c2c2c')
          }}
        >
          {t.defaultsUI}
        </button>
        <button onClick={close}>{t.cancel}</button>
        <button
          className="primary"
          onClick={() => {
            display({ background })
            updateLayout((l) => {
              l.appearance = v
            })
            close()
          }}
        >
          {t.applyHistory}
        </button>
      </footer>
    </>
  )
}
function ToolEditor() {
  const t = useText(),
    l = studio().data.active
  const [tools, set] = useState(l.toolbar),
    [columns, pick] = useState(l.columns)
  function shift(i: number, n: number) {
    const list = [...tools]
    list.splice(i + n, 0, ...list.splice(i, 1))
    set(list)
  }
  return (
    <>
      <select
        aria-label={t.tools}
        value={columns}
        onChange={(e) => pick(e.target.value as typeof columns)}
      >
        {(['single', 'double', 'compact'] as const).map((k) => (
          <option key={k} value={k}>
            {t[k]}
          </option>
        ))}
      </select>
      <div className="tool-editor">
        {tools.map((v, i) => (
          <div className="setting" key={v.id}>
            <input
              type="checkbox"
              aria-label={t[v.id]}
              checked={v.visible}
              onChange={() =>
                set(tools.map((item) => (item === v ? { ...v, visible: !v.visible } : item)))
              }
            />
            <span>
              {t[v.id]}{' '}
              {![
                'hand',
                'zoom',
                'move',
                'crop',
                'brush',
                'stamp',
                'healing',
                'dodge',
                'eraser',
                'object',
                'lasso',
                'marquee',
              ].includes(v.id) && <small> · {t.planned}</small>}
            </span>
            <button
              aria-pressed={v.breakBefore}
              onClick={() =>
                set(
                  tools.map((item) => (item === v ? { ...v, breakBefore: !v.breakBefore } : item)),
                )
              }
            >
              {t.toolBreak}
            </button>
            <button
              title={t.moveUp}
              aria-label={t.moveUp}
              disabled={!i}
              onClick={() => shift(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              title={t.moveDown}
              aria-label={t.moveDown}
              disabled={i === tools.length - 1}
              onClick={() => shift(i, 1)}
            >
              <ArrowDown />
            </button>
          </div>
        ))}
      </div>
      <footer>
        <button
          onClick={() => {
            set(toolbarDefaults())
            pick('single')
          }}
        >
          {t.defaultsUI}
        </button>
        <button onClick={close}>{t.cancel}</button>
        <button
          className="primary"
          disabled={!tools.some((x) => x.visible && ['hand', 'zoom'].includes(x.id))}
          onClick={() => {
            updateLayout((l) => {
              l.columns = columns
              l.toolbar = tools
            })
            close()
          }}
        >
          {t.applyHistory}
        </button>
      </footer>
    </>
  )
}
function ShortcutEditor({ menus }: { menus: Menus }) {
  const t = useText(),
    defs = definitions(menus)
  const [keys, set] = useState(studio().data.bindings),
    [search, query] = useState(''),
    [cat, filter] = useState('')
  const [id, choose] = useState('undo'),
    [value, record] = useState('')
  const match = defs.find((d) => d.id === id)!
  const conflict = value && defs.find((d) => d.id !== id && keyFor(d, keys) === value)
  const blocked = reserved(value)
  function change(k: string) {
    const next = { ...keys, [id]: k }
    if (conflict && k) next[conflict.id] = ''
    set(next)
    record('')
  }
  function apply() {
    try {
      const input = value ? { ...keys, [id]: value } : keys
      commitLayout({ ...studio().data, bindings: verifyKeys(input, defs) })
      close()
    } catch {
      record('Reserved')
    }
  }
  return (
    <>
      <p>{t.keyHint}</p>
      <div className="setting">
        <select aria-label={t.allKeys} value={cat} onChange={(e) => filter(e.target.value)}>
          <option value="">{t.allKeys}</option>
          {Array.from(new Set(defs.map((d) => d.category))).map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <input
          type="search"
          aria-label={t.keySearch}
          placeholder={t.keySearch}
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      </div>
      <div className="key-list">
        {defs
          .filter(
            (d) =>
              (!cat || cat === d.category) && t[d.key].toLowerCase().includes(search.toLowerCase()),
          )
          .map((d) => (
            <button
              key={d.id}
              aria-pressed={id === d.id}
              onClick={() => {
                choose(d.id)
                record('')
              }}
            >
              <span>{t[d.key]}</span>
              <kbd>{keyFor(d, keys)}</kbd>
            </button>
          ))}
      </div>
      <div className="setting">
        <strong>{t[match.key]}</strong>
        <small>
          {t.keyDefault} · {match.defaultKey || '—'}
        </small>
      </div>
      <div className="setting">
        <input
          readOnly
          aria-label={t.keyCurrent}
          value={value || keyFor(match, keys)}
          onKeyDown={(e) => {
            if (
              e.key === 'Escape' ||
              e.key === 'Tab' ||
              e.nativeEvent.isComposing ||
              ['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)
            )
              return
            const k = chord(e.nativeEvent)
            if (!reserved(k)) e.preventDefault()
            e.stopPropagation()
            record(k)
          }}
        />
        <button onClick={() => change('')}>{t.clearKey}</button>
      </div>
      {blocked ? (
        <p role="alert">{t.reservedKey}</p>
      ) : conflict ? (
        <div className="setting">
          <span role="alert">
            {t.keyConflict} · {t[conflict.key]}
          </span>
          <button onClick={() => change(value)}>{t.reassign}</button>
          <button onClick={() => record('')}>{t.keepKey}</button>
        </div>
      ) : null}
      <div className="setting">
        <button
          onClick={() => download('Bara.shortcuts.json', JSON.stringify({ version: 1, keys }))}
        >
          {t.exportKeys}
        </button>
        <FileButton
          label="importKeys"
          accept=".json"
          read={(s) => {
            const input = JSON.parse(s)
            ensure(input.version === 1)
            set(verifyKeys(input.keys, defs))
            record('')
          }}
        />
      </div>
      <footer>
        <button
          onClick={() => {
            set({})
            record('')
          }}
        >
          {t.defaultsUI}
        </button>
        <button onClick={close}>{t.cancel}</button>
        <button className="primary" disabled={!!conflict || blocked} onClick={apply}>
          {t.applyHistory}
        </button>
      </footer>
    </>
  )
}
function Diagnostics() {
  const {
      data: { active: l },
      save,
    } = useStudio(),
    t = useText()
  const list = locations(l),
    size = useWorkspace((s) => s.area),
    visible = document.querySelectorAll('.pane-body').length,
    floating = l.floats.reduce((n, f) => n + f.group.tabs.length, 0),
    count = list.reduce((n, g) => n + g.group.tabs.length, 0)
  const rows = [
    [t.workspace, spaceName(l)],
    ['Schema', l.schemaVersion],
    [
      t.nodeCount,
      6 +
        list.length * 2 -
        l.floats.length -
        Object.values(l.root.docks).filter((r) => r.child).length,
    ],
    [t.registered, panelIds.length],
    [t.visiblePanels, visible],
    [t.hiddenPanels, panelIds.length - visible],
    [t.floating, floating],
    [t.docked, count - floating],
    [t.tabGroups, list.length],
    [t.viewportSize, size.width + ' × ' + size.height],
    [t.windowSize, innerWidth + ' × ' + innerHeight],
    [t.uiScale, l.appearance.scale + '%'],
    ['DPR', devicePixelRatio],
    [t.lastSolve, stats.lastSolve.toFixed(3) + ' ms'],
    [t.writes, stats.writes + ' · ' + t[save]],
    [t.renders, stats.renders],
    [t.listeners, stats.listeners],
    [t.dragState, gesture === 'drag' ? t.sessionActive : t.sessionIdle],
    [t.resizeState, gesture === 'resize' ? t.sessionActive : t.sessionIdle],
  ]
  return (
    <div className="history-metrics">
      {rows.map(([key, val]) => (
        <div key={key} className="setting">
          <span>{key}</span>
          <code>{val}</code>
        </div>
      ))}
    </div>
  )
}
export function WorkspaceDialogs({ menus }: { menus: Menus }) {
  const { data, modal } = useStudio(),
    t = useText()
  if (!modal) return null
  return (
    <Dialog title={t[modal]} dismiss={close}>
      {modal === 'manageWorkspace' ? (
        <Manager key={data.active.id} menus={menus} />
      ) : modal === 'interfaceSettings' ? (
        <Appearance />
      ) : modal === 'toolbarEditor' ? (
        <ToolEditor />
      ) : modal === 'shortcutEditor' ? (
        <ShortcutEditor menus={menus} />
      ) : (
        <Diagnostics />
      )}
    </Dialog>
  )
}
