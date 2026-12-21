import { lazy, Suspense } from 'react'
import { Ruler } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { available } from '../../engines/precision/model'
import { type Prefs } from '../../engines/precision/snap'
import { type SheetName, usePrecision, configure, open, ui } from '../../stores/precision'
import {
  activeMark,
  removeGuides,
  removeMarks,
  exportMarks,
  copyMark,
  describe,
} from '../../services/precision'
import { selectEditorTool } from '../../engines/image/controller'
import type { MenuItem } from '../menus/MenuBar'
const Editor = lazy(() => import('./Editor'))
export function usePrecisionMenus(tab: Tab | undefined, busy: boolean) {
  const f = usePrecision((s) => s.prefs),
    sheet = usePrecision((s) => s.sheet),
    id = usePrecision((s) => s.mark)
  const p = tab && available(tab.doc),
    mark = p && activeMark(p, id),
    disabled = !tab || busy
  const view: MenuItem[] = []
  let section: MenuItem['section']
  const toggle = (key: TextKey, k: keyof Prefs, shortcut?: string) =>
    view.push({ key, section, shortcut, checked: !!f[k], run: () => configure({ [k]: !f[k] }) })
  const modal = (key: SheetName, block = false) =>
    view.push({ key, section, disabled: disabled || block, run: () => open(key) })
  toggle('precRulers', 'rulers', 'Ctrl+Alt+Shift+R')
  modal('rulerSettings')
  toggle('precExtras', 'extras', 'Ctrl+Alt+H')
  toggle('precSnap', 'snap', 'Ctrl+Shift+;')
  section = 'guideMenu'
  modal('precNew', f.lock)
  modal('precLayoutNew', f.lock)
  toggle('precGuides', 'guides', 'Ctrl+;')
  toggle('precLock', 'lock', 'Ctrl+Alt+;')
  view.push({
    key: 'precClear',
    section,
    disabled: disabled || f.lock || !p?.guides.length,
    run: () =>
      tab &&
      p &&
      removeGuides(
        tab,
        p.guides.map((g) => g.id),
      ),
  })
  modal('printSettings')
  toggle('precSnapGuide', 'snapGuide')
  section = 'drShow'
  view.push({
    key: 'precPixels',
    section,
    checked: f.pixels || (!!tab && f.auto && tab.view.zoom * 100 >= f.pixelZoom),
    run: () => {
      const on = f.pixels || (!!tab && f.auto && tab.view.zoom * 100 >= f.pixelZoom)
      configure({ pixels: !on, auto: false, ...(!on ? { extras: true } : {}) })
    },
  })
  view.push({
    key: 'precAuto',
    section,
    checked: f.auto,
    run: () => configure({ auto: !f.auto, pixels: false, extras: true }),
  })
  section = 'gridMenu'
  toggle('precGrid', 'grid', "Ctrl+'")
  modal('gridSettings')
  toggle('precPixels', 'pixels')
  toggle('precAuto', 'auto')
  toggle('precSnapGrid', 'snapGrid')
  toggle('precSnapDocument', 'snapDocument')
  toggle('precSnapPixel', 'snapPixel')
  section = 'measureMenu'
  view.push({ key: 'measureTool', section, disabled, run: () => selectEditorTool('measureTool') })
  modal('scaleSettings')
  modal('calibrateScale')
  toggle('precDisplay', 'marks')
  modal('measureEdit', !mark)
  modal('dimensionCreate', !mark || mark.kind === 'area')
  view.push(
    {
      key: 'precCopy',
      section,
      disabled: disabled || !mark,
      run: () => {
        if (tab && mark) void copyMark(tab, mark)
      },
    },
    {
      key: 'precDelete',
      section,
      disabled: disabled || !mark,
      run: () => {
        if (tab) removeMarks(tab)
      },
    },
    {
      key: 'precExport',
      section,
      disabled: disabled || !p?.marks.some((m) => m.dimension),
      run: () => {
        if (tab) exportMarks(tab)
      },
    },
  )
  return {
    view,
    dialog:
      sheet && tab ? (
        <Suspense fallback={null}>
          <Editor key={sheet + tab.session} tab={tab} sheet={sheet} />
        </Suspense>
      ) : null,
  }
}
export function MeasureOptions({ tab }: { tab: Tab }) {
  const t = useText(),
    mode = usePrecision((s) => s.mode),
    id = usePrecision((s) => s.mark),
    p = available(tab.doc),
    m = activeMark(p, id)
  return (
    <div className="options prec-options">
      <span className="active-tool" title={t.precMeasureHint}>
        <Ruler />
        {t.measureTool}
      </span>
      {(['distance', 'angle', 'area'] as const).map((kind, i) => (
        <button
          key={kind}
          aria-pressed={kind === mode}
          onClick={() => ui({ mode: kind, mark: undefined })}
        >
          {[t.precDistance, t.precMeasureAngle, t.precArea][i]}
        </button>
      ))}
      <button onClick={() => open('rulerSettings')}>{p.unit}</button>
      <button onClick={() => open('scaleSettings')}>
        {t.scaleSettings} ·{' '}
        {p.mode === 'drawing'
          ? p.numerator + ':' + p.denominator
          : p.mode === 'calibrated'
            ? t.precCalibrated
            : p.mode === 'pixel'
              ? 'px'
              : t.precPhysical}
      </button>
      <button onClick={() => open('calibrateScale')}>{t.calibrateScale}</button>
      {m ? (
        <>
          <select
            aria-label={t.precSaved}
            value={m.id}
            onChange={(e) => ui({ mark: e.target.value })}
          >
            {p.marks.map((v, i) => (
              <option key={v.id} value={v.id}>
                {i + 1} · {describe(v, p, tab.doc).split('\n')[0]}
              </option>
            ))}
          </select>
          <button onClick={() => open('measureEdit')}>{t.measureEdit}</button>
          <button disabled={m.kind === 'area'} onClick={() => open('dimensionCreate')}>
            {t.precDimension}
          </button>
          <button onClick={() => removeMarks(tab, m.id)}>{t.measureDelete}</button>
        </>
      ) : (
        <small>{t.precMeasureHint}</small>
      )}
    </div>
  )
}
