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
import { presets, type PresetKey } from '../../core/document/presets'
import { download, exportImage, sideLimit, type Format } from '../../engines/file/images'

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
  const [width, setWidth] = useState<number>(initial.width)
  const [height, setHeight] = useState<number>(initial.height)
  const [background, setBackground] = useState<Background>('transparent')
  const [color, setColor] = useState('#2364ff')
  const valid = validSize({ width, height }, sideLimit())
  const memory = estimatedMiB({ width, height })
  function choose(key: PresetKey) {
    const size = presets.find((p) => p.key === key)
    select(key)
    if (size) {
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
                resolution: selection === 'a4' ? 300 : 72,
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
              min="1"
              max={sideLimit()}
              required
              value={width || ''}
              onChange={(e) => {
                setWidth(Number(e.target.value))
                select('custom')
              }}
            />
          </label>
          <button
            type="button"
            aria-label={t.portrait}
            onClick={() => {
              setHeight(width)
              setWidth(height)
              select('custom')
            }}
          >
            <ArrowLeftRight />
          </button>
          <label>
            {t.height}
            <input
              type="number"
              min="1"
              max={sideLimit()}
              required
              value={height || ''}
              onChange={(e) => {
                setHeight(Number(e.target.value))
                select('custom')
              }}
            />
          </label>
          <label>
            {t.unit}
            <select disabled>
              <option>{t.pixels}</option>
            </select>
          </label>
        </div>
        <div className="fields">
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
export function ExportDialog({ doc, dismiss }: Props & { doc: RasterDocument }) {
  const t = useText()
  const [format, setFormat] = useState<Format>('png')
  const [quality, setQuality] = useState(92)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function save() {
    setBusy(true)
    try {
      download(await exportImage(doc, format, quality / 100), doc.name, format)
      dismiss()
    } catch {
      setError(true)
      setBusy(false)
    }
  }
  return (
    <Dialog title={t.export} dismiss={busy ? undefined : dismiss}>
      <p>
        {doc.name} · {doc.width} × {doc.height} px
      </p>
      <label>
        {t.format}
        <select
          disabled={busy}
          value={format}
          onChange={(e) => setFormat(e.target.value as Format)}
        >
          <option value="png">PNG</option>
          <option value="jpeg">JPEG</option>
        </select>
      </label>
      {format === 'jpeg' && (
        <>
          <label>
            {t.quality} · {quality}%
            <input
              type="range"
              min="1"
              max="100"
              value={quality}
              disabled={busy}
              onChange={(e) => setQuality(Number(e.target.value))}
            />
          </label>
          <p>{t.jpegHint}</p>
        </>
      )}
      <p>{t.noSave}</p>
      {error && (
        <p className="warning" role="alert">
          {t.exportError}
        </p>
      )}
      <footer>
        <button onClick={dismiss} disabled={busy}>
          {t.cancel}
        </button>
        <button className="primary" disabled={busy} onClick={save}>
          {busy ? t.exporting : t.export}
        </button>
      </footer>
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
