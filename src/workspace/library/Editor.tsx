import { useEffect, useState } from 'react'
import { useLabels, type Key } from '../../i18n/library'
import { useLocale } from '../../i18n'
import { getTab } from '../../services/selection'
import { current } from '../../stores/dynamics'
import { saveBrush, useLibrary } from '../../stores/library'
import { capture, imageFile } from '../../engines/library/source'
import { clean, sizes, type Edit } from '../../engines/library/extract'
import { procedural } from '../../engines/library/procedural'
import {
  asAsset,
  sources,
  modes,
  patterns,
  textures,
  shapes,
  maps,
  dualModes,
  blends,
  mixModes,
  type Slot,
  type Pixels,
  type Brush,
  type Loaded,
  type Material,
} from '../../engines/library/definition'
import { modes as colorModes } from '../../engines/brush/settings'
import { Fields, Art } from './Fields'
export type Draft = { value: Loaded; source?: Pixels; pattern?: boolean; edit?: boolean }
const pending = 'loading'
function useProcessed(
  p: Pixels | undefined,
  e: Edit,
): { out?: ReturnType<typeof asAsset>; error?: Key } {
  const [result, set] = useState<{
    input: Pixels
    edit: Edit
    out?: ReturnType<typeof asAsset>
    error?: Key
  }>()
  useEffect(() => {
    if (!p) return
    let worker: Worker | undefined
    const timer = setTimeout(() => {
      worker = new Worker(new URL('../../engines/library/extract.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = ({ data }) =>
        set({ input: p, edit: e, ...(data.error ? { error: data.error } : { out: asAsset(data) }) })
      worker.onerror = () => set({ input: p, edit: e, error: 'badSize' })
      worker.postMessage({ pixels: p, edit: e })
    }, 65)
    return () => {
      clearTimeout(timer)
      worker?.terminate()
    }
  }, [p, e])
  if (!p) return {}
  return result?.input === p && result.edit === e ? result : { error: pending as Key }
}
const options = (list: readonly string[], enabled: boolean) =>
  list.filter((k) => k !== 'custom' || enabled)
export function Editor({ draft, back }: { draft: Draft; back: () => void }) {
  const t = useLabels(),
    ko = useLocale((s) => s.language === 'ko'),
    { data, working } = useLibrary()
  const [b, set] = useState(draft.value.brush),
    [assets, update] = useState(draft.value.assets),
    [raw, read] = useState(draft.source)
  const start = () => ({ ...clean(), mode: draft.pattern ? ('color' as const) : b.type })
  const [shape, selectShape] = useState<Material['shape']>(b.material.shape),
    [e, change] = useState(start),
    [tags, label] = useState(b.tags.join(', ')),
    [error, warn] = useState<Key>(),
    [tab, show] = useState<'tip' | 'settings' | 'texture'>(draft.edit ? 'settings' : 'tip')
  const { out, error: issue } = useProcessed(raw, e)
  const slot = draft.pattern ? 'pattern' : 'tip'
  const images = out ? { ...assets, [slot]: out } : assets
  const m = b.material
  const mat = (patch: Partial<Material>) => set({ ...b, material: { ...m, ...patch } })
  const v: Loaded = {
    assets: images,
    brush: {
      ...b,
      type: e.mode,
      tags: tags
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      material: {
        ...m,
        nearest: e.nearest || (!raw && m.nearest),
        ...(out
          ? draft.pattern
            ? { pattern: { ...m.pattern, kind: 'custom' } }
            : { shape: 'custom', preserve: e.mode === 'color' && m.preserve }
          : {}),
      },
    },
  }
  function source(k: Brush['source']) {
    warn(undefined)
    try {
      const doc = getTab()?.doc,
        p =
          k === 'shape'
            ? procedural('tip', 'leaf')
            : k === 'image'
              ? undefined
              : doc
                ? capture(doc, k)
                : undefined
      read(p)
      if (k === 'shape') selectShape('leaf')
      change({ ...clean(), mode: draft.pattern ? 'color' : 'alpha' })
      set({ ...b, source: k })
      if (!p && k !== 'image') warn('empty')
    } catch {
      read(undefined)
      warn('empty')
    }
  }
  async function upload(file: File, k?: Slot) {
    try {
      warn('loading')
      const p = await imageFile(file)
      if (!k) {
        read(p)
        change({ ...clean(), mode: 'color' })
        set({ ...b, source: 'image', material: { ...m, preserve: true, single: !draft.pattern } })
      } else {
        update({ ...assets, [k]: asAsset(p) })
        if (k === 'secondary') mat({ dual: { ...m.dual, on: true, shape: 'custom' } })
        if (k === 'texture') mat({ texture: { ...m.texture, on: true, kind: 'custom' } })
        if (k === 'pattern') mat({ pattern: { ...m.pattern, on: true, kind: 'custom' } })
      }
      warn(undefined)
    } catch (err) {
      warn((err as Error).message === 'badSize' ? 'badSize' : 'unsupported')
    }
  }
  function file(k?: Slot) {
    return (
      <label className="bl-file">
        {k ? t[k] : t.image}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(ev) => {
            const f = ev.target.files?.[0]
            if (f) void upload(f, k)
          }}
        />
      </label>
    )
  }
  function edit(next: Edit) {
    if (next.mode !== e.mode) mat({ preserve: next.mode === 'color' })
    if (next.aspect && (next.width !== e.width || next.height !== e.height)) {
      if (next.width !== e.width) next.height = 0
      else next.width = 0
    }
    change(next)
  }
  async function save(use: boolean) {
    if (!v.brush.name.trim() || issue || (!raw && !draft.edit && b.source !== 'shape')) {
      warn('invalid')
      return
    }
    try {
      if ((await saveBrush(v.brush, v.assets, use)) && !use) back()
    } catch {
      warn('invalid')
    }
  }
  const tip = images[slot] ?? (m.shape !== 'custom' ? procedural('tip', m.shape) : undefined)
  const input = raw ?? assets[slot]
  const pro = b.tool === 'brush'
  const ui = error ?? issue
  return (
    <>
      <div className="bl-editor">
        <section className="bl-left">
          <Fields
            v={b}
            set={set}
            fields={[['name', undefined, undefined, 'brushName'], ['description'], ['author']]}
          />
          <div className="bl-fields">
            <label>
              {t.category}
              <select
                value={b.category}
                onChange={(ev) => set({ ...b, category: ev.target.value })}
              >
                {data.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {(ko && g.ko) || g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t.tags}
              <input value={tags} onChange={(ev) => label(ev.target.value)} />
            </label>
          </div>
          <div className="bl-comparison">
            {input && (
              <div>
                {t.original}
                <Art p={input} />
                <small>
                  {input.width} × {input.height}
                </small>
              </div>
            )}
            {tip && (
              <div>
                {t.tip}
                <Art p={tip} />
                <small>
                  {tip.width} × {tip.height}
                </small>
              </div>
            )}
            {tip && (
              <div>
                {t.alphaPreview}
                <Art p={tip} alpha />
              </div>
            )}
          </div>
          <strong>{t.preview}</strong>
          <Art v={v} />
        </section>
        <section className="bl-right">
          <div className="bl-tabs">
            {(['tip', 'settings', 'texture'] as const).map((k) => (
              <button
                key={k}
                disabled={k !== 'settings' && !pro}
                aria-pressed={tab === k}
                onClick={() => show(k)}
              >
                {t[k]}
              </button>
            ))}
          </div>
          {tab === 'tip' && (
            <>
              <div className="bl-fields">
                <label>
                  {t.source}
                  <select
                    value={b.source}
                    onChange={(ev) => source(ev.target.value as Brush['source'])}
                  >
                    {sources.map((k) => (
                      <option
                        key={k}
                        value={k}
                        disabled={!getTab() && k !== 'image' && k !== 'shape'}
                      >
                        {t[k]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {file()}
              {b.source === 'shape' && (
                <select
                  aria-label={t.shape}
                  value={shape}
                  onChange={(ev) => {
                    const k = ev.target.value as Material['shape']
                    selectShape(k)
                    read(procedural('tip', k))
                    change({ ...clean(), mode: 'alpha' })
                  }}
                >
                  <option value="custom" disabled>
                    {t.shape}
                  </option>
                  {shapes.slice(0, -1).map((k) => (
                    <option key={k} value={k}>
                      {t[k]}
                    </option>
                  ))}
                </select>
              )}
              {!raw && assets[slot] && (
                <button
                  onClick={() => {
                    read(assets[slot])
                    change({ ...clean(), mode: b.material.preserve ? 'color' : 'alpha' })
                  }}
                >
                  {t.edit}
                </button>
              )}
              {raw && (
                <>
                  <Fields
                    v={e}
                    set={edit}
                    fields={[
                      ['mode', modes],
                      ['width', 0, 4096],
                      ['height', 0, 4096],
                      ['aspect'],
                      ['nearest'],
                    ]}
                  />
                  <div className="bl-buttons">
                    {sizes.map((n) => (
                      <button
                        key={n}
                        onClick={() => change({ ...e, width: n, height: e.aspect ? 0 : n })}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  <Fields
                    v={e}
                    set={edit}
                    fields={[
                      ['angle', -180, 180],
                      ['flipX'],
                      ['flipY'],
                      ['trim'],
                      ['invert'],
                      ['remove', ['none', 'white', 'black']],
                      ['brightness', -100],
                      ['contrast', -100],
                      ['gamma', 0.1, 4],
                      ...(e.mode === 'threshold' ? [['threshold'] as ['threshold']] : []),
                      ['feather', 0, 6],
                      ['sharpen'],
                    ]}
                  />
                  <details>
                    <summary>{t.crop}</summary>
                    <Fields
                      v={e}
                      set={edit}
                      fields={[
                        ['left', 0, 99],
                        ['right', 0, 99],
                        ['top', 0, 99],
                        ['bottom', 0, 99],
                      ]}
                    />
                  </details>
                  <button onClick={() => change(start())}>{t.reset}</button>
                </>
              )}
            </>
          )}
          {tab === 'settings' && (
            <>
              <Fields
                v={b.settings}
                set={(settings) => set({ ...b, settings })}
                fields={[
                  ['size', 1, 5000],
                  ['opacity'],
                  ['flow'],
                  ['spacing', 1, 1000],
                  ['hardness'],
                  ['angle', -180, 180],
                  ['roundness', 1],
                  ['mode', colorModes, undefined, 'blend'],
                ]}
              />
              <Fields
                v={b}
                set={set}
                fields={[
                  ['previewSeed', 0, 99999, 'seed'],
                  ['useCurve', undefined, undefined, 'curve'],
                ]}
              />
              <button
                onClick={() =>
                  set({ ...b, dynamics: current().tools[b.tool], pressure: current().pressure })
                }
              >
                {t.current}
              </button>
              {pro && (
                <>
                  <h3>{t.stamp}</h3>
                  <Fields
                    v={m}
                    set={mat}
                    fields={[
                      ['single'],
                      ['preserve'],
                      ['scale', 0, 100, 'randomScale'],
                      ['rotation', 0, 100, 'randomRotation'],
                      ['flip'],
                    ]}
                  />
                  <h3>{t.scatter}</h3>
                  <Fields
                    v={m.scatter}
                    set={(scatter) => mat({ scatter })}
                    fields={[
                      ['on', undefined, undefined, 'scatter'],
                      ['amount', 0, 1000],
                      ['both', undefined, undefined, 'axes'],
                      ['count', 1, 16],
                      ['jitter'],
                      ['position'],
                      ['pressure'],
                    ]}
                  />
                  <h3>{t.colors}</h3>
                  <Fields
                    v={m.colors}
                    set={(colors) => mat({ colors })}
                    fields={[
                      ['on', undefined, undefined, 'colors'],
                      ['mix'],
                      ['source', mixModes],
                      ['hue'],
                      ['saturation'],
                      ['brightness', 0, 100, 'lightness'],
                      ['purity', -100],
                      ['opacity'],
                      ['perTip'],
                    ]}
                  />
                </>
              )}
            </>
          )}
          {tab === 'texture' && (
            <>
              <h3>{t.texture}</h3>
              {file('texture')}
              <Fields
                v={m.texture}
                set={(texture) => mat({ texture })}
                fields={[
                  ['on', undefined, undefined, 'texture'],
                  ['kind', options(textures, !!images.texture)],
                  ['mapping', maps],
                  ['scale', 1, 2000],
                  ['depth'],
                  ['contrast', -100],
                  ['brightness', -100],
                  ['rotation', -180, 180],
                  ['x', -4096, 4096],
                  ['y', -4096, 4096],
                  ['blend', blends],
                  ['invert'],
                  ['pressure'],
                ]}
              />
              <h3>{t.pattern}</h3>
              {file('pattern')}
              <Fields
                v={v.brush.material.pattern}
                set={(pattern) => mat({ pattern })}
                fields={[
                  ['on', undefined, undefined, 'pattern'],
                  ['kind', options(patterns, !!images.pattern)],
                  ['scale', 1, 2000],
                  ['rotation', -180, 180],
                  ['x', -4096, 4096],
                  ['y', -4096, 4096],
                  ['opacity'],
                  ['repeatX'],
                  ['repeatY'],
                  ['mirror'],
                  ['aligned'],
                  ['preserve'],
                ]}
              />
              <h3>{t.dual}</h3>
              {file('secondary')}
              <Fields
                v={m.dual}
                set={(dual) => mat({ dual })}
                fields={[
                  ['on', undefined, undefined, 'dual'],
                  ['shape', options(shapes, !!images.secondary)],
                  ['ratio', 1, 500],
                  ['angle', -180, 180],
                  ['spacing', 0, 1000],
                  ['scatter', 0, 1000],
                  ['count', 1, 16],
                  ['flip'],
                  ['blend', dualModes],
                  ['strength'],
                ]}
              />
            </>
          )}
        </section>
      </div>
      <footer>
        {ui && <span role="alert">{t[ui]}</span>}
        <button onClick={back}>{t.cancel}</button>
        <button disabled={!!issue || working || error === 'loading'} onClick={() => save(false)}>
          {t.save}
        </button>
        <button
          className="primary"
          disabled={!!issue || working || error === 'loading'}
          onClick={() => save(true)}
        >
          {t.saveUse}
        </button>
      </footer>
    </>
  )
}
