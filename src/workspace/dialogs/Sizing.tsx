import { useState } from 'react'
import { z } from 'zod'
import { ArrowLeftRight } from 'lucide-react'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { Canvas } from '../viewport/Canvas'
import { useInk } from '../panels/Dock'
import { useImage, openImage, work } from '../../engines/image/controller'
import { canvasSize, resizedDocument } from '../../engines/image/geometry'
import { plans, processSize } from '../../engines/image/processing'
import { filters, type Filter } from '../../engines/image/filters'
import {
  fits,
  fromPixels,
  ratio,
  ratioValue,
  ratios,
  resolutions,
  resizeAxis,
  roundSize,
  singleMB,
  size,
  sizes,
  swapped,
  toPixels,
  units,
  power,
  type Fit,
  type Unit,
} from '../../engines/image/units'
import { sideLimit } from '../../engines/file/registry'
import { validSize, type RasterDocument } from '../../core/document/model'
import { resources } from '../../services/resources'
import type { Tab } from '../../stores/workspace'
import type { Size } from '../../core/types/geometry'
import { Num, Choice, Dimensions, Toggle } from './Fields'
import { Progress, Failure } from './Work'

export const colors = [
  'transparent',
  'white',
  'black',
  'foreground',
  'background',
  'customColor',
] as const
export type Color = (typeof colors)[number]
export function fillColor(key: Color, custom: string) {
  const { foreground, background } = useInk.getState()
  return {
    transparent: undefined,
    white: '#ffffff',
    black: '#000000',
    foreground,
    background,
    customColor: custom,
  }[key]
}
const profile = z.object({
  name: z.string().trim().min(1).max(54),
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(units),
  ppi: z.number().positive(),
  method: z.enum(filters),
  fit: z.enum(fits),
  bake: z.boolean(),
  linear: z.boolean(),
})
type Profile = z.infer<typeof profile>
const store = 'bara.sizes.1'
function saved(): Profile[] {
  try {
    return z
      .array(profile)
      .max(100)
      .parse(JSON.parse(localStorage.getItem(store) ?? '[]'))
  } catch {
    return []
  }
}
export function Sizing({ tab, canvas }: { tab: Tab; canvas: boolean }) {
  const t = useText(),
    doc = tab.doc,
    busy = useImage((s) => !!s.worker)
  const original = size(doc.width, doc.height)
  const [value, set] = useState(original),
    [unit, setUnit] = useState<Unit>(units.find((u) => u === doc.metadata.displayUnit) ?? 'px'),
    [ppi, res] = useState(doc.resolution),
    [ppcm, metric] = useState(false)
  const [lock, setLock] = useState(!canvas),
    [preset, choose] = useState(''),
    [name, aspect] = useState('originalRatio'),
    [custom, customize] = useState(original)
  const [enabled, enable] = useState(true),
    [bake, pixels] = useState(false),
    [method, filter] = useState<Filter>('autoFilter'),
    [linear, light] = useState(false),
    [fit, mode] = useState<Fit>('stretchImage')
  const [relative, relativeTo] = useState(false),
    [anchor, pin] = useState(4),
    [color, fill] = useState<Color>('transparent'),
    [hex, paint] = useState('#ffffff')
  const [profiles, save] = useState(saved),
    [nickname, rename] = useState(''),
    [invalid, bad] = useState(false)
  const active = preset.startsWith('p') ? profiles[Number(preset.slice(1))] : undefined
  const output = roundSize(enabled ? value : original)
  const fixedRatio = ratioValue(name, original, custom)
  const density = canvas ? doc.resolution : ppi
  const valid =
    validSize(output, sideLimit()) &&
    density > 0 &&
    density <= 100000 &&
    (!lock || (fixedRatio > 0 && Number.isFinite(fixedRatio)))
  const usePixels = enabled && bake && !canvas
  let preview: RasterDocument | undefined
  let peak = resources.bytes(doc) / 1048576 + singleMB(output) * 2
  try {
    if (valid) {
      if (usePixels) {
        const entries = plans(doc, output, fit)
        peak +=
          entries.reduce((m, v) => m + singleMB(v.target), 0) +
          Math.max(0, ...entries.map((v) => 2 * singleMB(v.source) + singleMB(v.target))) +
          10
      }
      preview = canvas
        ? canvasSize(doc, output, anchor, fillColor(color, hex))
        : resizedDocument(doc, output, fit, density)
    }
  } catch {
    preview = undefined
  }
  const finish = () => openImage()
  function apply() {
    if (!preview || busy) return
    const target = preview
    void work(tab, async (signal, tick, created) => {
      const result = usePixels
        ? await processSize(doc, output, fit, density, method, linear, signal, tick, created)
        : target
      if (result === doc) return
      return {
        doc: { ...result, metadata: { ...result.metadata, displayUnit: unit } },
        action: canvas
          ? color === 'transparent'
            ? 'canvasSize'
            : 'canvasExtension'
          : usePixels
            ? 'resampleImage'
            : !enabled
              ? 'changePPI'
              : 'size',
      }
    })
  }
  function reset() {
    set(original)
    setUnit(units.find((u) => u === doc.metadata.displayUnit) ?? 'px')
    res(doc.resolution)
    setLock(!canvas)
    aspect('originalRatio')
    enable(true)
    pixels(false)
    light(false)
    filter('autoFilter')
    mode('stretchImage')
    metric(false)
    pin(4)
    fill('transparent')
    relativeTo(false)
    choose('')
    customize(original)
    rename('')
    paint('#ffffff')
  }
  function editAxis(axis: keyof Size, v: number) {
    const n = toPixels(v, unit, ppi, original[axis]) + (relative ? original[axis] : 0)
    if (!enabled && !canvas) {
      if (n > 0) res((ppi * original[axis]) / n)
    } else set(resizeAxis(value, axis, n, lock ? fixedRatio : 0))
  }
  function changePPI(v: number) {
    const next = ppcm ? v * 2.54 : v
    if (enabled && !['px', 'percentUnit'].includes(unit) && ppi > 0 && next > 0)
      set(size((value.width * next) / ppi, (value.height * next) / ppi))
    res(next)
  }
  function load(k: string) {
    choose(k)
    enable(true)
    relativeTo(false)
    const p = profiles[Number(k.slice(1))]
    if (k.startsWith('p') && p) {
      set(size(p.width, p.height))
      res(p.ppi)
      setUnit(p.unit)
      filter(p.method)
      mode(p.fit)
      pixels(p.bake)
      light(p.linear)
      rename(p.name)
    } else {
      const s = sizes[Number(k)]
      if (!s || !k) return
      set(size(s.width, s.height))
      setUnit(s.group === 'printPreset' ? 'mm' : 'px')
      if (s.group === 'printPreset') res(300)
      mode(s.group === 'texturePreset' ? 'padImage' : 'stretchImage')
      pixels(s.group === 'artPreset')
      filter(s.group === 'artPreset' ? 'nearest' : 'autoFilter')
    }
    setLock(false)
  }
  function updateProfiles(op: 'save' | 'rename' | 'delete' | 'duplicate') {
    try {
      const next = profiles.slice(),
        index = active ? next.indexOf(active) : -1
      if (op === 'delete') next.splice(index, 1)
      else {
        let n = nickname.trim()
        if (op === 'duplicate') n = active!.name + ' ' + (next.length + 1)
        if (next.some((v) => v.name === n && (op !== 'rename' || v !== active))) throw Error()
        const entry = profile.parse(
          op === 'rename' || op === 'duplicate'
            ? { ...active, name: n }
            : { name: n, ...value, unit, ppi, method, fit, bake, linear },
        )
        if (op === 'rename') next[index] = entry
        else next.push(entry)
      }
      if (next.length > 100) throw Error()
      localStorage.setItem(store, JSON.stringify(next))
      save(next)
      bad(false)
      choose(op === 'delete' ? '' : 'p' + (op === 'rename' ? index : next.length - 1))
      rename(op === 'delete' ? '' : next[op === 'rename' ? index : next.length - 1]!.name)
    } catch {
      bad(true)
    }
  }
  const predicted = preview ?? output
  return (
    <Dialog title={canvas ? t.canvasSize : t.size} dismiss={busy ? undefined : finish}>
      <div className="image-form">
        <div className="image-preview">
          <div className="size-preview">
            {preview && <Canvas session={'size-' + tab.session} doc={preview} />}
          </div>
          <small>
            {t.currentSize} · <Dimensions value={doc} /> · {singleMB(doc).toFixed(2)} MiB
          </small>
          <strong>
            {t.newSize} · <Dimensions value={predicted} />
          </strong>
          <small>
            {t.physicalPrint} · {(predicted.width / density).toFixed(2)} ×{' '}
            {(predicted.height / density).toFixed(2)} in
          </small>
          <small>
            {singleMB(predicted).toFixed(2)} MiB RGBA · {t.estimatedPeak} ≈ {Math.ceil(peak)} MiB
          </small>
          {peak > 512 && <small className="warning">{t.memoryNotice}</small>}
          {!preview && (
            <span role="alert">{valid ? t.tooLarge : t.invalidSize + ' ' + sideLimit()}</span>
          )}
          {canvas && (value.width < doc.width || value.height < doc.height) && (
            <small>{t.clipNotice}</small>
          )}
          <small>
            {canvas ? t.canvasHint : !enabled ? t.resHint : bake ? t.pixelHint : t.sourceHint}
          </small>
          {!canvas && <small>{t.ppiHint}</small>}
          {canvas && (
            <div className="reference anchors" aria-label={t.anchorPoint}>
              {Array.from({ length: 9 }, (_, i) => (
                <button
                  key={i}
                  title={t.anchorPoint + ' ' + i}
                  aria-pressed={anchor === i}
                  onClick={() => pin(i)}
                >
                  {'↖↑↗←•→↙↓↘'[i]}
                </button>
              ))}
            </div>
          )}
        </div>
        <fieldset disabled={busy} className="image-fields">
          {!canvas && (
            <label>
              {t.preset}
              <select aria-label={t.preset} value={preset} onChange={(e) => load(e.target.value)}>
                <option value="">{t.custom}</option>
                {Array.from(new Set(sizes.map((s) => s.group))).map((k) => (
                  <optgroup key={k} label={t[k]}>
                    {sizes.map((s, i) =>
                      s.group === k ? (
                        <option key={i} value={i}>
                          {s.name}
                        </option>
                      ) : null,
                    )}
                  </optgroup>
                ))}
                <optgroup label={t.userSizes}>
                  {profiles.map((v, i) => (
                    <option key={i} value={'p' + i}>
                      {v.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          )}
          {(['width', 'height'] as const).map((axis) => (
            <Num
              key={axis}
              name={axis}
              disabled={!enabled && ['px', 'percentUnit'].includes(unit)}
              value={fromPixels(
                (enabled ? value : original)[axis] - (relative ? original[axis] : 0),
                unit,
                density,
                original[axis],
              )}
              on={(v) => editAxis(axis, v)}
            />
          ))}
          <Choice name="unitChoice" items={units} value={unit} on={setUnit} />
          {canvas ? (
            <>
              <Toggle name="relativeSize" value={relative} on={relativeTo} />
              <Choice name="extensionColor" items={colors} value={color} on={fill} />
              {color === 'customColor' && (
                <input
                  aria-label={t.customColor}
                  type="color"
                  value={hex}
                  onChange={(e) => paint(e.target.value)}
                />
              )}
            </>
          ) : (
            <>
              <div className="image-inline">
                <Toggle
                  name="lockRatio"
                  value={lock}
                  on={(v) => {
                    if (v) {
                      if (name === 'freeRatio') {
                        aspect('customRatio')
                        customize(value)
                      } else set(resizeAxis(value, 'width', value.width, fixedRatio))
                    }
                    setLock(v)
                  }}
                  disabled={!enabled}
                />
                <button
                  title={t.swapSize}
                  aria-label={t.swapSize}
                  disabled={!enabled}
                  onClick={() => {
                    set(swapped(value))
                    customize(swapped(value))
                    aspect('customRatio')
                  }}
                >
                  <ArrowLeftRight />
                </button>
              </div>
              <Choice
                name="aspect"
                items={ratios}
                value={lock ? name : 'freeRatio'}
                disabled={!enabled}
                on={(k) => {
                  aspect(k)
                  setLock(k !== 'freeRatio')
                  set(resizeAxis(value, 'width', value.width, ratioValue(k, original, custom)))
                }}
              />
              {lock && name === 'customRatio' && (
                <div className="image-inline">
                  {(['width', 'height'] as const).map((axis) => (
                    <Num
                      key={axis}
                      name={axis}
                      id={'ratio-' + axis}
                      value={custom[axis]}
                      on={(v) => {
                        const c = { ...custom, [axis]: v }
                        customize(c)
                        if (ratio(c) > 0) set(resizeAxis(value, 'width', value.width, ratio(c)))
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="image-inline">
                <Num name="resolution" value={ppcm ? ppi / 2.54 : ppi} on={changePPI} />
                <select
                  aria-label="PPI / PPCM"
                  value={ppcm ? 'PPCM' : 'PPI'}
                  onChange={(e) => metric(e.target.value === 'PPCM')}
                >
                  <option>PPI</option>
                  <option>PPCM</option>
                </select>
                <select
                  aria-label="PPI"
                  value=""
                  onChange={(e) => changePPI(Number(e.target.value) / (ppcm ? 2.54 : 1))}
                >
                  <option disabled value="">
                    …
                  </option>
                  {resolutions.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </div>
              <Toggle name="resampleOn" value={enabled} on={enable} />
              {enabled && (
                <>
                  <Choice name="fitMode" items={fits} value={fit} on={mode} />
                  <Toggle name="bakeImage" value={bake} on={pixels} />
                  <Choice
                    name="transformQuality"
                    items={filters}
                    value={method}
                    on={(v) => {
                      filter(v)
                      pixels(true)
                    }}
                  />
                  {bake && <Toggle name="linearLight" value={linear} on={light} />}
                  <details>
                    <summary>
                      {t.texturePreset} · {t.userSizes}
                    </summary>
                    <small>{t.filterHelp}</small>
                    <div className="image-inline wrap">
                      {(['nearPower', 'nextPower', 'prevPower', 'squareTexture'] as const).map(
                        (k) => (
                          <button
                            key={k}
                            onClick={() => {
                              const n = Math.max(value.width, value.height)
                              set(
                                k === 'squareTexture'
                                  ? size(n, n)
                                  : size(power(value.width, k), power(value.height, k)),
                              )
                              setLock(false)
                            }}
                          >
                            {t[k]}
                          </button>
                        ),
                      )}
                      <input
                        aria-label={t.presetName}
                        placeholder={t.presetName}
                        value={nickname}
                        onChange={(e) => rename(e.target.value)}
                      />
                      <button disabled={!valid} onClick={() => updateProfiles('save')}>
                        {t.saveSize}
                      </button>
                      {active && (
                        <>
                          <button onClick={() => updateProfiles('rename')}>{t.renameSize}</button>
                          <button onClick={() => updateProfiles('duplicate')}>{t.copySize}</button>
                          <button onClick={() => updateProfiles('delete')}>{t.deleteSize}</button>
                        </>
                      )}
                      <button onClick={reset}>{t.sizeDefault}</button>
                      {invalid && <span role="alert">{t.invalidWorkspace}</span>}
                    </div>
                  </details>
                </>
              )}
            </>
          )}
        </fieldset>
      </div>
      <Failure />
      <Progress />
      <footer>
        <button disabled={busy} onClick={reset}>
          {t.resetSize}
        </button>
        <button onClick={() => (busy ? useImage.getState().worker?.abort() : finish())}>
          {t.cancel}
        </button>
        <button disabled={busy || !preview} className="primary" onClick={apply}>
          {t.applySize}
        </button>
      </footer>
    </Dialog>
  )
}
