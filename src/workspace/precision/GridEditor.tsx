import { useState } from 'react'
import { useText } from '../../i18n'
import { gridSchema, types, units, type Grid } from '../../engines/precision/model'
import {
  polarCounts,
  gridPresets,
  layoutPresets,
  layoutSchema,
  type Layout,
} from '../../engines/precision/layouts'
import { spacing, polarStep, type Sheet } from '../../engines/precision/grid'
import { Choice, Presets, useFields } from './Fields'
import type { Prefs } from '../../engines/precision/snap'
import { Toggle } from '../clipboard/Controls'
export function LayoutEditor({ v, set }: { v: Layout; set: (p: Layout) => void }) {
  const t = useText(),
    [link, lock] = useState(true)
  const field = useFields(v, (p) => {
    const m = p.top ?? p.left ?? p.right ?? p.bottom
    set({
      ...v,
      ...p,
      ...(link && m !== undefined ? { left: m, right: m, top: m, bottom: m } : {}),
      special: 'none',
    })
  })
  return (
    <>
      <Presets id="precLayout" built={layoutPresets()} v={v} set={set} schema={layoutSchema} />
      <div className="pr-fields">
        <Choice
          label={t.precUnit}
          items={units}
          value={v.unit}
          set={(unit) => set({ ...v, unit })}
        />
        {field('color', 'guideColor')}
        {field('columns', 'arrCols', 0, 512)}
        {field('rows', 'arrRows', 0, 512)}
        {field('width', 'precColumns', 0)}
        {field('height', 'precRows', 0)}
        {field('gutterX', 'precGutterX', 0)}
        {field('gutterY', 'precGutterY', 0)}
        {field('centerX', 'precAlignX')}
        {field('centerY', 'precAlignY')}
        {field('left', 'precLeft', 0)}
        {field('right', 'precRight', 0)}
        {field('top', 'precTop', 0)}
        {field('bottom', 'precBottom', 0)}
        <Toggle label={t.precLink} value={link} set={lock} />
        <Toggle label={t.precGroupAdd} value={v.group} set={(group) => set({ ...v, group })} />
        <Toggle label={t.precClear} value={v.clear} set={(clear) => set({ ...v, clear })} />
      </div>
      <p>{t.precLayoutTip}</p>
    </>
  )
}
export function GridEditor({
  v,
  set,
  doc,
  f,
  options,
}: {
  v: Grid
  doc: Sheet
  set: (p: Grid) => void
  f: Prefs
  options: (p: Partial<Prefs>) => void
}) {
  const t = useText(),
    [link, lock] = useState(v.x === v.y)
  const put = (p: Partial<Grid>) =>
    set({
      ...v,
      ...p,
      ...(link && v.type !== 'baseline' && (p.x ?? p.y) !== undefined
        ? { x: (p.x ?? p.y)!, y: (p.x ?? p.y)! }
        : {}),
    })
  const field = useFields(v, put),
    origin = useFields(v.origin, (p) => put({ origin: { ...v.origin, ...p } })),
    third = useFields(v.third, (p) => put({ third: { ...v.third, ...p } })),
    pref = useFields(f, options)
  const polar = v.type === 'polar',
    per = v.type === 'perspective',
    base = v.type === 'baseline' || v.type === 'typography'
  const space = spacing(v, doc)
  return (
    <>
      <Presets id="precGridPreset" built={gridPresets(doc)} v={v} set={set} schema={gridSchema} />
      <Choice
        label={t.smartType}
        value={v.type}
        items={types}
        names={[
          t.precRect,
          t.precPixels,
          t.precIso,
          t.precPolar,
          t.precPerspective,
          t.precBaseline,
          t.precDot,
          t.precGraph,
          t.precEngineer,
          t.precIcon,
          t.precTypography,
        ]}
        set={(type) => {
          const preset = gridPresets(doc).find((e) => e.value.type === type)
          set(
            preset?.value ?? { ...v, type, origin: { x: doc.width / 2, y: (doc.height * 2) / 3 } },
          )
        }}
      />
      {v.type !== 'pixel' && (
        <>
          <div className="pr-fields">
            <Choice label={t.precUnit} items={units} value={v.unit} set={(unit) => put({ unit })} />
            {field('major', 'precMajor', 1, 720)}
            {!base && field('x', polar ? 'precRingGap' : 'precGridX', 0.000001)}
            {!polar && field('y', 'precGridY', 0.000001)}
            {!polar && (
              <>
                {field('divisions', 'precMinor', 1, 720)}
                {field('rotate', 'smartTurn')}
                {!base && <Toggle label={t.precLinkXY} value={link} set={lock} />}
              </>
            )}
          </div>
          <h4>{t.precPlane}</h4>
          <div className="pr-fields">
            {origin('x', 'X')}
            {origin('y', 'Y')}
            {v.type === 'isometric' && (
              <>
                {field('axis', 'precIsoAngle', 0.01, 89.99)}
                {field('stretch', 'precYS', 0.001, 1000)}
                {field('vertical', 'precVerticalAxis')}
              </>
            )}
            {polar && (
              <>
                {field('rings', 'precRing', 1, 720)}
                {field('rays', 'precRays', 1, 720)}
                <label>
                  {t.precRadius}
                  <input
                    type="number"
                    value={+(v.rings * v.x).toFixed(6)}
                    onChange={(e) => put({ x: +e.target.value / v.rings })}
                  />
                </label>
                {field('angleMajor', 'precAngularStep', 1, 720)}
                {field('start', 'precStart')}
                {field('end', 'precEnd')}
                {field('center', 'precCenterMark')}
                {field('labels', 'precLabels')}
              </>
            )}
            {per && (
              <>
                {field('points', 'precPoint', 1, 3)}
                {field('horizon', 'precHorizon')}
                {field('left', 'precVP1')}
                {v.points > 1 && field('right', 'precVP2')}
                {v.points === 3 && (
                  <>
                    {third('x', 'X')}
                    {third('y', 'Y')}
                  </>
                )}
                {field('rays', 'precRays', 1, 360)}
              </>
            )}
          </div>
          {polar && (
            <div className="so-tools">
              {polarCounts.map((rays) => (
                <button key={rays} onClick={() => put({ rays })}>
                  {rays}
                </button>
              ))}
            </div>
          )}
          {base && (
            <div className="so-tools">
              {[12, 14, 16, 24].map((y) => (
                <button key={y} onClick={() => put({ y, unit: 'pt', divisions: 1 })}>
                  {y} pt
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <p>
        {+space.x.toFixed(4)} × {+space.y.toFixed(4)} px{' '}
        {polar && ' · ' + +polarStep(v).toFixed(3) + '°'}
      </p>
      <div className="pr-fields">
        {field('color', 'precMajorColor')}
        {field('minor', 'precMinorColor')}
        {field('opacity', 'precOpacity', 0, 100, 100)}
        {field('minorOpacity', 'precMinorAlpha', 0, 100, 100)}
        {field('axisColor', 'precAxisColor')}
        <Choice
          label={t.precLine}
          value={v.pattern}
          items={['solid', 'dashed', 'dotted', 'cross'] as const}
          names={[t.precSolid, t.precDashed, t.precDotted, t.precPlus]}
          set={(pattern) => put({ pattern })}
        />
        {field('threshold', 'precThreshold', 1, 200)}
        {field('back', 'precBack')}
      </div>
      <h4>{t.precPixels}</h4>
      <div className="pr-fields">
        {pref('auto', 'precAuto')}
        {pref('pixelZoom', 'precPixelZoom', 100, 6400)}
        {pref('pixelColor', 'color')}
        {pref('pixelOpacity', 'precOpacity', 0, 100, 100)}
      </div>
    </>
  )
}
