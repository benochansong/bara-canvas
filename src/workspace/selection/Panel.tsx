import { Entry } from '../refine/Entry'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Dialog } from '../../components/Dialog'
import { effectTypes, type EffectType, minimum } from '../../core/layer/effects'
import { useText } from '../../i18n'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useSelection, views, ui, setTool } from '../../stores/selection'
import { active, base, cancel, apply, save, record, run, labels } from '../../services/selection'
import { cropSelection, paintSelection, maskPng, importMask } from '../../services/selectedPixels'
import { at, combine, type Mask, type Mode } from '../../engines/selection/mask'
import { resample } from '../../engines/selection/filters'
import { mul, scale, translate } from '../../engines/transform/matrix'
import { Modes, Num } from './Options'
import { SelectionStats } from './Overlay'
function Thumb({ m }: { m: Mask }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!,
      w = g.canvas.width,
      h = g.canvas.height
    const img = g.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const a = at(
        m,
        Math.floor((((i % w) + 0.5) * m.width) / w),
        Math.floor(((Math.floor(i / w) + 0.5) * m.height) / h),
      )
      img.data.set([a, a, a, 255], 4 * i)
    }
    g.putImageData(img, 0, 0)
  }, [m])
  return <canvas ref={ref} width={84} height={60} />
}
function Library({ tab }: { tab: Tab }) {
  const t = useText(),
    tabs = useWorkspace((s) => s.tabs),
    o = useSelection(),
    m = active(tab)
  const [id, pick] = useState(''),
    [name, setName] = useState(''),
    [fit, resize] = useState<'selPreserve' | 'selScale' | 'selFit' | 'selNative'>('selPreserve')
  const [mode, change] = useState<Mode>('replace'),
    [incoming, read] = useState<Mask>()
  const list = tabs.flatMap((t) =>
    base(t).saved.map((slot) => ({ slot, source: t, key: t.session + slot.id })),
  )
  const selected = list.find((v) => v.key === id),
    slot = selected?.slot,
    same = selected?.source.session === tab.session
  const source = incoming ?? slot?.mask,
    { width: w, height: h } = tab.doc
  const preview = useMemo(() => {
    if (!source) return
    const { width, height } = source
    const sx = w / width,
      sy = h / height,
      k = fit === 'selFit' ? Math.min(sx, sy) : 1
    if (fit === 'selPreserve' && w === width && h === height) return source
    const matrix =
      fit === 'selScale'
        ? scale(sx, sy)
        : fit === 'selPreserve'
          ? translate(0, 0)
          : mul(
              translate(Math.round((w - width * k) / 2), Math.round((h - height * k) / 2)),
              scale(k),
            )
    return resample(source, { width: w, height: h }, matrix)
  }, [source, fit, w, h])
  useEffect(() => {
    ui({ draft: preview ? { session: tab.session, mask: combine(m, preview, mode) } : undefined })
    return () => ui({ draft: undefined })
  }, [preview, m, mode, tab.session])
  const title = name.trim() || t.selInfo + ' ' + (base(tab).saved.length + 1)
  const download = async () => {
    if (!source && !m) return
    const blob = await maskPng((source ?? m)!),
      url = URL.createObjectURL(blob),
      a = document.createElement('a')
    a.href = url
    a.download = title + '.png'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  }
  return (
    <>
      <label>
        {t.selInfo}
        <input
          value={name}
          maxLength={120}
          placeholder={title}
          onChange={(e) => setName(e.target.value)}
          autoFocus={o.panel === 'selSave'}
        />
      </label>
      <div className="sel-list">
        {list.map(({ slot: v, source: s, key }) => (
          <button
            key={key}
            aria-pressed={id === key}
            onClick={() => {
              pick(key)
              read(undefined)
              setName(v.name)
            }}
          >
            <Thumb m={v.mask} />
            <span>
              {v.name}
              <small>
                {s.doc.name} · {v.mask.width} × {v.mask.height}
              </small>
              <small>
                {v.mask.box.x}, {v.mask.box.y} · {v.mask.box.width} × {v.mask.box.height} ·{' '}
                {((100 * v.mask.sum) / 255 / v.mask.width / v.mask.height).toFixed(2)}%
              </small>
              <small>{new Date(v.modified).toLocaleString()}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="sel-row">
        <button
          disabled={!m?.count || base(tab).saved.length >= 64}
          onClick={() => run(() => save(tab, title))}
        >
          {t.selSave}
        </button>
        {same && slot && (
          <>
            <button disabled={!m?.count} onClick={() => run(() => save(tab, title, slot.id))}>
              {t.selReplace}
            </button>
            <button onClick={() => run(() => save(tab, title, slot.id, slot.mask))}>
              {t.selRename}
            </button>
            <button
              disabled={base(tab).saved.length >= 64}
              onClick={() =>
                run(() => save(tab, title.slice(0, 115) + ' (2)', undefined, slot.mask))
              }
            >
              {t.selCopyName}
            </button>
            <button
              onClick={() =>
                run(() =>
                  record(tab, 'selManage', {
                    saved: base(tab).saved.filter((v) => v.id !== slot.id),
                  }),
                )
              }
            >
              {t.selRemove}
            </button>
          </>
        )}
      </div>
      <label>
        {t.selImport}
        <input
          type="file"
          accept="image/png"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f)
              run(async () => {
                const a = await importMask(f)
                pick('')
                read(a)
                setName(f.name.replace(/\.png$/i, '').slice(0, 120))
              })
          }}
        />
      </label>
      <button disabled={!source && !m} onClick={() => run(download)}>
        {t.selExport}
      </button>
      {source && preview && (
        <>
          <label>
            {source.width} × {source.height} → {w} × {h}
            <select value={fit} onChange={(e) => resize(e.target.value as typeof fit)}>
              {(['selPreserve', 'selNative', 'selFit', 'selScale'] as const).map((v) => (
                <option value={v} key={v}>
                  {t[v]}
                </option>
              ))}
            </select>
          </label>
          <div className="sel-row">
            <Thumb m={preview} />
            <Modes value={mode} on={change} />
            {t[labels[mode]]}
          </div>
        </>
      )}
      <footer>
        <button onClick={cancel}>{t.cancel}</button>
        <button
          className="primary"
          disabled={!preview}
          onClick={() =>
            run(
              () =>
                preview &&
                apply(
                  tab,
                  preview,
                  mode,
                  !incoming && slot?.recipe
                    ? slot.recipe.kind === 'range'
                      ? 'crLoad'
                      : slot.recipe.kind === 'quick'
                        ? 'qsLoad'
                        : 'cwLoad'
                    : 'selLoad',
                  !incoming && mode === 'replace' && preview === source ? slot?.recipe : undefined,
                  !incoming && mode === 'replace' && preview === source
                    ? slot?.alphaSource
                    : undefined,
                ),
            )
          }
        >
          {t.selLoad}
        </button>
      </footer>
    </>
  )
}
export function SelectionPanel({ tab }: { tab: Tab }) {
  const o = useSelection(),
    t = useText(),
    panel = o.panel
  const [paint, setPaint] = useState<EffectType>('invert'),
    [amount, setAmount] = useState(100),
    [color, setColor] = useState('#dfac45')
  const [keep, stay] = useState(true),
    [remove, cut] = useState(false)
  if (!panel) return null
  const manage = panel === 'selSave' || panel === 'selLoad' || panel === 'selManage'
  return (
    <Dialog title={t[panel]} dismiss={cancel} className="sel-dialog">
      {manage ? (
        <Library tab={tab} />
      ) : panel === 'selMore' ? (
        <>
          <SelectionStats tab={tab} />
          <Entry tab={tab} text />
          <label>
            {t.selView}
            <select
              value={o.view}
              onChange={(e) =>
                ui({ view: e.target.value as typeof o.view, quick: false, hidden: false })
              }
            >
              {views.map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t.selColor}
            <input type="color" value={o.color} onChange={(e) => ui({ color: e.target.value })} />
          </label>
          <label>
            {t.opacity} {o.opacity}%
            <input
              type="range"
              value={o.opacity}
              onChange={(e) => ui({ opacity: +e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={o.reverse}
              onChange={(e) => ui({ reverse: e.target.checked })}
            />
            {t.selOverlayInvert}
          </label>
          <label>
            <input
              type="checkbox"
              checked={o.boundary}
              onChange={(e) => ui({ boundary: e.target.checked })}
            />
            {t.selBoundary}
          </label>
          <label>
            <input
              type="checkbox"
              checked={o.quick}
              onChange={(e) => ui({ quick: e.target.checked, hidden: false })}
            />
            {t.selQuick} · Q
          </label>
          <Num label={t.selSpeed} min={0} max={6} value={o.speed} set={(speed) => ui({ speed })} />
          <label>
            {t.selOps}
            <Modes value={o.tool.mode} on={(mode) => setTool({ mode })} />
          </label>
          <footer>
            <button className="primary" onClick={cancel}>
              {t.close}
            </button>
          </footer>
        </>
      ) : (
        <>
          <SelectionStats tab={tab} />
          {panel === 'selCrop' ? (
            <>
              <label>
                <input type="checkbox" checked={keep} onChange={(e) => stay(e.target.checked)} />
                {t.selKeep}
              </label>
              <label>
                <input type="checkbox" checked={remove} onChange={(e) => cut(e.target.checked)} />
                {t.selCutCrop}
              </label>
            </>
          ) : panel === 'selFill' ? (
            <label>
              {t.selColor}
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
          ) : (
            <>
              <select value={paint} onChange={(e) => setPaint(e.target.value as EffectType)}>
                {effectTypes.map((k) => (
                  <option key={k} value={k}>
                    {t[k]}
                  </option>
                ))}
              </select>
              <Num
                label={t.selPower}
                min={minimum(paint)}
                max={100}
                value={amount}
                set={(n) => setAmount(Math.round(n))}
              />
            </>
          )}
          <footer>
            <button onClick={cancel}>{t.cancel}</button>
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  if (panel === 'selCrop') await cropSelection(tab, keep, remove)
                  else
                    await paintSelection(
                      tab,
                      panel === 'selFill' ? 'selFill' : paint,
                      color,
                      Math.max(minimum(paint), amount),
                    )
                  cancel()
                })
              }
            >
              {t.smartOK}
            </button>
          </footer>
        </>
      )}
      {o.error && <small role="alert">{t[o.error]}</small>}
    </Dialog>
  )
}
