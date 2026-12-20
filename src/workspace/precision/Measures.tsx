import { useText } from '../../i18n'
import {
  units,
  annotation,
  type Mark,
  type Precision,
  type Dimension,
  type Unit,
} from '../../engines/precision/model'
import { Choice, useFields } from './Fields'
import { Numeric } from '../clipboard/Controls'

export const scales = [1, 2, 5, 10, 20, 25, 30, 40, 50, 75, 100, 150, 200, 250, 300, 500, 1000]
  .map((n) => '1:' + n)
  .concat(['2:1', '5:1', '10:1'])
export const physical = units.filter((v) => v !== '%' && v !== 'px')
export function Scale({
  s,
  put,
  calibrate,
  refPx,
  setPx,
  real,
  setReal,
  unit,
  setUnit,
}: {
  s: Precision
  put: (p: Partial<Precision>) => void
  calibrate: boolean
  refPx: number
  setPx: (v: number) => void
  real: number
  setReal: (v: number) => void
  unit: Unit
  setUnit: (v: Unit) => void
}) {
  const t = useText(),
    field = useFields(s, put)
  return (
    <>
      {calibrate ? (
        <>
          <Numeric label={t.precRefPx} value={refPx} set={setPx} />
          <Numeric label={t.precKnown} value={real} set={setReal} />
          <Choice label={t.precUnit} value={unit} items={physical} set={setUnit} />
        </>
      ) : (
        <>
          <Choice
            label={t.precMode}
            value={s.mode}
            items={
              s.mmPerPixel
                ? (['pixel', 'print', 'drawing', 'calibrated'] as const)
                : (['pixel', 'print', 'drawing'] as const)
            }
            names={[t.precPixel, t.precPhysical, t.precDrawing, t.precCalibrated]}
            set={(mode) => put({ mode })}
          />
          <Choice label={t.precUnit} value={s.unit} items={units} set={(unit) => put({ unit })} />
          <label>
            {t.precDrawing}
            <select
              value={s.numerator + ':' + s.denominator}
              onChange={(e) => {
                if (!e.target.value) return
                const [a, b] = e.target.value.split(':').map(Number)
                put({
                  numerator: a,
                  denominator: b,
                  mode: 'drawing',
                  unit: s.unit === 'px' ? 'mm' : s.unit,
                })
              }}
            >
              <option value="">{t.precCustom}</option>
              {scales.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <div className="pr-fields">
            {field('numerator', 'precDraw', 0.000001)}
            {field('denominator', 'precActual', 0.000001)}
          </div>
          {s.mmPerPixel && (
            <button onClick={() => put({ mmPerPixel: undefined, mode: 'print' })}>
              {t.smartResetOne} · {t.calibrateScale}
            </button>
          )}
        </>
      )}
      {s.mmPerPixel && <p>1 px = {s.mmPerPixel} mm</p>}
      <p>{t.precCaution}</p>
    </>
  )
}
export function MeasureEditor({ v, set, unit }: { v: Mark; set: (p: Mark) => void; unit: Unit }) {
  const t = useText(),
    d = v.dimension
  const dim = (p: Partial<Dimension>) => set({ ...v, dimension: { ...d!, ...p } })
  const field = useFields(d ?? annotation('aligned', unit), dim)
  return (
    <>
      <p>
        {t.precGuidance} {t.precReferenceTip}
      </p>
      <div className="pr-fields">
        {v.points.map((q, i) =>
          (['x', 'y'] as const).map((k) => (
            <Numeric
              key={k + i}
              label={k.toUpperCase() + (i + 1)}
              value={q[k]}
              set={(n) =>
                set({ ...v, points: v.points.map((a, j) => (i === j ? { ...q, [k]: n } : a)) })
              }
            />
          )),
        )}
      </div>
      {v.kind === 'angle' && (
        <Choice
          label={t.precMeasureAngle}
          value={v.direction}
          items={['interior', 'exterior', 'directed'] as const}
          names={[t.precInner, t.precOuter, t.precDirected]}
          set={(direction) => set({ ...v, direction })}
        />
      )}
      {v.kind !== 'area' && (
        <button
          aria-pressed={!!d}
          onClick={() =>
            set({
              ...v,
              dimension: d
                ? undefined
                : annotation(v.kind === 'angle' ? 'angular' : 'aligned', unit),
            })
          }
        >
          {t.precDimension}
        </button>
      )}
      {d && (
        <div className="pr-fields">
          {v.kind === 'distance' && (
            <Choice
              label={t.precDimension}
              value={d.kind}
              items={['horizontal', 'vertical', 'aligned', 'radius', 'diameter'] as const}
              names={[
                t.precHorizontal,
                t.precVertical,
                t.precAligned,
                t.precRadius,
                t.precDiameter,
              ]}
              set={(kind) => dim({ kind, prefix: annotation(kind, d.unit).prefix })}
            />
          )}
          <Choice label={t.precUnit} value={d.unit} items={units} set={(unit) => dim({ unit })} />
          <Choice
            label={t.precArrow}
            value={d.arrow}
            items={['closed', 'open', 'tick', 'dot'] as const}
            names={[t.precClosed, t.precOpen, t.precTick, '●']}
            set={(arrow) => dim({ arrow })}
          />
          {field('size', 'precArrowSize', 1, 80)}
          {field('color', 'color')}
          {field('width', 'precWidth', 0.01, 32)}
          {field('font', 'precFont', 1, 120)}
          {field('textColor', 'precFontColor')}
          {field('offset', 'precOffset')}
          {field('precision', 'precPrecision', 0, 8)}
          {field('prefix', 'prefix')}
          {field('suffix', 'precSuffix')}
          {field('extensions', 'precExtensions')}
        </div>
      )}
    </>
  )
}
export function PrintEditor({ s, put }: { s: Precision; put: (p: Partial<Precision>) => void }) {
  const t = useText(),
    v = s.print,
    field = useFields(v, (p) => put({ print: { ...v, ...p } }))
  const choices = [t.precCard, t.precPoster, t.precBook, 'A4', 'A3']
  return (
    <>
      <label>
        {t.precPrint}
        <select
          value=""
          onChange={(e) => {
            if (!e.target.value) return
            const i = +e.target.value,
              n = [3, 10, 12, 15, 20][i]!
            put({
              print: {
                enabled: true,
                unit: 'mm',
                left: n,
                top: n,
                right: n,
                bottom: n,
                safe: i === 1 ? 10 : 3,
                bleed: 3,
                spine: i === 2 ? 12 : 0,
              },
            })
          }}
        >
          <option value="">{t.precCustom}</option>
          {choices.map((name, i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="pr-fields">
        {field('enabled', 'precEnable')}
        <Choice
          label={t.precUnit}
          value={v.unit}
          items={units}
          set={(unit) => put({ print: { ...v, unit } })}
        />
        {field('top', 'precTop', 0)}
        {field('bottom', 'precBottom', 0)}
        {field('left', 'precLeft', 0)}
        {field('right', 'precRight', 0)}
        {field('bleed', 'precBleed', 0)}
        {field('safe', 'precSafe', 0)}
        {field('spine', 'precSpine', 0)}
      </div>
      <p>{t.precPrintHint}</p>
    </>
  )
}
