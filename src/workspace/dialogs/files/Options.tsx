import { recordFault } from '../../../services/faults'
import { useEffect, useState } from 'react'
import { useText, type TextKey } from '../../../i18n'
import {
  defaults,
  registry,
  iconSizes,
  outputs,
  type Options,
  type Output,
} from '../../../engines/file/registry'
import { capabilities, type Available } from '../../../engines/file/pipeline'
import { builtins, persist, preferences, type Settings } from '../../../engines/file/settings'
import { filters } from '../../../engines/image/filters'
import { Choice, Num, Toggle } from '../Fields'
type Props = { o: Options; on: (o: Options) => void }
const quality = { maximumQ: 100, veryHighQ: 95, highQ: 90, mediumQ: 60, lowQ: 30, customQ: 0 }
export function FormatFields({
  o,
  on,
  list = outputs,
  resize = true,
}: { list?: Output[]; resize?: boolean } & Props) {
  const t = useText(),
    f = o.format,
    r = registry[f],
    update = (p: Partial<Options>) => on({ ...o, ...p })
  const [available, set] = useState<Available>()
  useEffect(() => {
    let live = true
    void capabilities()
      .then((a) => {
        if (live) set(a)
      })
      .catch((error) => {
        recordFault('unsupportedFeature', 'codec', error)
        if (live) set({ webp: false, avif: false, nativeAvif: false, lossless: false })
      })
    return () => {
      live = false
    }
  }, [])
  const disabled = (k: Output) =>
    k === 'avif' ? !available?.avif : k === 'webp' ? !available?.webp : false
  const preset =
    Object.keys(quality).find((k) => quality[k as keyof typeof quality] === o.quality) ?? 'customQ'
  return (
    <>
      <label>
        {t.format}
        <select
          aria-label={t.format}
          value={f}
          onChange={(e) => {
            const format = e.target.value as Output
            update({ format, quality: defaults(format).quality, lossless: false })
          }}
        >
          {list.map((k) => (
            <option key={k} value={k} disabled={disabled(k)}>
              {registry[k].name}
              {disabled(k)
                ? ' · ' + (available ? t.unavailable : '…')
                : registry[k].status !== 'supported'
                  ? ' · ' + t[registry[k].status]
                  : ''}
            </option>
          ))}
        </select>
      </label>
      {f === 'psd' ? (
        <p className="warning">
          {t.psdOutputNote} {t.psdAdvanced} {t.psdRelations} {t.psdBlendWarning}
        </p>
      ) : (
        <>
          {resize && f !== 'ico' && (
            <Choice
              name="filter"
              items={filters}
              value={o.method}
              on={(method) => update({ method })}
            />
          )}
          {f === 'webp' && (
            <Toggle
              name="lossless"
              disabled={!available?.lossless}
              value={o.lossless}
              on={(lossless) => update({ lossless })}
            />
          )}
          {(f === 'jpeg' || f === 'avif' || (f === 'webp' && !o.lossless)) && (
            <>
              {f === 'jpeg' && (
                <Choice
                  name="qualityPreset"
                  items={Object.keys(quality)}
                  value={preset}
                  on={(v) => update({ quality: quality[v as keyof typeof quality] || 89 })}
                />
              )}
              <label>
                {t.quality}
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={o.quality}
                  onChange={(e) => update({ quality: +e.target.value })}
                />
                <b>{o.quality}</b>
              </label>
            </>
          )}
          {r.alpha && <Toggle name="alpha" value={o.alpha} on={(alpha) => update({ alpha })} />}
          {(!o.alpha || !r.alpha) && (
            <label>
              {t.matte}
              <input
                type="color"
                value={o.matte}
                onChange={(e) => update({ matte: e.target.value })}
              />
            </label>
          )}
          {['tiff', 'tga'].includes(f) && (
            <Toggle
              name="compression"
              value={o.compression}
              on={(compression) => update({ compression })}
            />
          )}
          {f === 'tga' && (
            <Toggle name="bottomOrigin" value={o.bottom} on={(bottom) => update({ bottom })} />
          )}
          {f === 'gif' && (
            <>
              <Num name="paletteSize" value={o.colors} on={(colors) => update({ colors })} />
              <Toggle name="dither" value={o.dither} on={(dither) => update({ dither })} />
              {o.alpha && (
                <Num
                  name="alphaThreshold"
                  value={o.threshold}
                  on={(threshold) => update({ threshold })}
                />
              )}
              <p>{t.gifNote}</p>
            </>
          )}
          {f === 'ico' && (
            <>
              <label>
                {t.placement}
                <select
                  aria-label={t.placement}
                  value={o.fit}
                  onChange={(e) => update({ fit: e.target.value as Options['fit'] })}
                >
                  <option value="fit">{t.fitIcon}</option>
                  <option value="fill">{t.fillIcon}</option>
                  <option value="stretch">{t.stretchIcon}</option>
                </select>
              </label>
              <p>{t.iconSizes}</p>
              <div className="file-row">
                {iconSizes.map((s) => (
                  <label key={s}>
                    <input
                      type="checkbox"
                      checked={o.icons.includes(s)}
                      onChange={(e) =>
                        update({
                          icons: e.target.checked
                            ? [...o.icons, s].sort((a, b) => a - b)
                            : o.icons.filter((n) => n !== s),
                        })
                      }
                    />
                    {s}
                  </label>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {r.density ? (
        <Num name="resolution" value={o.ppi} on={(ppi) => update({ ppi })} />
      ) : (
        <p>{t.noDensity}</p>
      )}
      {r.metadata ? (
        <>
          <Choice
            name="metadata"
            items={['privateExport', 'stripAll', 'keepSupported', 'rightsOnly', 'customFields']}
            value={o.policy}
            on={(policy) => update({ policy })}
          />
          {o.policy === 'customFields' && (
            <>
              {(['author', 'copyright'] as const).map((k) => (
                <label key={k}>
                  {t[k]}
                  <input
                    maxLength={255}
                    value={o[k]}
                    onChange={(e) => update({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </>
          )}
        </>
      ) : (
        <p>
          {t.metadata} · {t.stripAll}
        </p>
      )}
      <details>
        <summary>{t.profile} · sRGB</summary>
        <p>{t.profileNote}</p>
      </details>
    </>
  )
}
export function Presets({ o, on, ppi, quick = false }: Props & { ppi: number; quick?: boolean }) {
  const t = useText(),
    [data, set] = useState(preferences),
    [id, choose] = useState(''),
    [name, rename] = useState(''),
    [error, show] = useState('')
  const presets = [
    ...Object.entries(builtins(ppi)).map(([id, options]) => ({
      id,
      name: t[id as TextKey],
      options,
    })),
    ...data.presets,
  ]
  const custom = data.presets.find((p) => p.id === id)
  function save(presets: Settings['presets'], next: string) {
    try {
      set(persist({ ...preferences(), presets }))
      choose(next)
      show('')
    } catch {
      show(t.saveError)
    }
  }
  function add(label: string, options: Options) {
    const id = crypto.randomUUID()
    save([...data.presets, { id, name: label, options }], id)
    rename(label)
  }
  return (
    <>
      <label>
        {t.preset}
        <select
          aria-label={t.preset}
          value={id}
          onChange={(e) => {
            const key = e.target.value,
              p = presets.find((p) => p.id === key)
            choose(key)
            rename(p?.name ?? '')
            if (p) on(p.options)
          }}
        >
          <option value="">{t.manualSettings}</option>
          {presets
            .filter((p) => !quick || ['png', 'jpeg', 'webp'].includes(p.options.format))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
        </select>
      </label>
      {!quick && (
        <details>
          <summary>{t.savePreset}</summary>
          <label>
            {t.presetName}
            <input maxLength={100} value={name} onChange={(e) => rename(e.target.value)} />
          </label>
          <div className="file-row">
            <button disabled={!name.trim()} onClick={() => add(name.trim(), o)}>
              {t.savePreset}
            </button>
            <button disabled={!id} onClick={() => add((name || 'BARA') + ' 2', o)}>
              {t.copyPreset}
            </button>
            <button
              disabled={!custom || !name.trim()}
              onClick={() =>
                save(
                  data.presets.map((p) => (p.id === id ? { id, name, options: o } : p)),
                  id,
                )
              }
            >
              {t.updatePreset}
            </button>
            <button
              disabled={!custom}
              onClick={() =>
                save(
                  data.presets.filter((p) => p.id !== id),
                  '',
                )
              }
            >
              {t.deletePreset}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
        </details>
      )}
    </>
  )
}
export function QuickPreferences() {
  const [expanded, toggle] = useState(false)
  const [data, set] = useState(preferences),
    [status, show] = useState('')
  const t = useText(),
    o = data.quick,
    on = (quick: Options) => set({ ...data, quick })
  return (
    <details className="display-prefs file-form" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>{t.quickDefaults}</summary>
      <Presets o={o} on={on} ppi={72} quick />
      {expanded && <FormatFields o={o} on={on} list={['png', 'jpeg', 'webp']} />}
      <Num name="scalePercent" value={o.scale} on={(scale) => on({ ...o, scale })} />
      {(['prefix', 'suffix'] as const).map((k) => (
        <label key={k}>
          {t[k]}
          <input
            maxLength={40}
            value={data[k]}
            onChange={(e) => set({ ...data, [k]: e.target.value })}
          />
        </label>
      ))}
      <button
        onClick={() => {
          try {
            persist(data)
            show(t.saved)
          } catch {
            show(t.saveError)
          }
        }}
      >
        {t.saveQuick}
      </button>{' '}
      {status}
    </details>
  )
}
