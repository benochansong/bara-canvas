import { clearStyle } from '../../stores/library'
import { useState } from 'react'
import { X, ChevronDown, ChevronUp, Activity } from 'lucide-react'
import { useWords } from '../../i18n/dynamics'
import { useText } from '../../i18n'
import { activeTool, useDrawing, profile } from '../../stores/drawing'
import { useBrush } from '../../stores/brush'
import {
  useProfiles,
  current,
  applyPen,
  configure,
  panel,
  useTablet,
  useSignal,
} from '../../stores/dynamics'
import { presets } from '../../engines/brush/pressure'
import {
  defaults,
  pens,
  sources,
  modes,
  finishes,
  units,
  type Pen,
  type Channel,
  type Control,
} from '../../engines/brush/profile'
import { pixel } from '../../engines/brush/drawing'
import { Meter, Pad } from './Pad'
import { Select, Flag, Range, Profiles, Calibration, CurveEditor } from './Tablet'
import './panel.css'
export function TabletButtons({ dismiss }: { dismiss: () => void }) {
  const t = useWords()
  return (
    <div className="setting">
      {t.pressure}
      {(['tablet', 'diagnostics'] as const).map((k) => (
        <button
          key={k}
          onClick={() => {
            dismiss()
            panel(k)
          }}
        >
          {t[k]}
        </button>
      ))}
    </div>
  )
}
function SignalNote() {
  const t = useWords(),
    last = useSignal((s) => s.last)
  return <small>{last?.pointerType === 'pen' ? t.missing : t.fallback}</small>
}
function Controls({ k, cells }: { k: Channel; cells: boolean }) {
  const t = useWords(),
    d = current().tools[activeTool()],
    c = d.controls[k]
  const change = (patch: Partial<Control>) =>
    configure({ controls: { ...d.controls, [k]: { ...c, ...patch } } })
  const jitter =
    k === 'size'
      ? t.sizeJitter
      : k === 'angle'
        ? t.angleJitter
        : k === 'roundness'
          ? t.roundnessJitter
          : t.jitter
  return (
    <details className="dy-control">
      <summary>
        {t[k]}
        <em>{c.enabled ? t[c.source] : t.off}</em>
      </summary>
      <Flag
        title={t[k]}
        v={c.enabled}
        set={(enabled) =>
          change({ enabled, source: enabled && c.source === 'off' ? 'pressure' : c.source })
        }
      />
      <fieldset disabled={!c.enabled}>
        <Select
          title={t.source}
          values={sources}
          v={c.source}
          set={(source) => change({ source })}
        />
        <fieldset disabled={c.source === 'off'}>
          <Range
            title={k === 'size' ? t.minimum : t.min}
            max={c.max}
            v={c.min}
            set={(min) => change({ min })}
          />
          <Range title={t.max} min={c.min} v={c.max} set={(max) => change({ max })} />
          <Range title={t.strength} v={c.strength} set={(strength) => change({ strength })} />
          <Select
            title={t.reaction}
            values={presets}
            v={c.curve}
            set={(curve) => change({ curve })}
          />
          <Flag title={t.invert} v={c.invert} set={(invert) => change({ invert })} />
        </fieldset>
        {!(cells && profile().perfect) && (
          <Range title={jitter} v={c.jitter} set={(jitter) => change({ jitter })} />
        )}
      </fieldset>
    </details>
  )
}
function Editing() {
  const t = useWords(),
    tool = activeTool(),
    s = profile(),
    cells = pixel(tool, s)
  const d = current().tools[tool]
  return (
    <>
      <h4>{t.shape}</h4>
      {cells && <small>{t.pixel}</small>}
      <Controls k="size" cells={cells} />
      {!cells && (
        <>
          <Controls k="angle" cells={false} />
          <Controls k="roundness" cells={false} />
          <Controls k="spacing" cells={false} />
          <details>
            <summary>
              {t.rotation} · {t.tilt}
            </summary>
            <div className="dy-row">
              <Flag title={t.tilt} v={d.tilt} set={(tilt) => configure({ tilt })} />
              <Flag title={t.rotation} v={d.rotation} set={(rotation) => configure({ rotation })} />
            </div>
            <Range
              title={t.offset}
              unit="°"
              min={-180}
              max={180}
              v={d.angleOffset}
              set={(angleOffset) => configure({ angleOffset })}
            />
            <Range
              title={t.range}
              unit="°"
              max={360}
              v={d.range}
              set={(range) => configure({ range })}
            />
            <Range
              title={t.angleSmooth}
              v={d.angleSmooth}
              set={(angleSmooth) => configure({ angleSmooth })}
            />
          </details>
        </>
      )}
      <h4>{t.transfer}</h4>
      <Controls k="opacity" cells={cells} />
      <Controls k="flow" cells={cells} />
      <details>
        <summary>
          {t.stabilizer}
          <em>{t[d.mode]}</em>
        </summary>
        <Select
          title={t.stabilizer}
          v={d.mode}
          values={modes}
          set={(mode) => configure({ mode })}
        />
        {d.mode === 'lazy' ? (
          <>
            <Range
              title={t.radius}
              v={d.radius}
              max={300}
              unit="px"
              set={(radius) => configure({ radius })}
            />
            <Range
              title={t.strength}
              v={d.lazyStrength}
              set={(lazyStrength) => configure({ lazyStrength })}
            />
            <Flag title={t.guide} v={d.guide} set={(guide) => configure({ guide })} />
            <Flag title={t.position} v={d.position} set={(position) => configure({ position })} />
          </>
        ) : (
          d.mode !== 'off' && (
            <Range
              title={t.smoothing}
              v={d.smoothing ?? (s.stabilize ? s.smoothing : 0)}
              set={(smoothing) => configure({ smoothing })}
            />
          )
        )}
        {d.mode !== 'off' && (
          <>
            <Flag title={t.catchUp} v={d.catchUp} set={(catchUp) => configure({ catchUp })} />
            <Select
              title={t.release}
              v={d.release}
              values={finishes}
              set={(release) => configure({ release })}
            />
          </>
        )}
      </details>
      <details>
        <summary>
          {t.fade} · {t.taper}
        </summary>
        <Select title={t.unit} v={d.unit} values={units} set={(unit) => configure({ unit })} />
        {d.unit !== 'pressure' &&
          (['fade', 'start', 'end'] as const).map((k) => (
            <Range
              key={k}
              title={t[k]}
              v={d[k]}
              max={5000}
              unit={d.unit === 'dabs' ? '' : 'px'}
              set={(v) => configure({ [k]: v })}
            />
          ))}
        {d.unit === 'pressure' && (
          <Flag
            title={t.taper}
            v={!!(d.start || d.end)}
            set={(b) => configure({ start: b ? 1 : 0, end: 0 })}
          />
        )}
        <Range title={t.strength} v={d.taper} set={(taper) => configure({ taper })} />
        <Range title={t.minimum} v={d.taperSize} set={(taperSize) => configure({ taperSize })} />
        <Range
          title={t.opacity}
          v={d.taperOpacity}
          set={(taperOpacity) => configure({ taperOpacity })}
        />
        <Range title={t.flow} v={d.taperFlow} set={(taperFlow) => configure({ taperFlow })} />
      </details>
      <details>
        <summary>{t.more}</summary>
        <Range
          title={t.speed}
          min={50}
          max={10000}
          v={d.speed}
          unit="px/s"
          set={(speed) => configure({ speed })}
        />
        <label className="dy-row">
          {t.seed}
          <input
            type="number"
            min={0}
            max={2147483647}
            value={d.seed}
            onChange={(e) => configure({ seed: e.target.valueAsNumber })}
          />
        </label>
        <button onClick={() => configure(defaults())}>{t.reset}</button>
      </details>
      <details>
        <summary>{t.curve}</summary>
        <CurveEditor />
        <Calibration />
      </details>
    </>
  )
}
function Body() {
  const t = useWords(),
    txt = useText(),
    { page, warning } = useTablet()
  useProfiles()
  useDrawing()
  useBrush((s) => s.settings)
  const tool = activeTool()
  return (
    <div className="dy-scroll" key={page}>
      <Profiles />
      {warning && <p>{t.storage}</p>}
      {page === 'dynamics' && (
        <>
          <label className="dy-row">
            {txt[tool]}
            <select
              aria-label={t.preset}
              value=""
              onChange={(e) => {
                clearStyle()
                applyPen(e.target.value as Pen)
              }}
            >
              <option disabled value="">
                {t.preset}
              </option>
              {pens.map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
          {tool !== 'magicEraser' ? (
            <>
              <div className="dy-sticky">
                <Pad />
                <Meter />
              </div>
              <SignalNote />
              <Editing />
            </>
          ) : (
            <small>{t.magic}</small>
          )}
        </>
      )}
      {page === 'tablet' && (
        <>
          <CurveEditor />
          <h4>{t.calibration}</h4>
          <Calibration />
          <Pad live />
        </>
      )}
      {page === 'diagnostics' && (
        <>
          <Pad live />
          <Meter full />
          <SignalNote />
        </>
      )}
    </div>
  )
}
export function DynamicsPanel() {
  const t = useWords(),
    page = useTablet((s) => s.page),
    [fold, toggle] = useState<string>('')
  if (!page) return null
  return (
    <aside
      className="dy-panel"
      aria-label={t[page]}
      onKeyDown={(e) => {
        if (e.key === 'Escape') panel('')
      }}
    >
      <header>
        <Activity size={16} />
        <strong>{t[page]}</strong>
        <button aria-label={t.more} onClick={() => toggle(fold === page ? '' : page)}>
          {fold === page ? <ChevronDown /> : <ChevronUp />}
        </button>
        <button aria-label={t.close} onClick={() => panel('')}>
          <X />
        </button>
      </header>
      {fold !== page && (
        <>
          <nav>
            {(['dynamics', 'tablet', 'diagnostics'] as const).map((k) => (
              <button key={k} aria-pressed={k === page} onClick={() => panel(k)}>
                {t[k]}
              </button>
            ))}
          </nav>
          <Body />
        </>
      )}
    </aside>
  )
}
