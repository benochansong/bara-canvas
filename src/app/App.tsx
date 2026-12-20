import { useEffect, useRef, useState } from 'react'
import { X, ImageUp } from 'lucide-react'
import { VERSION, SLOGAN, SUBTITLE } from './identity'
import { messages, useLocale, useText } from '../i18n'
import { current, useWorkspace } from '../stores/workspace'
import type { PresetKey } from '../core/document/presets'
import { estimatedMiB } from '../core/document/model'
import { loadImage, sideLimit } from '../engines/file/images'
import { useKeys } from '../hooks/useKeys'
import { Language } from '../components/Language'
import { Dialog } from '../components/Dialog'
import { NewDocument, ExportDialog, Rename } from '../workspace/dialogs/DocumentDialogs'
import { MenuBar, type Menus } from '../workspace/menus/MenuBar'
import { Options, Status } from '../workspace/tools/Options'
import { Toolbar } from '../workspace/tools/Toolbar'
import { Canvas } from '../workspace/viewport/Canvas'
import { Tabs } from '../workspace/viewport/Tabs'
import { Dock } from '../workspace/panels/Dock'
import { Start } from '../workspace/viewport/Start'

type Modal =
  | { type: 'newDoc'; preset: PresetKey }
  | { type: 'preferences' | 'about' | 'shortcuts' | 'export' }
  | { type: 'rename' | 'close'; id: string }
export function App() {
  const t = useText()
  const { language } = useLocale()
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  const state = useWorkspace()
  const { add, zoom, history, dock, tabs } = state
  const tab = current(state)
  const doc = tab?.doc
  const active = doc?.layers.find((l) => l.id === doc.activeLayerId)
  const [modal, show] = useState<Modal>()
  const [drag, setDrag] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const dismiss = () => show(undefined)
  const create = (preset: PresetKey = 'fullHD') => show({ type: 'newDoc', preset })
  const open = () => input.current?.click()
  const preferences = () => show({ type: 'preferences' })
  const rename = (id: string) => show({ type: 'rename', id })
  const close = (id: string) => {
    if (tabs.find((tab) => tab.doc.id === id)?.doc.dirty) show({ type: 'close', id })
    else state.close(id)
  }
  async function importFiles(files: File[]) {
    setLoading(true)
    for (const file of files) {
      const text = messages()
      try {
        const opened = await loadImage(
          file,
          (s) => estimatedMiB(s) < 128 || confirm(text.memory + ' ' + estimatedMiB(s) + ' MiB'),
        )
        if (opened) add(opened)
      } catch (error) {
        const key = error instanceof Error ? error.message : ''
        const detail =
          key === 'invalidSize'
            ? text.invalidSize + ' ' + sideLimit()
            : key === 'unsupported'
              ? text.unsupported
              : text.decodeError
        setErrors((list) => [...list, file.name + ' — ' + detail])
      }
    }
    setLoading(false)
  }
  const menus: Menus = {
    file: [
      { key: 'newDoc', run: () => create(), shortcut: 'Ctrl+N' },
      { key: 'open', run: open, shortcut: 'Ctrl+O' },
      { key: 'save', divider: true },
      { key: 'export', run: () => show({ type: 'export' }), disabled: !doc },
      { key: 'close', run: () => doc && close(doc.id), disabled: !doc, divider: true },
    ],
    edit: [
      { key: 'undo', run: () => history('undo'), disabled: !tab?.past.length, shortcut: 'Ctrl+Z' },
      {
        key: 'redo',
        run: () => history('redo'),
        disabled: !tab?.future.length,
        shortcut: 'Ctrl+Shift+Z',
      },
      { key: 'preferences', run: preferences, divider: true },
    ],
    image: [{ key: 'size' }],
    layer: [
      { key: 'newLayer' },
      { key: 'rename', run: () => active && rename(active.id), disabled: !active },
      {
        key: active && !active.visible ? 'show' : 'hide',
        run: () => active && state.edit(active.id, !active.visible),
        disabled: !active,
      },
    ],
    select: [{ key: 'all' }],
    filter: [{ key: 'gaussian' }],
    view: [
      {
        key: 'zoomIn',
        run: () => tab && zoom(tab.view.zoom * 1.25),
        disabled: !doc,
        shortcut: 'Ctrl++',
      },
      {
        key: 'zoomOut',
        run: () => tab && zoom(tab.view.zoom / 1.25),
        disabled: !doc,
        shortcut: 'Ctrl+-',
      },
      { key: 'fit', run: () => zoom('fit'), disabled: !doc, shortcut: 'Ctrl+0', divider: true },
      { key: 'actual', run: () => zoom('actual'), disabled: !doc, shortcut: 'Ctrl+1' },
    ],
    window: [{ key: 'panels', checked: dock, run: () => useWorkspace.setState({ dock: !dock }) }],
    help: [
      { key: 'shortcuts', run: () => show({ type: 'shortcuts' }) },
      { key: 'about', run: () => show({ type: 'about' }) },
    ],
  }
  useKeys(
    menus,
    !!modal || loading,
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
            if (!loading && e.dataTransfer.types.includes('Files')) setDrag(true)
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
          }}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            if (!loading) void importFiles(Array.from(e.dataTransfer.files))
          }}
        >
          {tab ? (
            <>
              <Tabs create={() => create()} close={close} />
              <div className="stage">
                <Canvas key={tab.doc.id} doc={tab.doc} view={tab.view} />
              </div>
            </>
          ) : (
            <Start create={create} open={open} />
          )}
          {(loading || drag) && (
            <div className="overlay">
              <ImageUp />
              {loading ? t.loading : t.drop}
            </div>
          )}
        </main>
        {dock && <Dock rename={rename} />}
      </div>
      <Status />
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          void importFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {modal?.type === 'newDoc' && <NewDocument preset={modal.preset} dismiss={dismiss} />}
      {modal?.type === 'export' && doc && <ExportDialog doc={doc} dismiss={dismiss} />}
      {modal?.type === 'rename' && doc && <Rename id={modal.id} doc={doc} dismiss={dismiss} />}
      {modal?.type === 'preferences' && (
        <Dialog title={t.preferences} dismiss={dismiss}>
          <div className="setting">
            {t.language}
            <Language />
          </div>
        </Dialog>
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
      {modal?.type === 'close' && (
        <Dialog title={t.close} dismiss={dismiss}>
          <h3>{tabs.find((tab) => tab.doc.id === modal.id)?.doc.name}</h3>
          <p>{t.lose}</p>
          <p>{t.noSave}</p>
          <footer>
            <button onClick={dismiss}>{t.cancel}</button>
            <button
              className="danger"
              onClick={() => {
                state.close(modal.id)
                dismiss()
              }}
            >
              {t.discard}
            </button>
          </footer>
        </Dialog>
      )}
      {!!errors.length && (
        <div className="toast" role="alert">
          <div>
            {errors.map((message, i) => (
              <p key={i}>{message}</p>
            ))}
          </div>
          <button aria-label={t.close} onClick={() => setErrors([])}>
            <X />
          </button>
        </div>
      )}
    </>
  )
}
