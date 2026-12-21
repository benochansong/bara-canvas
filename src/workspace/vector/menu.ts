import { type Tab } from '../../stores/workspace'
import { type MenuItem } from '../menus/MenuBar'
import { showPanel } from '../layout/store'
import { layer } from '../../services/layerMask'
import { requestEdit } from '../../engines/image/controller'
import {
  chooseTool,
  create,
  focus,
  documentPath,
  supports,
  tools,
  vx,
  toClipboard,
  transfer,
} from '../../services/vectorEditor'
import { makeSelection } from '../../services/vectorJobs'
import { type TextKey } from '../../i18n'
export function vectorMenu(tab: Tab | undefined, busy: boolean, name: string) {
  const list: MenuItem[] = [],
    l = tab && layer(tab)
  const item = (key: TextKey, fn: (t: Tab) => void, shortcut?: string, off = false) =>
    list.push({
      key,
      section: 'vxVector',
      shortcut,
      disabled: !tab || busy || off || !!tab.pending,
      run: () => {
        if (tab) requestEdit(() => fn(tab))
      },
    })
  item('pen', (t) => chooseTool(t, 'pen'), 'P')
  item('vxCycle', (t) => chooseTool(t, tools[(tools.indexOf(vx().tool) + 1) % 5]!), 'Shift+P')
  item('vxPick', (t) => chooseTool(t, 'vxPick'), 'A')
  item('vxDirect', (t) => chooseTool(t, 'vxDirect'), 'Shift+A')
  item('vxPaths', () => showPanel('vxPaths'))
  item('vxEdit', (t) => focus(t, 'mask'), undefined, !l?.vectorMask)
  for (const [k, mode] of [
    ['vxShow', 'show'],
    ['vxHide', 'hide'],
    ['vxFrom', 'current'],
    ['vxWorkMask', 'work'],
    ['vxMaskShape', 'shape'],
  ] as const)
    item(
      k,
      (t) => create(t, mode, name),
      undefined,
      !!l?.vectorMask ||
        !tab ||
        !supports(tab) ||
        (mode === 'work' && !tab.doc.vectors?.work) ||
        (mode === 'current' && !documentPath(tab)),
    )
  item('vxSelect', (t) => makeSelection(t), 'Ctrl+Enter', !tab || !documentPath(tab))
  item('vxCopy', toClipboard, undefined, !l?.vectorMask)
  item(
    'vxPaste',
    (t) => transfer(t, t.doc.activeLayerId, 'paste'),
    undefined,
    !vx().clip || !tab || !supports(tab),
  )
  return list
}
