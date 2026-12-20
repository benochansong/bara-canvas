import { useEffect, useState } from 'react'
import { ImageUp } from 'lucide-react'
import { VERSION, SLOGAN, SUBTITLE } from './identity'
import { useLocale, useText } from '../i18n'
import { useLayerMenus } from '../workspace/panels/layers/actions'
import { current, useWorkspace, displayDoc } from '../stores/workspace'
import type { PresetKey } from '../core/document/presets'
import { useProjects } from '../hooks/useProjects'
import {
  useOperation,
  saveCurrent,
  saveAll,
  openSources,
  closeDocuments,
} from '../services/lifecycle'
import { historyMenus, HistoryDialogs } from '../workspace/panels/history/History'
import { historyDialog, useHistoryUI } from '../stores/history'
import { OperationUI } from '../workspace/dialogs/OperationUI'
import { Preferences, Information, RecoveryCenter, OpenDialog } from '../workspace/dialogs/Library'
import { useKeys } from '../hooks/useKeys'
import { Dialog } from '../components/Dialog'
import { NewDocument, ExportDialog, Rename } from '../workspace/dialogs/DocumentDialogs'
import { MenuBar, type Menus } from '../workspace/menus/MenuBar'
import { Options, Status } from '../workspace/tools/Options'
import { Toolbar } from '../workspace/tools/Toolbar'
import { Canvas } from '../workspace/viewport/Canvas'
import { Tabs } from '../workspace/viewport/Tabs'
import { Dock } from '../workspace/panels/Dock'
import { Monitor } from '../workspace/dialogs/Display'
import { useDisplay, display } from '../stores/display'
import { Start } from '../workspace/viewport/Start'

type Modal =
  | { type: 'newDoc'; preset: PresetKey }
  | {
      type:
        'preferences' | 'about' | 'shortcuts' | 'export' | 'open' | 'recent' | 'info' | 'recovery'
    }
  | { type: 'rename'; id: string }
export function App() {
  const t = useText()
  const { language } = useLocale()
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  const settings = useDisplay()
  const state = useWorkspace()
  const { zoom, dock, tabs } = state
  const tab = current(state)
  const doc = tab?.doc
  const screen = tab && displayDoc(tab)
  const [modal, show] = useState<Modal>()
  const [drag, setDrag] = useState(false)
  const { input, insert, browse, choose } = useProjects(() => show({ type: 'recovery' }))
  const busy = useOperation((s) => s.busy)
  const prompt = useOperation((s) => s.prompt)
  const dismiss = () => show(undefined)
  const create = (preset: PresetKey = 'fullHD') => show({ type: 'newDoc', preset })
  const open = () => show({ type: 'open' })
  const preferences = () => show({ type: 'preferences' })
  const rename = (id: string) => show({ type: 'rename', id })
  const close = (id: string) => void closeDocuments([id])
  const layers = useLayerMenus(tab, rename, () => insert.current?.click(), busy)
  const history = historyMenus(tab),
    historyModal = useHistoryUI((s) => s.request)
  const menus: Menus = {
    file: [
      { key: 'newDoc', run: () => create(), shortcut: 'Ctrl+N' },
      { key: 'openFile', run: open, shortcut: 'Ctrl+O', disabled: busy },
      { key: 'openRecent', run: () => show({ type: 'recent' }), disabled: busy },
      {
        key: 'save',
        run: () => void saveCurrent(),
        disabled: !doc || busy,
        shortcut: 'Ctrl+S',
        divider: true,
      },
      {
        key: 'saveAs',
        run: () => void saveCurrent(true),
        disabled: !doc || busy,
        shortcut: 'Ctrl+Shift+S',
      },
      {
        key: 'saveAll',
        run: () => void saveAll(),
        disabled: !tabs.some((t) => t.doc.dirty) || busy,
      },
      { key: 'export', run: () => show({ type: 'export' }), disabled: !doc },
      { key: 'duplicate', run: () => state.duplicate(t.copy), disabled: !doc, divider: true },
      { key: 'info', run: () => show({ type: 'info' }), disabled: !doc },
      { key: 'close', run: () => doc && close(doc.id), disabled: !doc || busy, divider: true },
      {
        key: 'closeOthers',
        run: () => void closeDocuments(tabs.filter((t) => t !== tab).map((t) => t.doc.id)),
        disabled: tabs.length < 2 || busy,
      },
      {
        key: 'closeAll',
        run: () => void closeDocuments(tabs.map((t) => t.doc.id)),
        disabled: !doc || busy,
      },
    ],
    edit: [...history.edit, { key: 'preferences', run: preferences, divider: true }],
    image: [
      {
        key: 'documentProperties',
        run: () => historyDialog('documentProperties'),
        disabled: !tab || !!tab.pending,
      },
      { key: 'size' },
    ],
    layer: layers.menu,
    select: layers.select,
    filter: [{ key: 'gaussian' }],
    view: [
      {
        key: 'zoomIn',
        run: () => tab && zoom('in'),
        disabled: !doc,
        shortcut: 'Ctrl++',
      },
      {
        key: 'zoomOut',
        run: () => tab && zoom('out'),
        disabled: !doc,
        shortcut: 'Ctrl+-',
      },
      { key: 'fit', run: () => zoom('fit'), disabled: !doc, shortcut: 'Ctrl+0', divider: true },
      { key: 'actual', run: () => zoom('actual'), disabled: !doc, shortcut: 'Ctrl+1' },
      { key: 'reset', run: () => zoom('reset'), disabled: !doc },
      { key: 'centerView', run: () => zoom('centerView'), disabled: !doc },
      {
        key: 'automatic',
        divider: true,
        checked: settings.quality === 'automatic',
        run: () => display({ quality: 'automatic' }),
      },
      {
        key: 'pixelated',
        checked: settings.quality === 'pixelated',
        run: () => display({ quality: 'pixelated' }),
      },
      {
        key: 'smooth',
        checked: settings.quality === 'smooth',
        run: () => display({ quality: 'smooth' }),
      },
      {
        key: 'grid',
        checked: settings.grid !== 'solid',
        run: () => display({ grid: settings.grid === 'solid' ? 'light' : 'solid' }),
      },
      {
        key: 'navigator',
        checked: settings.navigator && dock,
        run: () => {
          display({ navigator: !settings.navigator || !dock })
          useWorkspace.setState({ dock: true })
        },
      },
      {
        key: 'diagnostics',
        checked: settings.diagnostics,
        run: () => display({ diagnostics: !settings.diagnostics }),
        divider: true,
      },
    ],
    window: [
      ...history.window,
      { key: 'panels', checked: dock, run: () => useWorkspace.setState({ dock: !dock }) },
    ],
    help: [
      { key: 'shortcuts', run: () => show({ type: 'shortcuts' }) },
      { key: 'about', run: () => show({ type: 'about' }) },
    ],
  }
  useKeys(
    menus,
    !!modal || !!prompt || !!layers.dialog || !!historyModal || !!tab?.pending,
    tabs.some((t) => t.doc.dirty),
  )
  return (
    <>
      <MenuBar menus={menus} preferences={preferences} />
      <Options />
      <div className="workspace">
        <Toolbar />
        <main
          onDragOver={(e) => {
            e.preventDefault()
            if (!busy && e.dataTransfer.types.includes('Files')) setDrag(true)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
          }}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            if (!busy) void openSources(Array.from(e.dataTransfer.files), !!tab && e.shiftKey)
          }}
        >
          {tab ? (
            <>
              <Tabs create={() => create()} close={close} />
              <div className="stage" style={{ background: settings.background }}>
                <Canvas key={tab.session} session={tab.session} doc={screen!} view={tab.view} />
                {settings.diagnostics && <Monitor tab={tab} />}
              </div>
            </>
          ) : (
            <Start create={create} open={open} browse={browse} />
          )}
          {drag && (
            <div className="overlay">
              <ImageUp />
              {tab ? t.placeDrop : t.drop}
            </div>
          )}
        </main>
        {dock && <Dock menu={layers.menu} screen={screen} />}
      </div>
      <Status />
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept=".bcanvas,image/png,image/jpeg,image/webp"
        onChange={(e) => {
          choose(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <input
        type="file"
        hidden
        multiple
        ref={insert}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void openSources(Array.from(e.target.files ?? []), true)
          e.target.value = ''
        }}
      />
      <OperationUI />
      <HistoryDialogs />
      {layers.dialog}
      {(modal?.type === 'open' || modal?.type === 'recent') && (
        <OpenDialog recent={modal.type === 'recent'} dismiss={dismiss} browse={browse} />
      )}
      {modal?.type === 'recovery' && <RecoveryCenter dismiss={dismiss} />}
      {modal?.type === 'info' && tab && <Information tab={tab} dismiss={dismiss} />}
      {modal?.type === 'newDoc' && <NewDocument preset={modal.preset} dismiss={dismiss} />}
      {modal?.type === 'export' && doc && <ExportDialog doc={doc} dismiss={dismiss} />}
      {modal?.type === 'rename' && doc && <Rename id={modal.id} doc={doc} dismiss={dismiss} />}
      {modal?.type === 'preferences' && (
        <Preferences dismiss={dismiss} manage={() => show({ type: 'recovery' })} />
      )}
      {modal?.type === 'about' && (
        <Dialog title={t.about} dismiss={dismiss}>
          <h3>
            {SUBTITLE} · v{VERSION}
          </h3>
          <p>{SLOGAN}</p>
          <p>{t.noSave}</p>
        </Dialog>
      )}
      {modal?.type === 'shortcuts' && (
        <Dialog title={t.shortcuts} dismiss={dismiss}>
          {Object.values(menus)
            .flat()
            .filter((item) => item.shortcut)
            .map((item) => (
              <div className="setting" key={item.key}>
                {t[item.key]}
                <kbd>{item.shortcut?.replace('Ctrl', 'Ctrl / ⌘')}</kbd>
              </div>
            ))}
          <div className="setting">
            {t.hand}
            <kbd>H</kbd>
          </div>
          <div className="setting">
            {t.zoom}
            <kbd>Z</kbd>
          </div>
          <div className="setting">
            {t.temporary}
            <kbd>Space</kbd>
          </div>
        </Dialog>
      )}
    </>
  )
}
