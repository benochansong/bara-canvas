import { useLayoutEffect, useMemo, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { current, type Tab, useWorkspace } from '../../stores/workspace'
import { align, dialogFor, updateAlign, type Sheet } from '../../stores/alignment'
import { settings } from '../../stores/precision'
import { units } from '../../engines/precision/model'
import {
  physicalToDocument,
  factor,
  read,
  dist,
  along,
  direction,
} from '../../engines/precision/math'
import { pt, angle } from '../../engines/transform/matrix'
import { alignments } from '../../engines/transform/selection'
import { curve } from '../../engines/alignment/path'
import { solve, options, matches, type Task, type Options } from '../../engines/alignment/solver'
import { objects } from '../../engines/alignment/bounds'
import { clearance } from '../../engines/alignment/spatial'
import { errorMessage } from '../../services/lifecycle'
import { Choice, useFields } from '../precision/Fields'
import { Toggle, Numeric } from '../clipboard/Controls'
import { Reference, KeyPicker, apply } from './Panel'
import { Settings } from './Settings'
const close = () => dialogFor(undefined)
export default function Editor({ tab, task }: { tab?: Tab; task: Sheet }) {
  return task === 'alSettings' ? (
    <Settings close={close} />
  ) : tab ? (
    <Operation tab={tab} task={task} />
  ) : null
}
function Operation({ tab, task }: { tab: Tab; task: Task }) {
  const t = useText(),
    { doc } = tab
  const [v, set] = useState(
    () => align().options ?? { ...options(doc), guide: settings().selected[0] },
  )
  const [live, toggle] = useState(true),
    [path, editPath] = useState(
      v.path.points.map((p) => +p.x.toFixed(6) + ',' + +p.y.toFixed(6)).join(' '),
    ),
    [gap, editGap] = useState(v.gap?.toString() ?? '')
  const [bearing, setBearing] = useState(0)
  const space = task === 'alSpace' || task === 'gapX' || task === 'gapY',
    radial = task === 'alRadial',
    route = task === 'alPath',
    auto = task === 'alAuto'
  const put = (p: Partial<Options>) => set({ ...v, ...p })
  const field = useFields(v, put)
  const orbit = useFields(v.orbit, (p) => put({ orbit: { ...v.orbit, ...p } })),
    flow = useFields(v.flow, (p) => put({ flow: { ...v.flow, ...p } })),
    pathField = useFields(v.path, (p) => put({ path: { ...v.path, ...p } }))
  const c = route ? v.path.center : v.orbit.center
  const center = (x: number, y: number) =>
    route
      ? put({ path: { ...v.path, center: pt(x, y) } })
      : put({ orbit: { ...v.orbit, center: pt(x, y) } })
  const evaluation = useMemo(() => {
    try {
      const o: Options = { ...v, key: tab.keyObject }
      if (space)
        o.gap = gap.trim()
          ? read(
              gap,
              o.unit,
              doc.resolution,
              task === 'gapY' || o.axis === 'y' ? doc.height : doc.width,
            )
          : undefined
      if (route)
        o.path = {
          ...v.path,
          points: path
            .trim()
            .split(/\s+/)
            .map((pair) => {
              const [x, y] = pair.split(',').map(Number)
              if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('precInvalid')
              return pt(x!, y!)
            }),
        }
      if (o.clearance < 0) throw Error()
      return { draft: solve(tab, task, o), length: route ? curve(o.path).total : undefined }
    } catch (e) {
      return { error: errorMessage(e, 'precInvalid') }
    }
  }, [tab, task, v, gap, path, route, space, doc])
  const result = evaluation.draft
  useLayoutEffect(() => {
    updateAlign({ preview: live ? result : undefined })
    return () => updateAlign({ preview: undefined })
  }, [live, result])
  const check = task === 'alDetect'
  const applyAndClose = () => {
    if (result && apply(tab, result)) close()
  }
  const unit = (
    <Choice label={t.precUnit} value={v.unit} items={units} set={(unit) => put({ unit })} />
  )
  const m = v.position,
    kx = factor(v.unit, doc.resolution, doc.width),
    ky = factor(v.unit, doc.resolution, doc.height)
  const distance = dist(pt(0, 0), m),
    a = distance ? angle(m) : bearing
  const polar = (len: number, deg: number) => {
    setBearing(deg)
    put({ position: along(pt(0, 0), direction(deg), len) })
  }
  const key = <KeyPicker tab={tab} />
  const adjustFields = <Reference tab={tab} o={v} put={put} />
  return (
    <Dialog title={t[task]} dismiss={close} className="so-dialog so-side prec-form al-editor">
      {task === 'alMove' && (
        <>
          <div className="so-tools">
            <button aria-pressed={!v.absolute} onClick={() => put({ absolute: false })}>
              {t.alRelative}
            </button>
            <button aria-pressed={v.absolute} onClick={() => put({ absolute: true })}>
              {t.alAbsolute}
            </button>
          </div>
          {unit}
          <div className="pr-fields">
            <Numeric
              label={t.alHorizontal}
              value={m.x * kx}
              set={(x) => put({ position: pt(x / kx, m.y) })}
            />
            <Numeric
              label={t.alVertical}
              value={m.y * ky}
              set={(y) => put({ position: pt(m.x, y / ky) })}
            />
            <Numeric
              label={t.precDistance}
              value={distance * kx}
              set={(n) => polar(physicalToDocument(n, v.unit, doc.resolution, doc.width), a)}
            />
            <Numeric label={t.arrAngle} value={a} set={(n) => polar(distance, n)} />
            {field('copy', 'alCopy')}
            {field('pixel', 'alPixel')}
          </div>
          {v.absolute && (
            <div className="al-anchor">
              {Array.from({ length: 9 }, (_, anchor) => (
                <button
                  key={anchor}
                  aria-pressed={anchor === v.anchor}
                  onClick={() => put({ anchor })}
                >
                  ●
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {task === 'alPixel' && (
        <>
          {field('keepAnchor', 'alPivot')}
          {field('half', 'alHalf')}
        </>
      )}
      {space && (
        <>
          {key}
          {task === 'alSpace' && (
            <Choice
              label={t.precDirection}
              value={v.axis}
              items={['x', 'y'] as const}
              names={[t.alHorizontal, t.alVertical]}
              set={(axis) => put({ axis })}
            />
          )}
          <Choice
            label={t.arrDistribution}
            value={v.direction}
            items={['forward', 'reverse', 'center', 'key'] as const}
            names={[t.alForward, t.alBackward, t.alMiddle, t.alFromKey]}
            set={(direction) => put({ direction })}
          />
          <div className="pr-fields">
            {unit}
            <label>
              {t.alShift}
              <input value={gap} onChange={(e) => editGap(e.target.value)} />
            </label>
          </div>
          <p>{t.alUnitHint}</p>
          {adjustFields}
        </>
      )}
      {!space && alignments.some((k) => k === task) && (
        <>
          {key}
          {adjustFields}
        </>
      )}
      {task === 'alMatch' && (
        <>
          {key}
          <Choice
            label={t.alMatch}
            value={v.match}
            items={matches}
            names={matches.map((k) => t[k])}
            set={(match) => put({ match })}
          />
          <div className="pr-fields">
            {field('proportional', 'alAspect')}
            {field('local', 'alLocal')}
            {field('resizeEffects', 'alEffectsScale')}
            {field('keepAnchor', 'alAnchor')}
            {field('centerAfter', 'alAfter')}
          </div>
        </>
      )}
      {(radial || route) && (
        <>
          {route && (
            <>
              <Choice
                label={t.smartType}
                value={v.path.kind}
                items={['line', 'polyline', 'arc', 'ellipse', 'bezier'] as const}
                names={[t.alLine, t.alPolyline, t.alArc, t.alEllipse, t.alBezier]}
                set={(kind) => put({ path: { ...v.path, kind } })}
              />
              {['line', 'polyline', 'bezier'].includes(v.path.kind) && (
                <label>
                  {t.alPts}
                  <textarea value={path} onChange={(e) => editPath(e.target.value)} />
                </label>
              )}
              <div className="pr-fields">
                {pathField('closed', 'alPathClosed')}
                {field('reverse', 'alPathReverse')}
                {field('start', 'alPathStart')}
                {field('end', 'alPathEnd')}
                {field('offset', 'alPathOffset')}
                {field('spacing', 'alPathGap')}
                {pathField('tolerance', 'alPathTolerance', 0.001, 10)}
              </div>
              {evaluation.length && (
                <p>
                  {t.arrLength} · {+evaluation.length.toFixed(4)} px
                </p>
              )}
            </>
          )}
          {(radial || v.path.kind === 'ellipse' || v.path.kind === 'arc') && (
            <>
              <div className="pr-fields">
                <Numeric label={t.arrCenterX} value={c.x} set={(x) => center(x, c.y)} />
                <Numeric label={t.arrCenterY} value={c.y} set={(y) => center(c.x, y)} />
                {radial ? (
                  <>
                    {orbit('radius', 'precRadius')}
                    {orbit('clockwise', 'arrClock')}
                    {orbit('start', 'arrStart')}
                    {orbit('end', 'arrEnd')}
                  </>
                ) : (
                  <>
                    {pathField('radius', 'precRadius')}
                    {v.path.kind === 'ellipse' && pathField('ry', 'arrRadius')}
                    {pathField('start', 'arrStart')}
                    {pathField('end', 'arrEnd')}
                  </>
                )}
              </div>
              {radial && (
                <>
                  <Choice
                    label={t.arrDistribution}
                    items={['equal', 'arcLength', 'fixedAngle', 'fixedLength'] as const}
                    names={[t.alEqualAngle, t.alEqualArc, t.alFixAngle, t.alFixArc]}
                    value={v.orbit.distribution}
                    set={(distribution) => put({ orbit: { ...v.orbit, distribution } })}
                  />
                  {v.orbit.distribution.startsWith('fixed') &&
                    orbit(
                      'step',
                      v.orbit.distribution === 'fixedAngle' ? 'arrAngle' : 'arrDistance',
                    )}
                </>
              )}
            </>
          )}
          <Choice
            label={t.arrOrientation}
            items={
              route
                ? (['fixed', 'tangent', 'normal'] as const)
                : (['fixed', 'radial', 'tangent'] as const)
            }
            value={v.orientation}
            names={[
              t.arrFixed,
              route ? t.alTangent : t.arrRadial,
              route ? t.alNormal : t.arrTangent,
            ]}
            set={(orientation) => put({ orientation })}
          />
          <Choice
            label={t.alObjectOrder}
            value={v.order}
            items={['stack', 'angle', 'spatial'] as const}
            names={[t.alStack, t.alAngleOrder, t.alSpatial]}
            set={(order) => put({ order })}
          />
        </>
      )}
      {auto && (
        <>
          <p>{t.alAutoHint}</p>
          <Choice
            label={t.precDirection}
            value={v.flow.axis}
            items={['x', 'y'] as const}
            names={[t.alHorizontal, t.alVertical]}
            set={(axis) => put({ flow: { ...v.flow, axis } })}
          />
          <Choice
            label={t.alPanel}
            value={v.flow.align}
            items={['start', 'center', 'end'] as const}
            names={[t.alStart, t.alCenter, t.alEnd]}
            set={(value) => put({ flow: { ...v.flow, align: value } })}
          />
          <div className="pr-fields">
            {flow('padding', 'alPadding')}
            {flow('gap', 'alShift')}
            {flow('wrap', 'alWrap')}
            {v.flow.wrap && flow('limit', 'alLimit')}
          </div>
          {result?.content && (
            <p>
              {+result.content.width.toFixed(2)} × {+result.content.height.toFixed(2)} px
            </p>
          )}
        </>
      )}
      <details open={check}>
        <summary>{t.alDetect}</summary>
        <Choice
          label={t.alCollisionMode}
          items={['box', 'quad', 'alpha'] as const}
          names={[t.alRect, t.alObb, t.alPixels]}
          value={v.collision}
          set={(collision) => put({ collision })}
        />
        {field('clearance', 'alClearance', 0)}
        {check ? (
          <div className="so-tools">
            <button
              disabled={!result?.hits.count}
              onClick={() => {
                useWorkspace.getState().selectLayers(result!.hits.ids)
                close()
              }}
            >
              {t.alFind}
            </button>
            <button
              disabled={!result}
              onClick={() => {
                const state = useWorkspace.getState(),
                  tab = current(state)!
                const targets = result!.items
                const all = objects(
                  { ...tab, selected: tab.doc.layers.filter((l) => l.resourceId).map((l) => l.id) },
                  v,
                ).items
                const ids = all
                  .filter((i) =>
                    targets.some(
                      (q) =>
                        Math.hypot(
                          Math.max(0, clearance(i.box, q.box, 'x')),
                          Math.max(0, clearance(i.box, q.box, 'y')),
                        ) <= v.clearance,
                    ),
                  )
                  .flatMap((i) => i.roots.map((l) => l.id))
                state.selectLayers(ids)
                close()
              }}
            >
              {t.alNeighbor}
            </button>
          </div>
        ) : (
          field('check', 'alDetect')
        )}
      </details>
      {result && (v.check || check) && (
        <p className={result.hits.count ? 'al-warning' : ''}>
          {t.alCollisions} · {result.hits.count}
        </p>
      )}
      {evaluation.error && <p role="alert">{evaluation.error}</p>}
      <footer>
        <Toggle label={t.arrPreview} value={live} set={toggle} />
        <button onClick={close}>{check ? t.close : t.cancel}</button>
        {!check && (
          <button className="primary" disabled={!result} onClick={applyAndClose}>
            {t.smartOK}
          </button>
        )}
      </footer>
    </Dialog>
  )
}
