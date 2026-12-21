import { maskActive } from '../../stores/brush'
import { useState } from 'react'
import { useText } from '../../i18n'
import { type Tab, useWorkspace } from '../../stores/workspace'
import { Dialog } from '../../components/Dialog'
import type { MenuItem } from '../menus/MenuBar'
import {
  copy,
  paste,
  repeat,
  cursor,
  duplicate,
  pastes,
  type Fit,
  type Paste,
  type CopyMode,
} from '../../services/clipboard'
import { incoming, readSystem, useClipboard, type Incoming } from '../../services/clipHistory'
import { fragment, type Fragment } from '../../engines/clipboard/transfer'
import { type ArrayType } from '../../engines/clipboard/arrays'
import { notice, errorMessage } from '../../services/lifecycle'
import { ArrayEditor } from './ArrayEditor'
import { History, Toggle, Select } from './Controls'
import './clipboard.css'
type Sheet =
  | { kind: 'history'; op: Paste }
  | { kind: 'array'; mode: ArrayType; part: Fragment; tab: Tab }
  | { kind: 'paste'; op: Paste; input: Incoming }
  | { kind: 'clipChoose' | 'duplicateOptions'; tab: Tab }
function Duplicate({
  tab,
  run,
}: {
  tab: Tab
  run: (name: string, m: boolean, s: boolean, d: boolean) => void
}) {
  const t = useText(),
    [name, rename] = useState(tab.doc.name.slice(0, 230) + ' ' + t.copy),
    [m, merge] = useState(false),
    [s, smart] = useState(true),
    [d, settings] = useState(true)
  return (
    <>
      <label>
        {t.name}
        <input value={name} maxLength={255} onChange={(e) => rename(e.target.value)} />
      </label>
      <Toggle label={t.duplicateMerged} value={m} set={merge} />
      {!m && <Toggle label={t.duplicateKeep} value={s} set={smart} />}
      <Toggle label={t.duplicateSettings} value={d} set={settings} />
      <footer>
        <button
          className="primary"
          disabled={!name.trim()}
          onClick={() => run(name.trim(), m, s, d)}
        >
          {t.duplicate}
        </button>
      </footer>
    </>
  )
}
export function useClip(tab: Tab | undefined, busy: boolean, style: MenuItem[]) {
  const t = useText(),
    [sheet, show] = useState<Sheet>(),
    [working, set] = useState(false)
  const [include, area] = useState(true)
  const record = useClipboard((s) => s.entries[0]),
    off = busy || working || !!tab?.pending,
    none = off || !tab?.selected.length,
    mask = !!tab?.selectionMask
  const close = () => show(undefined)
  async function job(run: () => Promise<unknown> | unknown) {
    if (off) return
    set(true)
    try {
      await run()
    } catch (e) {
      notice(errorMessage(e, 'layerError'))
    } finally {
      set(false)
    }
  }
  function choose(op: Paste, input?: Incoming) {
    if (!input) {
      if (record) show({ kind: 'history', op })
      else notice(t.pasteNoImage)
      return
    }
    const part = input.entry?.part,
      b = part?.box
    if (
      op === 'pasteMatch' ||
      op === 'pasteObject' ||
      (op === 'pasteDocument' && part) ||
      (op === 'pasteAt' &&
        tab &&
        b &&
        part &&
        (part.doc.width !== tab.doc.width ||
          part.doc.height !== tab.doc.height ||
          b.x < 0 ||
          b.y < 0 ||
          b.x + b.width > tab.doc.width ||
          b.y + b.height > tab.doc.height))
    ) {
      show({ kind: 'paste', op, input })
      return
    }
    close()
    return paste(tab, input, op)
  }
  function request(op: Paste) {
    void job(async () => {
      const input = op === 'pasteTransform' && record ? { entry: record } : await readSystem()
      return choose(op, input)
    })
  }
  const receive = (data: DataTransfer) => void job(() => choose('clipPaste', incoming(data)))
  function array(mode: ArrayType) {
    if (!tab) return
    try {
      show({ kind: 'array', mode, tab, part: fragment(tab) })
    } catch (e) {
      notice(errorMessage(e, 'layerError'))
    }
  }
  const copyItem = (key: CopyMode, shortcut: string): MenuItem => ({
    key,
    shortcut,
    run: () => void job(() => copy(tab!, key)),
    disabled:
      none ||
      (!!tab && maskActive(tab) && (key === 'layerCut' || key === 'clipCut')) ||
      ((key === 'layerCut' || key === 'layerCopy') && !mask),
  })
  const edit: MenuItem[] = [
    copyItem('clipCut', 'Ctrl+X'),
    copyItem('clipCopy', 'Ctrl+C'),
    copyItem('clipMerged', 'Ctrl+Shift+C'),
    ...pastes.map((key): MenuItem => {
      const needs = key === 'pasteInto' || key === 'pasteOutside'
      return {
        key,
        run: () => request(key),
        shortcut:
          key === 'clipPaste'
            ? 'Ctrl+V'
            : key === 'pasteAt'
              ? 'Ctrl+Shift+V'
              : key === 'pasteInto'
                ? 'Ctrl+Alt+Shift+V'
                : undefined,
        section: key === 'clipPaste' ? undefined : 'pasteSpecial',
        disabled:
          off ||
          (!tab && !['clipPaste', 'pasteDocument'].includes(key)) ||
          (needs && !mask) ||
          (key === 'pasteTransform' && !record) ||
          (key === 'pasteCursor' && !cursor.has(tab?.session ?? '')),
        hint: needs && !mask ? 'pasteNoSelection' : undefined,
      }
    }),
    { ...style.find((m) => m.key === 'pasteStyle')!, section: 'pasteSpecial' },
    {
      key: 'againTransform',
      section: 'repeatMenu',
      disabled: none || !tab?.repeatMatrix,
      shortcut: 'Ctrl+Shift+T',
      run: () => void job(() => repeat(tab!, false)),
    },
    {
      key: 'againCopy',
      section: 'repeatMenu',
      disabled: none || !tab?.repeatMatrix,
      shortcut: 'Ctrl+Alt+Shift+T',
      run: () => void job(() => repeat(tab!, true)),
    },
    { key: 'stepRepeat', run: () => array('stepRepeat'), disabled: none },
    ...(['linearArray', 'gridArray', 'radialArray'] as const).map((key): MenuItem => ({
      key,
      section: 'arrayMenu',
      run: () => array(key),
      disabled: none,
    })),
  ]
  const layer: MenuItem[] = [
    copyItem('layerCut', 'Ctrl+Shift+J'),
    { key: 'advancedDuplicate', run: () => array('advancedDuplicate'), disabled: none },
  ]
  const select: MenuItem[] = [
    {
      key: 'clipChoose',
      disabled: off || !tab,
      run: () => show({ kind: 'clipChoose', tab: tab! }),
    },
    {
      key: 'clipDeselect',
      shortcut: 'Ctrl+D',
      disabled: !mask,
      run: () =>
        useWorkspace.getState().patch(tab!.session, (v) => ({ ...v, selectionMask: undefined })),
    },
  ]
  const image: MenuItem = {
    key: 'duplicateOptions',
    disabled: !tab || off,
    run: () => show({ kind: 'duplicateOptions', tab: tab! }),
  }
  const history: MenuItem = {
    key: 'clipHistory',
    run: () => show({ kind: 'history', op: 'clipPaste' }),
    disabled: off,
  }
  const file: MenuItem = { key: 'pasteNew', disabled: off, run: () => request('pasteDocument') }
  function dialog(s: Sheet) {
    if (s.kind === 'array')
      return <ArrayEditor tab={s.tab} part={s.part} kind={s.mode} close={close} />
    if (s.kind === 'history')
      return <History close={close} choose={(entry) => void job(() => choose(s.op, { entry }))} />
    if (s.kind === 'clipChoose') return <Select tab={s.tab} close={close} />
    if (s.kind === 'duplicateOptions')
      return (
        <Dialog title={t.duplicateOptions} className="so-dialog" dismiss={close}>
          <Duplicate
            tab={s.tab}
            run={(...args) => {
              close()
              void job(() => duplicate(s.tab, ...args))
            }}
          />
        </Dialog>
      )
    if (s.kind !== 'paste') return null
    const { input, op } = s
    const go = (fit?: Fit, independent = false) => {
      close()
      void job(() => paste(tab, input, op, fit, independent, include))
    }
    const fits: Fit[] =
      op === 'pasteMatch'
        ? ['smartFit', 'smartFill', 'smartStretch']
        : ['pasteOrigin', 'pasteCenter', 'pasteFit', 'pasteVisible', 'pastePhysical']
    return (
      <Dialog title={t[op]} dismiss={close} className="so-dialog">
        <div className="so-tools">
          {op === 'pasteDocument' ? (
            <>
              <Toggle label={t.clipInclude} value={include} set={area} />
              <button onClick={() => go()}>{t.pasteDocument}</button>
            </>
          ) : op === 'pasteObject' ? (
            <>
              <button onClick={() => go()}>
                {input.entry?.part.doc.layers[0]?.smart && input.entry.part.session === tab?.session
                  ? t.arrShared
                  : t.pasteObject}
              </button>
              {input.entry?.part.doc.layers[0]?.smart && (
                <button onClick={() => go(undefined, true)}>{t.arrIndependent}</button>
              )}
            </>
          ) : (
            fits.map((v) => (
              <button key={v} onClick={() => go(v)}>
                {t[v]}
              </button>
            ))
          )}
        </div>
      </Dialog>
    )
  }
  return {
    edit,
    layer,
    select,
    history,
    image,
    file,
    receive,
    dialog: sheet && dialog(sheet),
    via: mask ? copyItem('layerCopy', 'Ctrl+J') : undefined,
  }
}
