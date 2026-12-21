import { useState, useRef, type PointerEvent } from 'react'
import { Pipette, Copy, Trash2, ArrowUp, ArrowDown, Plus, Minus, Star } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useRange, update, range, addPalette, persist } from '../../stores/range'
import { add, change, recipe, tool, updateSample } from '../../services/range'
import { hex, fromHex, type RGBA } from '../../engines/color/space'
import { color } from '../../engines/range/membership'
import { channels, remap, type Channel, type Swatch } from '../../engines/range/settings'
import { preset, presets, withoutPosition, type Preset } from '../../engines/range/presets'
import { Flag } from '../color/Controls'
import { Slider } from '../color/Slider'
const nums = (v: number[]) => v.map((n) => +n.toFixed(1)).join(' ')
export const info = (p: RGBA) =>
  'RGB ' + p.slice(0, 3).join(' ') + ' · A ' + p[3] + ' · Lab ' + nums(color(p).lab)
export function Inspect({ rgba }: { rgba: RGBA }) {
  const t = useText(),
    p = color(rgba).polar
  return (
    <div className="cr-inspect">
      <i style={{ background: hex(rgba) }} />
      <div>
        <b>{hex(rgba)}</b> · {info(rgba)}
        <div>
          H {p.h === null ? '—' : Math.round(p.h) + '°'} · HSV {nums([p.s, p.v])} · HSL{' '}
          {nums([p.sl, p.l])}
        </div>
      </div>
      <button title={t.crCopy} onClick={() => void copyColor(rgba)}>
        <Copy />
      </button>
    </div>
  )
}
async function copyColor(rgba: RGBA) {
  try {
    await navigator.clipboard.writeText(hex(rgba))
    update({ note: 'crCopied' })
  } catch {
    update({ error: 'cwCopyError' })
  }
}
export function Droppers() {
  const t = useText(),
    { tool, marks } = useRange()
  return (
    <div className="cr-tools">
      {(['crPick', 'crPlus', 'crMinus'] as const).map((k, i) => (
        <button
          aria-label={t[k]}
          title={t[k]}
          key={k}
          aria-pressed={tool === k}
          onClick={() => update({ tool: k })}
        >
          <Pipette />
          {i === 1 ? <Plus /> : i === 2 ? <Minus /> : null}
        </button>
      ))}
      <Flag label="crMark" value={marks} on={(marks) => update({ marks })} />
    </div>
  )
}
export function Samples() {
  const { samples, index } = useRange(),
    s = samples[index],
    t = useText()
  function move(j: number) {
    const next = samples.slice()
    next.splice(index, 1)
    next.splice(j, 0, s!)
    change({}, next, { index: j })
  }
  const edit = (patch: Partial<Swatch>) => updateSample(patch)
  return (
    <>
      <div className="cr-row">
        <strong>
          {t.crColors} · {samples.length}/64
        </strong>
        <button disabled={!samples.length} onClick={() => change({}, [])}>
          {t.crClear}
        </button>
      </div>
      <div className="cr-list">
        {samples.map((p, i) => (
          <button
            key={p.id}
            aria-pressed={i === index}
            onClick={() => update({ index: i })}
            title={info(p.rgba)}
            style={{ opacity: p.enabled ? 1 : 0.5 }}
          >
            <i style={{ background: hex(p.rgba) }} />
            <b style={{ color: p.exclude ? '#ff8866' : '#54c8ff' }}>
              {p.exclude ? '−' : '+'}
              {i + 1}
            </b>{' '}
            {p.name || hex(p.rgba)}{' '}
            <small>
              {p.x}, {p.y} · {p.size}px · {Math.round(p.weight * 100)}%
            </small>
          </button>
        ))}
      </div>
      {s ? (
        <>
          <Inspect rgba={s.rgba} />
          <label>
            {t.lpName}
            <input maxLength={60} value={s.name} onChange={(e) => edit({ name: e.target.value })} />
          </label>
          <label>
            {t.crSample}
            <input
              type="color"
              value={hex(s.rgba)}
              onChange={(e) => {
                const rgba = fromHex(e.target.value)
                rgba[3] = s.rgba[3]
                edit({ rgba })
              }}
            />
          </label>
          <Slider
            name={t.crWeight + ' %'}
            value={s.weight * 100}
            on={(v) => edit({ weight: v / 100 })}
          />
          <div className="cr-row">
            <Flag label="crEnabled" value={s.enabled} on={(enabled) => edit({ enabled })} />
            <Flag label="crExclude" value={s.exclude} on={(exclude) => edit({ exclude })} />
          </div>
          <div className="cr-row">
            <button aria-label={t.crUp} disabled={!index} onClick={() => move(index - 1)}>
              <ArrowUp />
            </button>
            <button
              aria-label={t.crDown}
              disabled={index === samples.length - 1}
              onClick={() => move(index + 1)}
            >
              <ArrowDown />
            </button>
            <button
              aria-label={t.crDuplicate}
              onClick={() =>
                change({}, [...samples, { ...s, id: crypto.randomUUID() }], {
                  index: samples.length,
                })
              }
            >
              <Copy />
            </button>
            <button
              aria-label={t.crDelete}
              onClick={() =>
                change(
                  {},
                  samples.filter((v) => v !== s),
                )
              }
            >
              <Trash2 />
            </button>
            <button onClick={() => addPalette([hex(s.rgba)])}>{t.crSwatch}</button>
          </div>
          <p>{t.crClearHint}</p>
        </>
      ) : (
        <p>{t.crHint}</p>
      )}
    </>
  )
}
export function Histogram() {
  const { result: v, options: o } = useRange(),
    t = useText()
  const [ch, set] = useState<Channel>('crRGB'),
    [log, toggle] = useState(true),
    [cursor, hover] = useState<number>()
  const which = useRef<'lo' | 'hi' | undefined>(undefined)
  if (!v) return null
  const k = o.mode === 'crAlpha' ? 'crOpacity' : (o.limit?.channel ?? ch)
  const bins = v.bins[k],
    max = bins.length - 1,
    peak = Math.max(1, ...bins)
  const lo = o.limit?.channel === k ? o.limit.lo : 0,
    hi = o.limit?.channel === k ? o.limit.hi : max
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(),
      x = Math.max(0, Math.min(max, Math.round(((e.clientX - b.left) * max) / b.width)))
    hover(x)
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      which.current = Math.abs(x - lo) < Math.abs(x - hi) ? 'lo' : 'hi'
    }
    if (which.current)
      change({
        limit: {
          channel: k,
          lo: which.current === 'lo' ? Math.min(hi, x) : lo,
          hi: which.current === 'hi' ? Math.max(lo, x) : hi,
        },
      })
  }
  const height = (n: number) => 52 * (log ? Math.log1p(n) / Math.log1p(peak) : n / peak)
  return (
    <div className="cr-hist">
      <div className="cr-row">
        <select
          aria-label={t.crBins}
          value={k}
          disabled={o.mode === 'crAlpha'}
          onChange={(e) => {
            set(e.target.value as Channel)
            change({ limit: undefined })
          }}
        >
          {channels.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
        <Flag label="crLog" value={log} on={toggle} />
        <button onClick={() => change({ limit: undefined })}>{t.crReset}</button>
      </div>
      <svg
        aria-label={t.crHistogram}
        viewBox={'-2 0 ' + (max + 4) + ' 60'}
        preserveAspectRatio="none"
        onPointerDown={move}
        onPointerMove={move}
        onPointerUp={() => (which.current = undefined)}
        onLostPointerCapture={() => (which.current = undefined)}
        onPointerLeave={() => hover(undefined)}
      >
        <rect x={lo} y={0} width={hi - lo + 1} height={58} fill="#8875ff30" />
        {Array.from(bins, (n, i) => (
          <line
            key={i}
            x1={i}
            x2={i}
            y1={56}
            y2={56 - height(n)}
            stroke={
              k === 'crHueBin'
                ? 'hsl(' + i + ' 70% 62%)'
                : k === 'crRed'
                  ? '#fc807b'
                  : k === 'crGreenChannel'
                    ? '#64d691'
                    : '#88bfff'
            }
          />
        ))}
        {[lo, hi].map((x, i) => (
          <path key={i} d={'M' + x + ' 0v59m-4 0h8l-4 -7z'} stroke="#d0bdff" fill="#bdafff" />
        ))}
      </svg>
      <small>
        {lo} – {hi} · {cursor === undefined ? t.crHistogram : cursor + ' · ' + bins[cursor] + ' px'}
        {o.limit ? ' •' : ''}
      </small>
    </div>
  )
}
export function Analysis() {
  const { options: o, result: v } = useRange(),
    t = useText()
  if (!v) return null
  return (
    <>
      <h3>{t.crPalette}</h3>
      <Slider
        name={t.crCount}
        min={1}
        max={32}
        value={o.count}
        on={(n) => change({ count: Math.round(n) })}
      />
      <div className="cr-row">
        {[4, 6, 8, 12, 16].map((count) => (
          <button key={count} aria-pressed={o.count === count} onClick={() => change({ count })}>
            {count}
          </button>
        ))}
        <button onClick={() => addPalette(v.palette.map((s) => hex(s.rgba)))}>
          {t.crSavePalette}
        </button>
      </div>
      <p>{t.crHint}</p>
      {v.palette.map((s, i) => (
        <div className="cr-chip" key={i}>
          <button title={info(s.rgba)} onClick={(e) => add(s, s.rgba, tool(e))}>
            <i style={{ background: hex(s.rgba) }} />
            <b>{hex(s.rgba)}</b>
            <small>
              {s.count} px · {((100 * s.count) / v.visible).toFixed(1)}%
            </small>
          </button>
          <button title={t.crCopy} onClick={() => void copyColor(s.rgba)}>
            <Copy />
          </button>
          <button title={t.crSwatch} onClick={() => addPalette([hex(s.rgba)])}>
            <Plus />
          </button>
        </div>
      ))}
      <p>
        {t.crVisible} {v.visible.toLocaleString()}
        <br />
        {t.crAlphaSum} {Math.round(v.sumAlpha / 255).toLocaleString()}
      </p>
    </>
  )
}
export function choosePreset(id: string) {
  if (!id) {
    update({ selected: '' })
    return
  }
  const { tab, options, presets: custom } = range()
  if (!tab) return
  const common = presets[+id],
    value = custom.find((v) => v.name === id.slice(1))?.value
  if (common)
    change({ ...common, source: options.source, effects: options.effects }, [], { selected: id })
  else if (value) change(value.settings, remap(value, tab.doc), { selected: id })
}
export function PresetList() {
  const { selected, presets: custom } = useRange(),
    t = useText()
  return (
    <select aria-label={t.crPreset} value={selected} onChange={(e) => choosePreset(e.target.value)}>
      <option value="">{t.crLatest}</option>
      {custom
        .slice()
        .sort((a, b) => Number(b.favorite) - Number(a.favorite))
        .map((p) => (
          <option key={p.name} value={'@' + p.name}>
            {p.favorite ? '★ ' : ''}
            {p.name}
          </option>
        ))}
      {presets.map((_, i) => (
        <option key={i} value={i}>
          {t[('crPreset' + i) as TextKey]}
        </option>
      ))}
    </select>
  )
}
export function Library() {
  const t = useText(),
    { presets: custom, selected } = useRange(),
    active = custom.find((v) => '@' + v.name === selected)
  const [name, set] = useState(''),
    [ignore, drop] = useState(false)
  const next = name.trim(),
    valid = !!next && !custom.some((v) => v.name === next)
  function store(presets: Preset[], pick = '') {
    const old = range().presets
    update({ presets, error: undefined })
    if (!persist()) {
      update({ presets: old })
      return
    }
    update({ note: 'crSaved', selected: pick })
    set('')
  }
  function save(v: Preset) {
    if (custom.length >= 64 || custom.some((p) => p.name === v.name)) {
      update({ error: 'crInvalid' })
      return
    }
    store([...custom, v], '@' + v.name)
  }
  return (
    <>
      <h3>{t.crPresets}</h3>
      <label>
        {t.lpName}
        <input maxLength={60} value={name} onChange={(e) => set(e.target.value)} />
      </label>
      <Flag label="crIgnore" value={ignore} on={drop} />
      <div className="cr-row">
        <button
          className="primary"
          disabled={!valid}
          onClick={() =>
            save({
              name: next,
              favorite: false,
              value: ignore ? withoutPosition(recipe()) : recipe(),
            })
          }
        >
          {t.crSave}
        </button>
        <button
          disabled={!valid || !active}
          onClick={() =>
            store(
              custom.map((v) => (v === active ? { ...v, name: next } : v)),
              '@' + next,
            )
          }
        >
          {t.crRename}
        </button>
        <button
          disabled={!valid}
          onClick={() => save({ name: next, favorite: false, value: active?.value ?? recipe() })}
        >
          {t.crDuplicate}
        </button>
      </div>
      <div className="cr-row">
        <button
          onClick={() => {
            const url = URL.createObjectURL(
              new Blob(
                [
                  JSON.stringify({
                    name: next || active?.name || t.crTitle,
                    value: recipe(),
                    favorite: !!active?.favorite,
                  }),
                ],
                { type: 'application/json' },
              ),
            )
            const a = document.createElement('a')
            a.href = url
            a.download = 'BARA-color-range.json'
            a.click()
            setTimeout(() => URL.revokeObjectURL(url), 2000)
          }}
        >
          {t.crExport}
        </button>
        <label className="cr-file">
          {t.crImport}
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!f) return
              try {
                if (f.size > 262144) throw Error()
                const v = preset.parse(JSON.parse(await f.text()))
                save({ ...v, name: next || v.name })
              } catch {
                update({ error: 'crInvalid' })
              }
            }}
          />
        </label>
      </div>
      {custom.map((p) => (
        <div className="cr-chip" key={p.name}>
          <button aria-pressed={active === p} onClick={() => choosePreset('@' + p.name)}>
            {p.name}
          </button>
          <button
            aria-pressed={p.favorite}
            aria-label={t.crFavorite}
            onClick={() =>
              store(
                custom.map((v) => (v === p ? { ...v, favorite: !p.favorite } : v)),
                selected,
              )
            }
          >
            <Star />
          </button>
          <button aria-label={t.crDelete} onClick={() => store(custom.filter((v) => v !== p))}>
            <Trash2 />
          </button>
        </div>
      ))}
    </>
  )
}
