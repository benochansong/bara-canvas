import { useState } from 'react'
import { ArrowLeftRight, TriangleAlert } from 'lucide-react'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { useWorkspace } from '../../stores/workspace'
import {
  createDocument,
  estimatedMiB,
  validSize,
  type Background,
  type RasterDocument,
} from '../../core/document/model'
import { factor, type Unit } from '../../engines/image/units'
import { presets, presetResolution, type PresetKey } from '../../core/document/presets'
import { sideLimit } from '../../engines/file/registry'

interface Props {
  dismiss: () => void
}
let counter = 1
export function NewDocument({ preset, dismiss }: Props & { preset: PresetKey }) {
  const t = useText()
  const add = useWorkspace((s) => s.add)
  const [name, setName] = useState(t.untitled + '-' + counter)
  const [selection, select] = useState(preset)
  const initial = presets.find((p) => p.key === preset) ?? presets[0]
  const [horizontal, setWidth] = useState<number>(initial.width)
  const [vertical, setHeight] = useState<number>(initial.height)
  const [unit, setUnit] = useState<Unit>('px')
  const [resolution, setResolution] = useState(presetResolution(preset))
  const ppiOK = resolution >= 1 && resolution <= 100000
  const conversion = factor(unit, ppiOK ? resolution : 72, 1)
  const width = Math.round(horizontal * conversion),
    height = Math.round(vertical * conversion)
  function convert(next: Unit) {
    if (!ppiOK) return
    const scale = factor(next, resolution, 1)
    const display = (value: number) => Number((value / scale).toFixed(next === 'px' ? 0 : 6))
    setWidth(display(width))
    setHeight(display(height))
    setUnit(next)
  }
  const [background, setBackground] = useState<Background>('transparent')
  const [color, setColor] = useState('#2364ff')
  const valid = ppiOK && validSize({ width, height }, sideLimit())
  const memory = estimatedMiB({ width, height })
  function choose(key: PresetKey) {
    const size = presets.find((p) => p.key === key)
    select(key)
    if (size) {
      setUnit('px')
      setResolution(presetResolution(key))
      setWidth(size.width)
      setHeight(size.height)
    }
  }
  return (
    <Dialog title={t.newDoc} dismiss={dismiss}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && name.trim()) {
            add(
              createDocument({
                name,
                width,
                height,
                background,
                color,
                resolution,
              }),
            )
            counter++
            dismiss()
          }
        }}
      >
        <label>
          {t.name}
          <input required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t.preset}
          <select value={selection} onChange={(e) => choose(e.target.value as PresetKey)}>
            {presets.map((p) => (
              <option value={p.key} key={p.key}>
                {t[p.key]} — {p.width} × {p.height}
              </option>
            ))}
            <option value="custom">{t.custom}</option>
          </select>
        </label>
        <div className="fields">
          <label>
            {t.width}
            <input
              type="number"
              min={unit === 'px' ? 1 : 0}
              step={unit === 'px' ? 1 : 'any'}
              max={unit === 'px' ? sideLimit() : undefined}
              required
              value={horizontal || ''}
              onChange={(e) => {
                setWidth(Number(e.target.value))
                select('custom')
              }}
            />
          </label>
          <button
            type="button"
            aria-label={t.swapDimensions}
            title={t.swapDimensions}
            onClick={() => {
              setHeight(horizontal)
              setWidth(vertical)
              select('custom')
            }}
          >
            <ArrowLeftRight />
          </button>
          <label>
            {t.height}
            <input
              type="number"
              min={unit === 'px' ? 1 : 0}
              step={unit === 'px' ? 1 : 'any'}
              max={unit === 'px' ? sideLimit() : undefined}
              required
              value={vertical || ''}
              onChange={(e) => {
                setHeight(Number(e.target.value))
                select('custom')
              }}
            />
          </label>
          <label>
            {t.unit}
            <select
              value={unit}
              disabled={!ppiOK}
              onChange={(e) => convert(e.target.value as Unit)}
            >
              {(['px', 'inches', 'mm', 'cm', 'points'] as const).map((k) => (
                <option key={k} value={k}>
                  {k === 'px' ? t.pixels : t[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="fields">
          <label>
            {t.resolution} (PPI)
            <input
              type="number"
              required
              min="1"
              max="100000"
              step="any"
              value={resolution || ''}
              onChange={(e) => {
                setResolution(Number(e.target.value))
                select('custom')
              }}
            />
          </label>
          <label>
            {t.mode}
            <select disabled>
              <option>RGB 8-bit</option>
            </select>
          </label>
          <label>
            {t.background}
            <select
              value={background}
              onChange={(e) => setBackground(e.target.value as Background)}
            >
              {(['transparent', 'white', 'black', 'customColor'] as const).map((bg) => (
                <option value={bg} key={bg}>
                  {t[bg]}
                </option>
              ))}
            </select>
          </label>
          {background === 'customColor' && (
            <input
              type="color"
              aria-label={t.color}
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          )}
        </div>
        {valid && (
          <p className="new-summary">
            {width} × {height} px · {resolution} PPI · {memory} MiB
          </p>
        )}
        {!valid ? (
          <p className="warning">
            {t.invalidSize} {sideLimit()} px
          </p>
        ) : (
          memory >= 128 && (
            <p className="warning">
              <TriangleAlert /> {t.memory} {memory} MiB
            </p>
          )
        )}
        <footer>
          <button type="button" onClick={dismiss}>
            {t.cancel}
          </button>
          <button className="primary" disabled={!valid || !name.trim()}>
            {t.create}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
export function Rename({ id, doc, dismiss }: Props & { id: string; doc: RasterDocument }) {
  const t = useText()
  const edit = useWorkspace((s) => s.edit)
  const [name, setName] = useState(doc.layers.find((l) => l.id === id)?.name ?? '')
  return (
    <Dialog title={t.rename} dismiss={dismiss}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          edit(id, name)
          dismiss()
        }}
      >
        <label>
          {t.layer}
          <input
            autoFocus
            value={name}
            maxLength={255}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <footer>
          <button type="button" onClick={dismiss}>
            {t.cancel}
          </button>
          <button className="primary" disabled={!name.trim()}>
            {t.rename}
          </button>
        </footer>
      </form>
    </Dialog>
  )
}
