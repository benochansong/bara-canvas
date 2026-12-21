import { Matting, Compared } from './Matting'
import { colors } from '../../engines/matting/settings'
import { configure } from '../../services/matting'
import { useState } from 'react'
import { RotateCcw, ArrowLeftRight } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { update, get, type Session } from '../../stores/refine'
import { display, output, settings, clearProtection } from '../../services/refine'
import {
  defaults,
  views,
  compares,
  diagnostic,
  outputs,
  modes,
  matteOps,
  hasColor,
  type Output,
  type Settings,
  type Brush,
} from '../../engines/refine/model'
import { blocked, layer } from '../../engines/refine/output'
import { Slider } from '../color/Slider'
import { Choice, Flag } from '../color/Controls'
import { modes as ops } from '../../engines/selection/mask'
import { labels } from '../../services/selection'
import { LayerTree } from '../../core/layer/tree'
export const brush = (p: Partial<Brush>) => update({ brush: { ...get()!.brush, ...p } })
function Color({ value, on, name }: { value: string; on: (c: string) => void; name: TextKey }) {
  const t = useText()
  return (
    <label>
      {t[name]}
      <input type="color" value={value} onChange={(e) => on(e.target.value)} />
    </label>
  )
}
function Custom({ v }: { v: Session }) {
  const d = v.display,
    t = useText(),
    [draft, type] = useState<string>()
  const set = (custom: string) =>
    display({ custom, recent: [custom, ...d.recent.filter((x) => x !== custom)].slice(0, 6) })
  return (
    <>
      <Color name="smBGColor" value={d.custom} on={set} />
      <div className="sm-row">
        <input
          aria-label="HEX"
          value={draft ?? d.custom}
          maxLength={7}
          onChange={(e) => {
            const x = e.target.value
            type(x)
            if (/^#?[a-f0-9]{6}$/i.test(x)) set('#' + x.replace('#', ''))
          }}
          onBlur={() => type(undefined)}
        />
        {['R', 'G', 'B'].map((k, j) => (
          <input
            key={k}
            type="number"
            min={0}
            max={255}
            aria-label={k}
            value={parseInt(d.custom.slice(1 + j * 2, 3 + j * 2), 16)}
            onChange={(e) =>
              set(
                d.custom.slice(0, 1 + j * 2) +
                  Math.min(255, Math.max(0, Math.round(+e.target.value)))
                    .toString(16)
                    .padStart(2, '0') +
                  d.custom.slice(3 + j * 2),
              )
            }
          />
        ))}
      </div>
      <div className="sm-row">
        {d.recent.map((x) => (
          <button
            key={x}
            title={t.smCustom + ' ' + x}
            style={{ background: x, width: 24 }}
            onClick={() => set(x)}
          />
        ))}
      </div>
    </>
  )
}
export function ToolSettings({ v }: { v: Session }) {
  const { brush: b, tool } = v,
    t = useText()
  if (tool === 'smHand' || tool === 'smZoom') return <small>{t.smHelp}</small>
  if (tool === 'smFree' || tool === 'smPolygon' || tool === 'smHybrid')
    return (
      <>
        <select
          aria-label={t.smMode}
          value={b.operation}
          onChange={(e) => brush({ operation: e.target.value as Brush['operation'] })}
        >
          {ops.map((k) => (
            <option key={k} value={k}>
              {t[labels[k]]}
            </option>
          ))}
        </select>
        <small>{t.smTrace}</small>
      </>
    )
  const num = (k: keyof Brush, name: TextKey, min = 0, max = 100) => (
    <label>
      {t[name]}
      <input
        aria-label={t[name]}
        type="number"
        min={min}
        max={max}
        value={+b[k]}
        onChange={(e) => brush({ [k]: Math.max(min, Math.min(max, +e.target.value)) })}
      />
    </label>
  )
  return (
    <>
      {tool !== 'smRefine' && !tool.startsWith('mt') && (
        <select
          aria-label={t.smMode}
          value={b.mode}
          onChange={(e) => brush({ mode: e.target.value as Brush['mode'] })}
        >
          {(tool === 'smQuick' ? modes.slice(0, 3) : modes).map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
      )}
      {num('size', 'smSize', 1, 2000)}
      {num('hardness', 'smHard')}
      {num('spacing', 'smSpacing', 1)}
      {tool.startsWith('mt') ? (
        <small>{t.mtScopeHint}</small>
      ) : tool === 'smRefine' ? (
        <>
          {num('strength', 'moStrength')}
          {num('radius', 'moRadius', 1, 250)}
        </>
      ) : tool === 'smQuick' ? (
        <>
          <Flag label="smAll" value={b.all} on={(all) => brush({ all })} />
          <Flag label="smEnhance" value={b.enhance} on={(enhance) => brush({ enhance })} />
        </>
      ) : (
        <>
          {num('opacity', 'smOpacity')}
          {num('flow', 'smFlow')}
          {num('smoothing', 'smSmoothing')}
          {<Flag label="smPressure" value={b.pressure} on={(pressure) => brush({ pressure })} />}
        </>
      )}
    </>
  )
}
function Range({
  k,
  name,
  min = 0,
  max = 100,
  step = 1,
}: {
  k: keyof Settings
  name: TextKey
  min?: number
  max?: number
  step?: number
}) {
  const t = useText(),
    s = get()!.frame.settings
  const set = (v: number, reset = false) => settings({ [k]: v }, reset ? undefined : k)
  return (
    <div
      className="sm-param"
      onPointerDown={() => update({ gesture: undefined })}
      onPointerUp={() => update({ gesture: undefined })}
      onBlur={() => update({ gesture: undefined })}
    >
      <Slider
        name={t[name]}
        min={min}
        max={max}
        step={step}
        value={+s[k]}
        on={(v) => set(step === 1 ? Math.round(v) : v)}
      />
      <button title={t.smReset + ' · ' + t[name]} onClick={() => set(+defaults[k], true)}>
        <RotateCcw />
      </button>
    </div>
  )
}
function toggle(key: keyof Settings, label: TextKey) {
  return (
    <Flag label={label} value={!!get()!.frame.settings[key]} on={(b) => settings({ [key]: b })} />
  )
}
export function Controls({ v }: { v: Session }) {
  const t = useText(),
    { display: d, output: o, frame, tab } = v,
    s = frame.settings,
    l = layer(tab)
  const diag = (key: 'smRadiusMap' | 'smAffected') => (
    <Flag
      label={key}
      value={d.diagnostic === key}
      on={(v) => display({ diagnostic: v ? key : 'smOff' })}
    />
  )
  return (
    <aside>
      <details open>
        <summary>{t.smView}</summary>
        <Choice
          label="moView"
          keys={views}
          value={d.mode}
          on={(mode) => {
            if (mode.startsWith('mt') && !frame.mat?.enabled)
              configure({ enabled: true, mode: 'mtGeneral' })
            display({ mode, before: false, diagnostic: 'smOff' })
          }}
        />
        {d.mode === 'smOnion' && (
          <Slider
            name={t.smTransparency}
            value={d.transparency}
            on={(transparency) => display({ transparency })}
          />
        )}
        {d.mode === 'smOverlay' && (
          <>
            <Color name="smTint" value={d.color} on={(color) => display({ color })} />
            <Slider name={t.smOpacity} value={d.opacity} on={(opacity) => display({ opacity })} />
            <Flag label="smShow" value={d.selected} on={(selected) => display({ selected })} />
            <Flag label="smInverse" value={d.invert} on={(invert) => display({ invert })} />
          </>
        )}
        {d.mode === 'smCustom' && <Custom v={v} />}
        {d.mode === 'moTransparent' && (
          <>
            <Slider
              name={t.smGrid}
              min={3}
              max={48}
              value={d.grid}
              on={(grid) => display({ grid })}
            />
            <Flag label="smLight" value={d.light} on={(light) => display({ light })} />
          </>
        )}
        {d.mode === 'smSplit' && (
          <>
            {frame.mat?.enabled && (
              <>
                <Compared v={v} />
                <Color name="smBGColor" value={d.custom} on={(custom) => display({ custom })} />
              </>
            )}
            <Choice
              label="moCompare"
              keys={compares}
              value={d.split}
              on={(split) => display({ split })}
            />
            <Slider
              name={t.smPosition}
              value={d.position * 100}
              on={(n) => display({ position: n / 100 })}
            />
            <button onClick={() => display({ swap: !d.swap })}>
              <ArrowLeftRight />
              {t.smSwap}
            </button>
          </>
        )}
        <Choice
          label="smAnalysis"
          keys={diagnostic}
          value={d.diagnostic}
          on={(diagnostic) => display({ diagnostic })}
        />
        {(frame.fg.count + frame.bg.count > 0 || v.tool === 'smBrush') && (
          <div className="sm-row">
            <Flag
              label="smProtect"
              value={d.protections}
              on={(protections) => display({ protections })}
            />
            <button onClick={clearProtection}>{t.smClear}</button>
          </div>
        )}
      </details>
      <Matting v={v} />
      <details open={!frame.mat?.enabled}>
        <summary>{t.smDetect}</summary>
        <Range k="radius" name="moRadius" max={250} />
        <div className="sm-row">
          {toggle('smart', 'smSmart')}
          {diag('smRadiusMap')}
        </div>
        {s.smart && (
          <>
            <Range k="min" name="smMin" max={s.max} />
            <Range k="max" name="smMax" min={s.min} max={250} />
            <Range k="sensitivity" name="smSensitivity" />
          </>
        )}
      </details>
      <details open>
        <summary>{t.smGlobal}</summary>
        <Range k="smooth" name="moSmooth" />
        <Range k="feather" name="moFeather" max={250} step={0.1} />
        <Range k="contrast" name="smContrast" />
        <Range k="shift" name="smShift" min={-100} />
        {toggle('thin', 'smFine')}
      </details>
      <details>
        <summary>{t.smCleanup}</summary>
        <Range k="islands" name="smIslands" max={10000} />
        <Range k="holes" name="smHoles" max={10000} />
        <Range k="jagged" name="smJagged" max={30} />
        <Range k="noise" name="smNoise" max={10} />
        <Choice
          label="moMatting"
          keys={matteOps}
          value={s.matte}
          on={(matte) => settings({ matte })}
        />
      </details>
      <details open>
        <summary>{t.smOutput}</summary>
        {colors(frame.mat) && (
          <button onClick={() => configure({ color: 0, halo: 'smOff', spill: false })}>
            {t.smDisable}
          </button>
        )}
        {toggle('decontaminate', 'smSpill')}
        {hasColor(s) && (
          <>
            <Range k="amount" name="smAmount" />
            <Range k="reach" name="moRadius" min={1} />
            {s.decontaminate && (
              <>
                {toggle('luma', 'smLuma')}
                {toggle('safe', 'smSafe')}
              </>
            )}
            {diag('smAffected')}
            <button
              onClick={() => {
                settings({ decontaminate: false, matte: 'smOff' })
                display({ diagnostic: 'smOff' })
              }}
            >
              {t.smDisable}
            </button>
          </>
        )}
        <label>
          {t.smTarget}
          <select
            className="sm-target"
            aria-label={t.smTarget}
            value={o.target}
            onChange={(e) => output({ target: e.target.value as Output['target'] })}
          >
            {outputs.map((k) => {
              const reason = blocked(v, k)
              return (
                <option
                  key={k}
                  disabled={!!reason && reason !== 'smNameError'}
                  title={reason && t[reason]}
                  value={k}
                >
                  {t[k]}
                </option>
              )
            })}
          </select>
        </label>
        {blocked(v) && <small className="sm-warning">{t[blocked(v)!]}</small>}
        {v.existing && o.target !== 'smSelection' && (
          <label>
            {t.smExisting}
            <select
              value={Number(o.replace)}
              onChange={(e) => output({ replace: !!+e.target.value })}
            >
              <option value="0">{t.smCombine}</option>
              <option value="1">{t.smOverwrite}</option>
            </select>
          </label>
        )}
        <Flag label="smAlpha" value={o.finalAlpha} on={(finalAlpha) => output({ finalAlpha })} />
        {(o.target === 'smNew' || o.target === 'smNewMask') && (
          <Flag
            label="moHide"
            value={o.hide}
            disabled={!new LayerTree(tab.doc.layers).allowed(l)}
            on={(hide) => output({ hide })}
          />
        )}
        {['smDoc', 'smDocMask', 'smPNG'].includes(o.target) && (
          <>
            <Flag label="smTrim" value={o.trim} on={(trim) => output({ trim })} />
            <Slider
              name={t.smPadding}
              max={2000}
              value={o.padding}
              on={(padding) => output({ padding: Math.round(padding) })}
            />
            {o.target === 'smPNG' ? (
              <>
                <Slider
                  name={t.smScale}
                  min={1}
                  max={800}
                  value={o.scale}
                  on={(scale) => output({ scale })}
                />
                <label>
                  {t.smFile}
                  <input
                    maxLength={110}
                    value={o.name}
                    onChange={(e) => output({ name: e.target.value })}
                  />
                </label>
              </>
            ) : (
              <>
                <Flag
                  label="smTransparent"
                  value={o.transparent}
                  on={(transparent) => output({ transparent })}
                />
                {!o.transparent && (
                  <Color
                    name="smBGColor"
                    value={o.background}
                    on={(background) => output({ background })}
                  />
                )}
                <Flag
                  label="smResolution"
                  value={o.resolution}
                  on={(resolution) => output({ resolution })}
                />
                <Flag label="smProfile" value={o.profile} on={(profile) => output({ profile })} />
              </>
            )}
          </>
        )}
        {o.target !== 'smMask' && o.target !== 'smSelection' && <small>{t.smRaster}</small>}
      </details>
    </aside>
  )
}
