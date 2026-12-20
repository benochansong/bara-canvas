import { useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useText, type TextKey } from '../../i18n'
import { configFor, saveConfig } from '../../stores/alignment'
import { settings, configure } from '../../stores/precision'
import { move, setting } from '../../engines/transform/session'
import { colors, presets, schema, switches, type SnapConfig } from '../../engines/alignment/config'
import { units } from '../../engines/precision/model'
import { Choice, Presets, useFields } from '../precision/Fields'
const labels: TextKey[] = [
  'snapEnabled',
  'smartGuides',
  'alEdge',
  'alCenterSnap',
  'alCorner',
  'alPivot',
  'alGroup',
  'precSelection',
  'precSnapGuide',
  'precSnapGrid',
  'precSnapPixel',
  'alHalf',
  'alMargins',
  'precSafe',
  'alIntersect',
  'alAngle',
  'alGap',
  'precPolar',
  'precIso',
  'precSaved',
  'alMargin',
  'precCenter',
  'alLocked',
  'alEffects',
  'alStroke',
  'alVisible',
  'alDistance',
  'alSticky',
  'alPath',
]
const colorLabels: TextKey[] = [
  'alGuideColor',
  'alCenterSnap',
  'alGap',
  'precSnap',
  'alLabel',
  'alText',
  'alKey',
  'alDetect',
]
export function Settings({ close }: { close: () => void }) {
  const t = useText()
  const [c, set] = useState(() => {
    const p = settings().prefs
    return { ...configFor(move().settings, p), grid: p.snapGrid, guides: p.snapGuide }
  })
  const put = (p: Partial<SnapConfig>) => set({ ...c, ...p })
  const field = useFields(c, put)
  const valid = schema.safeParse(c).success
  function save() {
    saveConfig(c)
    setting({
      snapEnabled: c.snap,
      smartGuides: c.smart,
      snapPixels: c.pixel,
      angleStep: c.angleStep,
      nudge: c.nudge,
      bigNudge: c.bigNudge,
      guideColor: c.lineColor,
      snapDistance: c.tolerance,
      minAlpha: c.threshold,
    })
    configure({
      snap: c.snap,
      snapGrid: c.grid,
      snapGuide: c.guides,
      snapDocument: c.canvas || c.canvasCenter,
      snapPixel: c.pixel,
      tolerance: c.tolerance,
    })
    close()
  }
  return (
    <Dialog title={t.alSettings} dismiss={close} className="so-dialog prec-form al-settings">
      <Presets id="alSnapPreset" built={presets()} v={c} set={set} schema={schema} />
      <div className="pr-fields">
        {field('tolerance', 'alTolerance', 1, 30)}
        {field('release', 'alRelease', 1, 90)}
        {switches.map((k, i) => field(k, labels[i]!))}
        {field('threshold', 'alThreshold', 1, 255)}
        <Choice
          label={t.alOver}
          value={c.override}
          items={['Control', 'Shift', 'Backquote'] as const}
          names={['Ctrl / ⌘', 'Shift', '`']}
          set={(override) => put({ override })}
        />
      </div>
      <h4>{t.alPriority}</h4>
      <div className="pr-fields">
        {field('guidePriority', 'alPriorityGuide', 0, 10)}
        {field('objectPriority', 'alPriorityObj', 0, 10)}
        {field('gridPriority', 'alPriorityGrid', 0, 10)}
        {field('angleStep', 'alStep', 0.1, 180)}
      </div>
      <div className="so-tools">
        {[1, 5, 10, 15, 22.5, 30, 45, 60, 90].map((angleStep) => (
          <button key={angleStep} onClick={() => put({ angleStep })}>
            {angleStep}°
          </button>
        ))}
      </div>
      <h4>{t.alNudge}</h4>
      <Choice label={t.precUnit} items={units} value={c.unit} set={(unit) => put({ unit })} />
      <div className="pr-fields">
        {field('nudge', 'alNudge', 0.00001, 1000)}
        <label>
          Shift + {t.alNudge}
          <input
            type="number"
            step="any"
            value={c.bigNudge}
            onChange={(e) => put({ bigNudge: +e.target.value })}
          />
        </label>
      </div>
      <div className="so-tools">
        {[0.1, 0.5, 1, 2, 5, 8, 10, 16].map((nudge) => (
          <button key={nudge} onClick={() => put({ nudge })}>
            {nudge}
          </button>
        ))}
      </div>
      <h4>{t.smartGuides}</h4>
      <div className="pr-fields">
        {colors.map((k, i) => field(k, colorLabels[i]!))}
        {field('font', 'precFont', 8, 32)}
        {field('opacity', 'precOpacity', 10, 100, 100)}
      </div>
      {!valid && <p role="alert">{t.precInvalid}</p>}
      <footer>
        <button onClick={close}>{t.cancel}</button>
        <button className="primary" disabled={!valid} onClick={save}>
          {t.smartOK}
        </button>
      </footer>
    </Dialog>
  )
}
