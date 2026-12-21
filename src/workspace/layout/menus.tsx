import { fb } from '../../stores/local'
import { tools as fbTools } from '../../engines/local/model'
import { rt } from '../../stores/retouch'
import { tools as rtTools } from '../../engines/retouch/model'
import { group as drawGroup } from '../brush/Group'
import { selectEditorTool } from '../../engines/image/controller'
import { useEffect, useLayoutEffect } from 'react'
import { useText, type TextKey } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import {
  useStudio,
  studio,
  setStudio,
  dialog,
  updateLayout,
  chooseLayout,
  showPanel,
  cycleScreen,
  screenMode,
} from './store'
import { locate, locations, panelIds, presets, sides, type Layout } from './model'
import { fitFrame, relocate } from './docking'
import type { MenuItem } from '../menus/MenuBar'
import { messages } from '../../i18n'

export function spaceName(l: Layout) {
  return l.type === 'custom' ? l.name : messages()[l.preset]
}
export function WorkspacePicker() {
  const t = useText(),
    { active: l, custom } = useStudio((s) => s.data)
  return (
    <select
      className="workspace-picker"
      title={t.workspace}
      aria-label={t.workspace}
      value={l.id}
      onChange={(e) =>
        e.target.value === 'manage' ? dialog('manageWorkspace') : chooseLayout(e.target.value)
      }
    >
      {presets.map((k) => (
        <option key={k} value={k}>
          {t[k]}
        </option>
      ))}
      {custom.map((w) => (
        <option key={w.id} value={w.id}>
          {w.name}
        </option>
      ))}
      <option value="manage">{t.manageWorkspace}…</option>
    </select>
  )
}
export function resetLayout(defaultLayout = false) {
  if (confirm(messages().resetWarning))
    chooseLayout(defaultLayout ? 'essentials' : studio().data.active.id, true)
}
export function workspaceMenus() {
  const {
    data: { active: l },
    hidden,
    sidesHidden,
    mode,
  } = studio()
  const toggle = () => setStudio({ hidden: !hidden })
  const windowItems: MenuItem[] = [
    { key: 'manageWorkspace', run: () => dialog('manageWorkspace') },
    { key: 'resetSpace', run: () => resetLayout() },
    { key: 'defaultSpace', run: () => resetLayout(true) },
    { key: 'toolbarEditor', run: () => dialog('toolbarEditor') },
    { key: 'interfaceSettings', run: () => dialog('interfaceSettings') },
  ]
  for (const p of panelIds) {
    const loc = locate(l, p)
    const visible =
      !!loc &&
      !hidden &&
      useWorkspace.getState().dock &&
      !loc.group.collapsed &&
      loc.group.active === p &&
      (!!loc.floating ||
        (!l.root.docks[loc.side].compact &&
          (!sidesHidden || !['left', 'right'].includes(loc.side))))
    windowItems.push({
      key: p,
      checked: visible,
      divider: p === 'layers',
      run: () => (visible ? updateLayout((l) => relocate(l, p, { kind: 'close' })) : showPanel(p)),
    })
  }
  for (const key of ['tools', 'optionsBar', 'statusBar', 'documentTabs'] as const)
    windowItems.push({
      key,
      divider: key === 'tools',
      checked: l.chrome[key],
      run: () =>
        updateLayout((l) => {
          l.chrome[key] = !l.chrome[key]
        }),
    })
  const collapse = (value: boolean) =>
    updateLayout((l) => {
      for (const side of sides) l.root.docks[side].compact = value
      for (const { group, floating } of locations(l)) group.collapsed = !!floating && value
    })
  windowItems.push(
    { key: hidden ? 'showPanels' : 'hidePanels', shortcut: 'Tab', run: toggle },
    {
      key: 'sidePanels',
      shortcut: 'Shift+Tab',
      run: () => setStudio({ sidesHidden: !sidesHidden }),
    },
    { key: 'collapseAll', run: () => collapse(true) },
    { key: 'expandAll', run: () => collapse(false) },
    {
      key: 'restoreMissing',
      run: () => {
        for (const p of panelIds) if (!locate(studio().data.active, p)) showPanel(p)
      },
    },
    {
      key: 'bringBack',
      run: () =>
        updateLayout((l) => {
          const node = document.querySelector('.studio')!
          for (const f of l.floats)
            f.frame = fitFrame(
              f.frame,
              node.clientWidth,
              node.clientHeight,
              l.appearance.scale / 100,
            )
        }),
    },
    { key: 'workspaceDiagnostics', run: () => dialog('workspaceDiagnostics') },
  )
  const view: MenuItem[] = [{ key: 'screenMode', shortcut: 'F', divider: true, run: cycleScreen }]
  for (const key of ['standard', 'fullUI', 'fullCanvas', 'focusMode'] as const)
    view.push({
      key,
      checked: key === mode,
      run: () => void screenMode(mode === key ? 'standard' : key),
    })
  const tools: MenuItem[] = (['hand', 'zoom', 'move', 'crop', 'brush', 'stamp'] as const).map(
    (key) => ({
      key,
      shortcut:
        key === 'stamp'
          ? 'S'
          : key === 'brush'
            ? 'B'
            : key === 'hand'
              ? 'H'
              : key === 'move'
                ? 'V'
                : key === 'crop'
                  ? 'C'
                  : 'Z',
      run: () => (key === 'brush' ? drawGroup() : selectEditorTool(key)),
    }),
  )
  tools.push(
    { key: 'eyedropper', shortcut: 'I', run: () => selectEditorTool('eyedropper') },
    { key: 'fbBlur', shortcut: 'K', run: () => selectEditorTool(fb().last) },
    {
      key: 'fbCycle',
      shortcut: 'Shift+K',
      run: () => selectEditorTool(fbTools[(fbTools.indexOf(fb().last) + 1) % 3]!),
    },
    { key: 'rtDodge', shortcut: 'O', run: () => selectEditorTool(rt().last) },
    {
      key: 'rtCycle',
      shortcut: 'Shift+O',
      run: () => selectEditorTool(rtTools[(rtTools.indexOf(rt().last) + 1) % 3]!),
    },
    { key: 'healing', shortcut: 'J', run: () => selectEditorTool('healing') },
    {
      key: 'hlCycle',
      shortcut: 'Shift+J',
      run: () =>
        selectEditorTool(
          useWorkspace.getState().tool === 'spotHealing'
            ? 'patchTool'
            : useWorkspace.getState().tool === 'patchTool'
              ? 'healing'
              : 'spotHealing',
        ),
    },
    { key: 'drCycle', shortcut: 'Shift+B', run: () => drawGroup(false, true) },
    { key: 'eraser', shortcut: 'E', run: () => drawGroup(true) },
    { key: 'drRubCycle', shortcut: 'Shift+E', run: () => drawGroup(true, true) },
  )
  return { windowItems, view, tools }
}
export function useInterface() {
  const s = useStudio(),
    l = s.data.active,
    app = l.appearance
  useLayoutEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const scale = (app.scale / 100) * (app.compact ? 0.92 : 1)
      root.dataset.theme = app.theme
      root.dataset.borders = String(app.borders)
      root.dataset.icons = String(app.icons)
      for (const [key, value] of Object.entries({
        '--ui': scale,
        '--type-size': app.font + 'px',
        '--bar-scale': Math.min(scale, innerWidth / 1220),
        '--file-scale': Math.min(scale, innerWidth / 960, innerHeight / 600),
        '--dialog-scale': Math.min(scale, innerWidth / 540, innerHeight / 520),
        '--accent': app.accent,
        '--panel': app.panelColor,
      })) {
        if (value !== undefined) root.style.setProperty(key, value === null ? '' : String(value))
      }
    }
    apply()
    window.addEventListener('resize', apply)
    return () => window.removeEventListener('resize', apply)
  }, [app])
  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement && ['fullUI', 'fullCanvas'].includes(studio().mode))
        setStudio({ mode: 'standard' })
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  return s
}
export function WorkspaceNotice() {
  const t = useText(),
    warning = useStudio((s) => s.warning)
  return warning ? (
    <div className="toast" role="alert">
      <span>{t[warning]}</span>
      <button onClick={() => setStudio({ warning: undefined })}>{t.close}</button>
    </div>
  ) : null
}
export const checkPanel = (l: Layout, key: TextKey) =>
  locations(l).some((v) => v.group.active === key && !v.group.collapsed)
