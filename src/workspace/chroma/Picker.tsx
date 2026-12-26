import { useEffect, useRef, useState } from 'react'
import { Pipette, Settings2, TriangleAlert, X, ScanEye } from 'lucide-react'
import { useText } from '../../i18n'
import { ink, choose, update, useBrush, type Slot } from '../../stores/brush'
import { library, remember, ui, useChroma, type Prefs } from '../../stores/chroma'
import {
  color,
  coords,
  inside,
  luminance,
  mapped,
  models,
  spaces,
  type Color,
  type Model,
  type V,
} from '../../core/chroma/math'
import { fromHex, hex, numberText } from '../../core/chroma/text'
import { distance } from '../../core/chroma/mix'
import {
  Control,
  Field,
  Mapping,
  Options,
  cylindrical,
  fixed,
  input,
  modelName,
  pretty,
  rgba,
  spaceName,
  useT,
  values,
} from './controls'
import { Library, Transfer } from './Library'
import { useWorkspace, current } from '../../stores/workspace'
import { pointAt, safeMeasure } from './sampling'
import './studio.css'
const labels = {
  rgb: ['R', 'G', 'B'],
  hsl: ['H°', 'S%', 'L%'],
  hsv: ['H°', 'S%', 'V%'],
  hwb: ['H°', 'W%', 'B%'],
  lab: ['L*', 'a*', 'b*'],
  xyz: ['X', 'Y', 'Z'],
  lch: ['L*', 'C*', 'h°'],
  oklab: ['L', 'a', 'b'],
  oklch: ['L', 'C', 'h°'],
}
const fields = ['hsv', 'hsl', 'rgb', 'lab', 'oklch'] as const
export function Editor({
  slot,
  target,
  studio,
  seed,
  onChoose,
}: {
  seed?: Color
  onChoose?: (c?: Color) => void
  slot: Slot
  target?: HTMLInputElement
  studio: boolean
}) {
  const t = useT(),
    txt = useText(),
    ref = useRef<HTMLDialogElement>(null)
  const [old] = useState(
    () => seed ?? fromHex(target?.value ?? ink(slot).hex, target ? 1 : ink(slot).alpha / 100),
  )
  const [c, set] = useState(old),
    [h, retain] = useState(() => coords(old, 'hsv')[0]),
    [p, settings] = useState(library().prefs)
  const hexStart = useRef(old)
  const [code, write] = useState<string>(),
    [invalid, error] = useState(false),
    [bad, badNumber] = useState(false)
  const [picking, drop] = useState(false),
    [empty, notice] = useState(false)
  const active = useWorkspace((s) => current(s)?.session),
    [session] = useState(active)
  const close = () => {
    if (onChoose) return onChoose()
    update({ picker: undefined })
    ui({ studio: false, target: undefined })
  }
  const patch = (v: Partial<Prefs>) => settings({ ...p, ...v })
  function pick(v: Color, keep?: number) {
    set(v)
    retain(keep ?? coords(v, 'hsv', 'srgb', undefined, h)[0])
    write(undefined)
    error(false)
    notice(false)
  }
  useEffect(() => {
    if (active !== session) {
      update({ picker: undefined })
      ui({ studio: false, target: undefined })
      return
    }
    const dialog = ref.current!
    if (!picking) {
      dialog.showModal()
      return () => dialog.close()
    }
    const stop = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        drop(false)
      }
    }
    function sample(e: PointerEvent) {
      const state = useWorkspace.getState(),
        tab = current(state)
      e.stopImmediatePropagation()
      e.preventDefault()
      const pos = tab && pointAt(tab, e)
      const v = pos && safeMeasure(tab!.doc, pos, library().prefs.sample)
      if (v) {
        const next = library().prefs.sample.alpha ? v : color(v.v, 1)
        set(next)
        retain(coords(next, 'hsv')[0])
        write(undefined)
        error(false)
      }
      notice(!v)
      drop(false)
    }
    window.addEventListener('keydown', stop, true)
    window.addEventListener('pointerdown', sample, true)
    return () => {
      window.removeEventListener('keydown', stop, true)
      window.removeEventListener('pointerdown', sample, true)
    }
  }, [picking, active, session])
  const result = mapped(c, p.mapping),
    out = !inside(c, p.space),
    display = hex(result, p.alpha || c.a !== 1)
  const apply = () => {
    if (invalid || bad) return
    if (onChoose) return onChoose(c)
    if (target) {
      if (target.isConnected) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        setter?.call(target, hex(result))
        target.dispatchEvent(new Event('input', { bubbles: true }))
        target.dispatchEvent(new Event('change', { bubbles: true }))
        remember(c)
      }
    } else choose(slot, { hex: hex(result), alpha: c.a * 100 }, c)
    close()
  }
  const edit = (m: Model, v: V) => {
    const a = input(m, v, p, c.a)
    pick(a, cylindrical(m) || m === 'lch' || m === 'oklch' ? v[fixed(m)] : undefined)
  }
  const select = (model: Model) =>
    patch({ model, ...(fields.find((f) => f === model) ? { field: model as Prefs['field'] } : {}) })
  function row(m: Model) {
    const v = values(c, m, p, h),
      orig = values(old, m, p, h),
      ok = m.startsWith('ok'),
      angle = (i: number) =>
        (i === 0 && cylindrical(m)) || (i === 2 && (m === 'lch' || m === 'oklch'))
    return (
      <div key={m} className="bc-row" data-model={m}>
        <button onClick={() => select(m)} aria-pressed={m === p.model}>
          {m === 'hsv' ? 'HSV' : modelName(m)}
        </button>
        {v.map((n, i) => {
          const bounded = cylindrical(m) || m === 'rgb' || (m !== 'xyz' && i === 0)
          const max = m === 'rgb' ? p.depth : bounded ? (ok ? 1 : 100) : 10000
          return (
            <Control
              key={i}
              n={n}
              digits={p.digits}
              reset={orig[i]!}
              step={angle(i) ? 1 : ok || m === 'xyz' || (m === 'rgb' && p.depth === 1) ? 0.001 : 1}
              lo={bounded || (i === 1 && (m === 'lch' || m === 'oklch')) ? 0 : -10000}
              hi={max}
              label={labels[m][i]!}
              wrap={angle(i)}
              invalid={badNumber}
              set={(value) => {
                const a: V = [...v]
                a[i] = value
                edit(m, a)
              }}
            />
          )
        })}
      </div>
    )
  }
  const groups = [...new Set<Model>(['rgb', 'hsv', 'hsl', 'lab', 'oklch', p.model])]
  const fieldValues = values(c, p.field, p, h)
  const fieldLock = fixed(p.field),
    lock = fieldValues[fieldLock]!
  const sliderMax = p.field === 'lab' ? 100 : p.field === 'rgb' ? p.depth : 360
  const description = t('Color Picker', '색상 선택기')
  return (
    <>
      {picking && (
        <div className="bc-prompt">
          {t('Click the image to sample · Esc to return', '이미지에서 색상 선택 · Esc로 복귀')}
        </div>
      )}
      <dialog className="bc bc-picker" ref={ref} aria-label={description} onCancel={close}>
        <header>
          <b>
            BARA <em>CHROMA</em>
          </b>
          <span>
            {studio ? txt.chromaStudio : description} · {target ? txt.color : txt[slot]}
          </span>
          <button title={txt.chromaSettings} onClick={() => ui({ preferences: true })}>
            <Settings2 />
          </button>
          <button title={t('Close', '닫기')} onClick={close}>
            <X />
          </button>
        </header>
        <div className="bc-columns">
          <section>
            <div className="bc-line">
              <Options
                label={t('Color field model', '색상 필드 모델')}
                items={fields}
                value={p.field}
                display={modelName}
                on={(field) => patch({ field, model: field })}
              />
              <Options
                label={t('RGB coordinates', 'RGB 좌표')}
                items={spaces}
                display={(v) => spaceName[v]}
                value={p.space}
                on={(space) => patch({ space })}
              />
              <select
                aria-label={t('RGB precision', 'RGB 정밀도')}
                value={p.depth}
                onChange={(e) => patch({ depth: Number(e.target.value) as Prefs['depth'] })}
              >
                <option value={255}>8 bit</option>
                <option value={65535}>16 bit</option>
                <option value={1}>0–1</option>
              </select>
            </div>
            <div className="bc-plane">
              <Field c={c} p={p} h={h} edit={edit} />
              <input
                type="range"
                className={'bc-hue ' + p.field}
                aria-label={p.field === 'lab' ? 'L*' : p.field === 'rgb' ? 'R' : txt.brHue}
                min={0}
                max={sliderMax}
                step="any"
                value={lock}
                onChange={(e) => {
                  const v: V = [...fieldValues]
                  v[fieldLock] = +e.target.value
                  edit(p.field, v)
                }}
              />
            </div>
            {!target && (
              <div className="bc-line">
                <input
                  type="range"
                  aria-label={txt.brAlpha}
                  min={0}
                  max={100}
                  value={c.a * 100}
                  step=".1"
                  style={{ background: 'linear-gradient(90deg, transparent,' + hex(result) + ')' }}
                  onChange={(e) => pick(color(c.v, +e.target.value / 100), h)}
                />
                <Control
                  label="α %"
                  n={c.a * 100}
                  lo={0}
                  hi={100}
                  step={1}
                  digits={p.digits}
                  set={(a) => pick(color(c.v, a / 100), h)}
                  reset={old.a * 100}
                  invalid={badNumber}
                />
              </div>
            )}
            <div className="bc-line">
              <Mapping p={p} set={patch} />
              <small className={out ? 'bc-warn' : ''}>
                {out && p.warning && <TriangleAlert />}
                {out ? t('Out of gamut', '색역 범위 초과') : t('In gamut', '색역 내부')}
              </small>
            </div>
            {p.info && (
              <div className="bc-info">
                <span>
                  ΔE₀₀ <b>{numberText(distance(old, c), 2)}</b>
                </span>
                <span>
                  {t('Relative luminance', '상대 휘도')} <b>{numberText(luminance(c), 4)}</b>
                </span>
              </div>
            )}
            {(!inside(c) || out) && (
              <small className="bc-warn">
                {t('Input', '입력')} · {pretty(coords(c, 'oklch'), 4)} OKLCH → sRGB {hex(result)}
              </small>
            )}
          </section>
          <section>
            <div className="bc-compare">
              {[old, result].map((v, i) => (
                <button key={i} onClick={() => pick(v)}>
                  <i style={{ background: rgba(v) }} />
                  <span>
                    {i ? t('New color', '새 색상') : t('Original color', '원래 색상')} · {hex(v)}
                  </span>
                </button>
              ))}
            </div>
            <div className="bc-line">
              <label className="bc-code">
                HEX
                <input
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="HEX"
                  aria-invalid={invalid}
                  value={code ?? display}
                  onFocus={(e) => {
                    hexStart.current = c
                    e.target.select()
                  }}
                  onBlur={() => {
                    if (!invalid) write(undefined)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault()
                      e.stopPropagation()
                      pick(hexStart.current)
                    }
                    if (e.key === 'Enter') apply()
                  }}
                  onChange={(e) => {
                    const s = e.target.value
                    try {
                      pick(fromHex(s, hexStart.current.a))
                    } catch {
                      error(true)
                    }
                    write(s)
                  }}
                />
              </label>
              <Options
                label={t('Color model', '색상 모델')}
                items={models}
                value={p.model}
                on={select}
                display={modelName}
              />
            </div>
            {(invalid || bad || empty) && (
              <small role="alert">
                {empty
                  ? t('No sample here', '샘플이 없습니다')
                  : invalid
                    ? t(
                        'Use #RGB, #RGBA, #RRGGBB or #RRGGBBAA',
                        'HEX 형식 확인 · #RGB, #RGBA, #RRGGBB, #RRGGBBAA',
                      )
                    : t('Check the range', '입력 범위를 확인하세요')}
              </small>
            )}
            {groups.map(row)}
            <small>Lab · D50 · XYZ · D65 / Y=1 · OKLab · D65</small>
            <Transfer c={c} pick={pick} />
            <Library c={c} pick={pick} />
          </section>
        </div>
        <footer>
          <button disabled={!active || !!target} title={txt.eyedropper} onClick={() => drop(true)}>
            <Pipette />
            {txt.eyedropper}
          </button>
          {!target && !onChoose && (
            <button
              disabled={!active}
              onClick={() => {
                close()
                ui({ inspector: true })
              }}
            >
              <ScanEye />
              {txt.chromaInspect}
            </button>
          )}
          {!useChroma.getState().palettes && (
            <button onClick={() => ui({ palettes: { color: c, pick } })}>
              {txt.paletteStudio}
            </button>
          )}
          <button onClick={() => pick(old)}>{t('Reset', '초기화')}</button>
          <span />
          <button onClick={close}>{txt.cancel}</button>
          <button
            className="primary"
            title={t('Apply', '적용')}
            disabled={invalid || bad}
            onClick={apply}
          >
            {txt.brOK}
          </button>
        </footer>
      </dialog>
    </>
  )
}
export function Launch() {
  const target = useChroma((s) => s.target),
    studio = useChroma((s) => s.studio)
  const slot = useBrush((s) => s.picker)
  useEffect(() => {
    function open(e: MouseEvent) {
      const target = e.target
      if (target instanceof HTMLInputElement && target.type === 'color' && !target.disabled) {
        e.preventDefault()
        ui({ target })
      }
    }
    document.addEventListener('contextmenu', open, true)
    return () => document.removeEventListener('contextmenu', open, true)
  }, [])
  return slot || target || studio ? (
    <Editor key={slot ?? 'studio'} studio={studio} slot={slot ?? 'foreground'} target={target} />
  ) : null
}
