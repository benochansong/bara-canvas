import { useLayoutEffect, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import type { Tab } from '../../stores/workspace'
import { settings, open, ui, configure, type SheetName } from '../../stores/precision'
import {
  available,
  indexed,
  guide,
  units,
  annotation,
  precisionSchema,
  type Precision,
  type Unit,
  type Mark,
} from '../../engines/precision/model'
import { layoutBase, layout } from '../../engines/precision/layouts'
import { intersection, read, calibrate, geometry } from '../../engines/precision/math'
import { printFrames } from '../../engines/precision/grid'
import { center } from '../../engines/render/coordinates'
import { pt, add } from '../../engines/transform/matrix'
import { commit, activeMark, ranges, describe } from '../../services/precision'
import { useText } from '../../i18n'
import { Toggle, Numeric } from '../clipboard/Controls'
import { Choice, useFields } from './Fields'
import { GridEditor, LayoutEditor } from './GridEditor'
import { Scale, MeasureEditor, PrintEditor } from './Measures'
const orientations = ['horizontal', 'vertical', 'angled'] as const
export default function Editor({ tab, sheet }: { tab: Tab; sheet: SheetName }) {
  const t = useText(),
    doc = tab.doc,
    base = available(doc),
    selected = settings().selected
  const { mask, layer } = ranges(tab),
    isGuide = sheet === 'precNew' || sheet === 'guideEdit',
    isGrid = sheet === 'gridSettings'
  const [s, set] = useState(() =>
    sheet === 'printSettings' ? { ...base, print: { ...base.print, enabled: true } } : base,
  )
  const [prefs, pref] = useState(settings().prefs),
    [ppi, resolution] = useState(doc.resolution),
    [preview, live] = useState(true)
  const [l, layoutEdit] = useState(layoutBase),
    [g, guideEdit] = useState(() =>
      sheet === 'guideEdit'
        ? (s.guides.find((v) => v.id === selected[0]) ?? guide(0, 0, 0))
        : guide(0, 0, 90),
    )
  const [dir, orient] = useState<(typeof orientations)[number]>(
    g.angle === 0 ? 'horizontal' : g.angle === 90 ? 'vertical' : 'angled',
  )
  const [x, X] = useState(g.point.x + 'px'),
    [y, Y] = useState(g.point.y + 'px'),
    [ref, reference] = useState('document'),
    [unit, unitSet] = useState<Unit>(s.unit)
  const current = activeMark(s)
  const [m, measure] = useState<Mark | undefined>(() =>
    sheet === 'dimensionCreate' && current
      ? {
          ...current,
          dimension:
            current.dimension ??
            annotation(current.kind === 'angle' ? 'angular' : 'aligned', s.unit),
        }
      : current,
  )
  const [px, setPx] = useState(current?.kind === 'distance' ? geometry(current).distance : 0),
    [real, setReal] = useState(1),
    [u, setU] = useState<Unit>('m')
  const put = (patch: Partial<Precision>) => set({ ...s, ...patch })
  const gField = useFields(g, (p) => guideEdit({ ...g, ...p })),
    originField = useFields(s.origin, (p) => put({ origin: { ...s.origin, ...p } }))
  const options = (patch: Partial<typeof prefs>) => pref({ ...prefs, ...patch })
  const f = useFields(prefs, options)
  const two = s.guides.filter((g) => selected.includes(g.id)),
    cross = two.length >= 2 ? intersection(two[0]!, two[1]!) : undefined
  const editMark = sheet === 'measureEdit' || sheet === 'dimensionCreate'
  let next: Precision | undefined,
    error = '',
    note = ''
  try {
    if (isGuide) {
      const o =
        ref === 'origin'
          ? s.origin
          : ref === 'layer'
            ? layer
            : ref === 'mask'
              ? mask
              : ref === 'center'
                ? center(doc)
                : pt(0, 0)
      if (
        !o ||
        prefs.lock ||
        (sheet === 'guideEdit' && indexed(base).some((v) => v.id === g.id && v.locked))
      )
        throw Error('precLocked')
      const point = add(
        o,
        pt(
          dir === 'horizontal' ? 0 : read(x, unit, ppi, doc.width),
          dir === 'vertical' ? 0 : read(y, unit, ppi, doc.height),
        ),
      )
      const v = {
        ...g,
        point,
        angle: dir === 'horizontal' ? 0 : dir === 'vertical' ? 90 : g.angle,
        reference: ref,
        revision: g.revision + (sheet === 'guideEdit' ? 1 : 0),
      }
      next = {
        ...s,
        guides:
          sheet === 'precNew' ? [...s.guides, v] : s.guides.map((q) => (q.id === g.id ? v : q)),
      }
      note = +point.x.toFixed(5) + ', ' + +point.y.toFixed(5) + ' px'
    } else if (sheet === 'precLayoutNew') {
      if (prefs.lock) throw Error('precLocked')
      const res = layout(doc, l, t.precLayoutNew)
      const locked = new Set(
        indexed(base)
          .filter((q) => q.locked)
          .map((q) => q.id),
      )
      const keep = l.clear ? s.guides.filter((q) => locked.has(q.id)) : s.guides
      next = {
        ...s,
        guides: [...keep, ...res.guides],
        groups: [
          ...s.groups.filter((q) => !l.clear || q.locked || keep.some((g) => g.group === q.id)),
          ...(res.owner ? [res.owner] : []),
        ],
      }
      note = res.guides.length + ' · ' + t.guideManager
    } else if (sheet === 'calibrateScale') {
      next = { ...s, mode: 'calibrated', unit: u, mmPerPixel: calibrate(px, real, u) }
      note = '1 px = ' + next.mmPerPixel + ' mm'
    } else if (editMark) {
      if (!m) throw Error()
      geometry(m)
      next = { ...s, marks: s.marks.map((v) => (v.id === m.id ? m : v)) }
      note = describe(m, next, doc)
    } else {
      if (!(
        ppi > 0 &&
        ppi <= 1e5 &&
        prefs.tolerance >= 0 &&
        prefs.tolerance <= 100 &&
        prefs.guideAlpha >= 0 &&
        prefs.guideAlpha <= 1 &&
        prefs.pixelZoom >= 100 &&
        prefs.pixelZoom <= 6400 &&
        prefs.pixelOpacity >= 0 &&
        prefs.pixelOpacity <= 1
      ))
        throw Error()
      if (
        sheet === 'printSettings' &&
        s.print.enabled &&
        printFrames(doc, s.print).some((b) => b.width <= 0 || b.height <= 0)
      )
        throw Error('layoutInvalid')
      if (
        isGrid &&
        s.grid.type === 'polar' &&
        (!Math.abs(s.grid.end - s.grid.start) || Math.abs(s.grid.end - s.grid.start) > 360)
      )
        throw Error()
      next = s
    }
    if (!precisionSchema.safeParse(next).success) throw Error()
  } catch (e) {
    next = undefined
    error =
      e instanceof Error && e.message === 'precLocked'
        ? t.precLocked
        : sheet === 'precLayoutNew' || sheet === 'printSettings'
          ? t.layoutInvalid
          : editMark
            ? t.invalidMeasure
            : t.precInvalid
  }
  useLayoutEffect(() => {
    ui({ draft: preview ? next : undefined, draftPpi: ppi, draftPrefs: prefs })
    return () => ui({ draft: undefined, draftPpi: undefined, draftPrefs: undefined })
  }, [preview, next, ppi, prefs])
  function apply() {
    if (!next) return
    if (
      sheet === 'precLayoutNew' &&
      l.clear &&
      base.guides.length &&
      !confirm(
        t.precConfirm +
          ' ' +
          indexed(base).filter((v) => !v.locked).length +
          ' / ' +
          base.guides.length,
      )
    )
      return
    if (JSON.stringify(next) !== JSON.stringify(base) || doc.resolution !== ppi) {
      if (!commit(tab, sheet, next, ppi)) return
    }
    configure({
      ...prefs,
      extras: true,
      ...(isGrid ? { grid: true } : {}),
      ...(isGuide || sheet === 'precLayoutNew' || sheet === 'printSettings'
        ? { guides: true }
        : {}),
      ...(sheet === 'rulerSettings' ? { rulers: true } : {}),
      ...(editMark ? { marks: true } : {}),
    })
    if (isGuide) ui({ selected: [g.id], mark: undefined })
    open()
  }
  return (
    <Dialog title={t[sheet]} dismiss={() => open()} className="so-dialog so-side prec-form">
      {isGuide && (
        <>
          <div className="pr-fields">
            <Choice
              label={t.precDirection}
              items={orientations}
              value={dir}
              set={(v) => {
                orient(v)
                if (v === 'angled') guideEdit({ ...g, angle: 45 })
              }}
              names={[t.precHorizontal, t.precVertical, t.precAngle]}
            />
            <Choice label={t.precUnit} value={unit} items={units} set={unitSet} />
          </div>
          <label>
            {t.precReference}
            <select value={ref} onChange={(e) => reference(e.target.value)}>
              <option value="document">{t.precDocument}</option>
              <option value="origin">{t.precOrigin}</option>
              <option value="center">{t.precCenter}</option>
              <option value="mask" disabled={!mask}>
                {t.precSelection}
              </option>
              <option value="layer" disabled={!layer}>
                {t.precObject}
              </option>
            </select>
          </label>
          {dir !== 'horizontal' && (
            <label>
              {dir === 'angled' ? 'X' : t.precPosition}
              <input value={x} onChange={(e) => X(e.target.value)} />
            </label>
          )}
          {dir !== 'vertical' && (
            <label>
              {dir === 'angled' ? 'Y' : t.precPosition}
              <input value={y} onChange={(e) => Y(e.target.value)} />
            </label>
          )}
          <p>{t.precGuideTip}</p>
          {dir === 'angled' && (
            <>
              {gField('angle', 'arrAngle', 0, 360)}
              <div className="so-tools">
                {[0, 15, 30, 45, 60, 90, 120, 135, 150].map((angle) => (
                  <button key={angle} onClick={() => guideEdit({ ...g, angle })}>
                    {angle}°
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="pr-fields">
            {gField('name', 'precName')}
            {gField('color', 'color')}
            {gField('locked', 'precLockOne')}
            {gField('visible', 'precVisible')}
          </div>
        </>
      )}
      {sheet === 'precLayoutNew' && <LayoutEditor v={l} set={layoutEdit} />}
      {sheet === 'rulerSettings' && (
        <>
          <Choice label={t.precUnit} items={units} value={s.unit} set={(unit) => put({ unit })} />
          <Numeric label={t.precResolution} value={ppi} min={0.001} max={100000} set={resolution} />
          <div className="so-tools">
            {[72, 96, 150, 200, 240, 300, 350, 600, 1200].map((n) => (
              <button key={n} aria-pressed={ppi === n} onClick={() => resolution(n)}>
                {n}
              </button>
            ))}
          </div>
          <p>
            {t.precScaleHint} {+((doc.width * 25.4) / ppi).toFixed(3)} ×{' '}
            {+((doc.height * 25.4) / ppi).toFixed(3)} mm
          </p>
          <h4>{t.precOrigin} (px)</h4>
          <div className="pr-fields">
            {originField('x', 'X')}
            {originField('y', 'Y')}
          </div>
          <div className="so-tools">
            {[
              [t.precOriginReset, pt(0, 0)],
              [t.precCenter, center(doc)],
              [t.precSelection, mask && add(mask, center(mask))],
              [t.precObject, layer && add(layer, center(layer))],
              [t.precCross, cross],
            ].map(([label, q]) => (
              <button
                key={String(label)}
                disabled={!q}
                onClick={() => q && typeof q !== 'string' && put({ origin: q })}
              >
                {String(label)}
              </button>
            ))}
          </div>
          <div className="pr-fields">
            {f('guideAlpha', 'precGuideAlpha', 0, 100, 100)}
            {f('tolerance', 'precTolerance', 0, 100)}
          </div>
        </>
      )}
      {isGrid && (
        <GridEditor
          v={s.grid}
          set={(grid) => put({ grid })}
          doc={doc}
          f={prefs}
          options={options}
        />
      )}
      {(sheet === 'scaleSettings' || sheet === 'calibrateScale') && (
        <Scale
          s={s}
          put={put}
          calibrate={sheet === 'calibrateScale'}
          refPx={px}
          setPx={setPx}
          real={real}
          setReal={setReal}
          unit={u}
          setUnit={setU}
        />
      )}
      {sheet === 'printSettings' && <PrintEditor s={s} put={put} />}
      {editMark && m && <MeasureEditor v={m} set={measure} unit={s.unit} />}
      <p role={error ? 'alert' : 'status'}>{error || note}</p>
      <footer>
        <Toggle label={t.arrPreview} value={preview} set={live} />
        <button onClick={() => open()}>{t.cancel}</button>
        <button className="primary" disabled={!next} onClick={apply}>
          {t.smartOK}
        </button>
      </footer>
    </Dialog>
  )
}
