import { useEffect, useMemo, useState } from 'react'
import { Dialog } from '../../components/Dialog'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import {
  active,
  commit,
  key,
  layer,
  localSelection,
  output,
  resolve,
  setMask,
  thumb,
  writable,
  write,
} from '../../services/channels'
import { errorMessage } from '../../services/lifecycle'
import { apply } from '../../services/selection'
import {
  methods,
  modes,
  parts,
  colors,
  change,
  type Part,
  type Color,
} from '../../engines/channels/model'
import {
  initial,
  mask,
  gray,
  replace,
  fit,
  resized,
  histogram,
} from '../../engines/channels/pixels'
import { defaults } from '../../engines/adjust/model'
import { job } from '../../engines/channels/jobs'
import type { Mask } from '../../engines/selection/mask'
import type { Image } from '../../engines/channels/png'
import { check } from '../../engines/file/project/limits'
import { Num, Toggle, Select, Source, Picture, useTask, useCh, useLang, close } from './ui'
export function Calculations({ tab: t, applyImage }: { tab: Tab; applyImage: boolean }) {
  const tabs = useWorkspace((s) => s.tabs),
    l = useLang(),
    tr = useText(),
    task = useTask(t),
    d = t.doc,
    s = useCh(),
    c = active(d)
  const selected = c.items.find((a) => a.id === s.selected),
    part: Part = parts.find((k) => k === s.selected) ?? 'gray'
  const [refs, choose] = useState([
    { id: d.id, ref: selected ? 'alpha:' + selected.id : s.source, part },
    { id: d.id, ref: 'merged', part: 'gray' as Part },
  ])
  const [rowId, selectLayer] = useState(d.activeLayerId),
    row = layer(d, rowId)
  const [destination, dest] = useState(applyImage ? (selected ? 'alpha' : 'rgb') : 'newAlpha')
  const [band, writeBand] = useState<Color | 'rgb'>(
      s.selected === 'a' || part === 'gray' ? 'rgb' : (part as Color),
    ),
    [preserve, lock] = useState(true),
    [alpha, id] = useState(selected?.id ?? c.items[0]?.id ?? '')
  const [v, edit] = useState({ ...initial, mode: applyImage ? ('normal' as const) : initial.mode }),
    [useMask, restrict] = useState('constant'),
    [mix, enable] = useState(false)
  const [settings, config] = useState(defaults('channelMixer'))
  const [index, number] = useState(0),
    [preview, show] = useState<Image[]>(),
    [error, warn] = useState('')
  const rgb = destination === 'rgb',
    toAlpha = destination === 'alpha',
    toMask = destination === 'mask' || destination === 'stack'
  const sourceA = applyImage
    ? rgb
      ? 'raw:' + rowId
      : toAlpha
        ? 'alpha:' + alpha
        : (destination === 'stack' ? 'filters:' : 'mask:') + rowId
    : refs[0]!.ref
  const target = c.items.find((a) => a.id === alpha)
  const blocked =
    applyImage &&
    (rgb
      ? !writable(d, row, !preserve)
      : toAlpha
        ? !target || target.locked
        : !row || (destination === 'stack' && !row.filterStack))
  const [rgbSource, color] = useState(false)
  async function compute(signal: AbortSignal, small: boolean) {
    const input = (mix ? refs.slice(0, 1) : refs).map((r, i) => {
      const doc = applyImage && !i ? d : tabs.find((t) => t.doc.id === r.id)?.doc
      check(doc, 'chMissing')
      const from = i ? r.ref : sourceA
      if (
        applyImage &&
        !i &&
        toMask &&
        row &&
        !(destination === 'mask' ? row.pasteMask : row.filterStack?.mask)
      )
        return mask(resolve(d, 'merged'), 'a')
      return resolve(doc, from)
    })
    const a = input[0]!,
      b = input[1] ?? a,
      size = rgb ? a : d
    let m: Mask | undefined
    if (useMask !== 'constant') {
      m = rgb && row && useMask === 'selection' ? localSelection(t, row) : mask(resolve(d, useMask))
      check(m && m.width === size.width && m.height === size.height, 'invalidSize')
    }
    if (!mix && v.align === 'reject')
      check(
        input.every((p) => p.width === size.width && p.height === size.height),
        'invalidSize',
      )
    const read = (p: typeof a, k: Part) => mask(small ? resized(p, fit(p, 480)) : p, k)
    const sample = small ? fit(size, 480) : { width: size.width, height: size.height }
    const fields: Partial<Record<Color, Mask>> = {}
    let first: Mask | undefined, second: Mask | undefined, result: Mask | undefined
    const keys = rgb
      ? band === 'rgb'
        ? colors.slice(0, preserve ? 3 : 4)
        : [band]
      : ['r' as const]
    for (const k of keys) {
      const start = read(a, rgb ? k : refs[0]!.part),
        other = read(b, rgb && rgbSource ? k : refs[1]!.part)
      if (!first) {
        first = start
        second = other
      }
      let source = other
      if (mix) {
        const src = small ? resized(a, fit(a, 480)) : 'tiles' in a ? gray(a) : a
        source = await job(key(t), 'mixer', [src, settings, index], signal)
      }
      const options = mix
        ? { ...initial, mode: 'normal' as const, invert: v.invert, opacity: v.opacity }
        : v
      const next = await job(
        key(t),
        'calculate',
        [start, source, sample, options, m ? (small ? mask(resized(m, sample)) : m) : undefined],
        signal,
      )
      fields[k] = next
      result ??= next
    }
    check(first && second && result, 'chMissing')
    const image =
      rgb && 'data' in a ? replace(small ? resized(a, sample) : a, fields, preserve) : undefined
    return {
      result,
      image,
      views: small
        ? [thumb(first, 'gray', 112), thumb(second, 'gray', 112), image ?? gray(result)]
        : [],
    }
  }
  const bins = useMemo(
    () => (mix && preview?.[2] ? histogram(preview[2], 'r', true).bins : undefined),
    [mix, preview],
  )
  const marker = JSON.stringify([
    refs,
    rowId,
    destination,
    band,
    preserve,
    alpha,
    v,
    useMask,
    mix,
    settings,
    index,
    rgbSource,
  ])
  useEffect(() => {
    const a = new AbortController()
    const timer = setTimeout(() => {
      if (blocked) {
        show(undefined)
        warn(tr.protectedLayer)
        return
      }
      compute(a.signal, true)
        .then((r) => {
          if (!a.signal.aborted) {
            show(r.views)
            warn('')
          }
        })
        .catch((e) => {
          if (!a.signal.aborted) {
            show(undefined)
            warn(errorMessage(e, 'chError'))
          }
        })
    }, 125)
    return () => {
      clearTimeout(timer)
      a.abort()
    }
    // The serialized controls and live tabs identify all preview inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marker, tabs, blocked, tr])
  function save() {
    if (
      toMask &&
      row &&
      (destination === 'mask' ? row.pasteMask : row.filterStack?.mask) &&
      !confirm(l('Replace existing mask?', '기존 마스크를 교체할까요?'))
    )
      return
    task.run(async (signal, guard) => {
      const { result, image } = await compute(signal, false)
      guard()
      const now = useWorkspace.getState().tabs
      for (const r of mix ? refs.slice(0, 1) : refs) {
        const previous = tabs.find((x) => x.doc.id === r.id)
        check(
          previous &&
            now.some((x) => x.session === previous.session && x.stateId === previous.stateId),
          'smartStale',
        )
      }
      if (rgb && row && image) await write(t, row, image, 'chApply', !preserve, signal)
      else if (toAlpha) commit(t, change(c, alpha, { pixels: result }), 'chApply')
      else if (toMask && row) setMask(t, row, result, destination === 'stack')
      else if (destination === 'selection') apply(t, result)
      else
        await output(
          t,
          [{ name: tr.chCalc, pixels: result }],
          destination === 'newLayer' ? 'layer' : destination === 'newAlpha' ? 'alpha' : 'document',
          'chCalc',
          signal,
        )
      close()
    })
  }
  return (
    <Dialog
      className="ch ch-dialog"
      title={applyImage ? tr.chApply : tr.chCalc}
      dismiss={task.dismiss}
    >
      <div className="ch-columns" inert={task.busy}>
        <aside>
          {(mix ? refs.slice(0, 1) : refs).map((r, i) => {
            const doc = tabs.find((t) => t.doc.id === r.id)?.doc ?? d
            const set = (patch: Partial<typeof r>) =>
              choose(refs.map((x, j) => (i === j ? { ...x, ...patch } : x)))
            return (
              <section key={i}>
                <h3>
                  {i ? 'B' : 'A'} · {applyImage && !i ? l('Target', '대상') : l('Source', '원본')}
                </h3>
                {applyImage && !i ? (
                  <>
                    <Select
                      title={l('Destination', '대상')}
                      value={destination}
                      on={dest}
                      items={['rgb', 'alpha', 'mask', 'stack']}
                    />
                    {toAlpha ? (
                      <select value={alpha} onChange={(e) => id(e.target.value)}>
                        {c.items.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select value={rowId} onChange={(e) => selectLayer(e.target.value)}>
                        {d.layers.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {rgb && (
                      <>
                        <Select
                          title={tr.channels}
                          items={['rgb', 'r', 'g', 'b']}
                          value={band}
                          on={writeBand}
                        />
                        <Toggle
                          title={l('Preserve transparency', '투명도 유지')}
                          value={preserve}
                          on={lock}
                        />
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <select
                      aria-label={l('Document', '문서') + ' ' + (i ? 'B' : 'A')}
                      value={r.id}
                      onChange={(e) => set({ id: e.target.value, ref: 'merged' })}
                    >
                      {tabs.map((v) => (
                        <option key={v.session} value={v.doc.id}>
                          {v.doc.name} · {v.doc.width}×{v.doc.height}
                        </option>
                      ))}
                    </select>
                    <Source
                      doc={doc}
                      value={r.ref}
                      label={l('Source', '원본') + ' ' + (i ? 'B' : 'A')}
                      on={(ref) => set({ ref })}
                    />
                    {rgb && i === 1 && (
                      <Toggle
                        title={l('Match RGBA', 'RGBA 성분 대응')}
                        value={rgbSource}
                        on={color}
                      />
                    )}
                    {(!rgb || !rgbSource) && (
                      <Select
                        title={tr.channels}
                        value={r.part}
                        items={parts}
                        on={(part) => set({ part })}
                      />
                    )}
                  </>
                )}
                {!mix && (
                  <Toggle
                    title={l('Invert', '반전') + ' ' + (i ? 'B' : 'A')}
                    value={i ? v.b : v.a}
                    on={(n) => edit({ ...v, [i ? 'b' : 'a']: n })}
                  />
                )}
                <Picture image={preview?.[i]} />
              </section>
            )
          })}
        </aside>
        <div className="ch-center">
          <div className="ch-backdrop">
            <Picture image={preview?.[2]} />
          </div>
          {bins && (
            <svg className="ch-hist" aria-label={l('histogram')} viewBox="0 0 256 70">
              <path
                fill="#77cce8"
                d={
                  'M0 70 ' +
                  Array.from(
                    bins,
                    (n, i) => 'L' + i + ' ' + (69 - 68 * Math.sqrt(n / Math.max(...bins, 1))),
                  ).join(' ') +
                  'L255 70Z'
                }
              />
            </svg>
          )}
          <p>{error || task.error || l('Preview · sampled', '축소 미리보기')}</p>
        </div>
        <aside>
          <h3>{tr.chCalc}</h3>
          {!applyImage && <Toggle title={l('mixer')} value={mix} on={enable} />}
          {mix ? (
            <>
              <Select
                title={tr.channels}
                value={colors[index]!}
                items={colors.slice(0, 3)}
                on={(k) => number(colors.indexOf(k))}
              />
              {(['red', 'green', 'blue', 'constant'] as const).map((k, i) => (
                <Num
                  key={k}
                  label={i === 3 ? l(k) : l(colors[i]!)}
                  min={-200}
                  max={200}
                  n={settings.rows[index]![k]}
                  on={(n) =>
                    config({
                      ...settings,
                      rows: settings.rows.map((a, j) => (j === index ? { ...a, [k]: n } : a)),
                    })
                  }
                  range
                />
              ))}
              <Toggle
                title={l('Invert result', '결과 반전')}
                value={v.invert}
                on={(invert) => edit({ ...v, invert })}
              />
              <Num
                label={l('opacity')}
                n={v.opacity}
                on={(opacity) => edit({ ...v, opacity })}
                step={0.01}
                max={1}
                range
              />
              <Source
                doc={d}
                value={useMask}
                label={l('Mask · constant = none', '마스크 · 고정값은 없음')}
                on={restrict}
                constant
              />
              <p>
                {l(
                  'Mix RGB from source A into one grayscale channel.',
                  'A 원본의 RGB 성분을 회색조 채널 하나로 혼합합니다.',
                )}
              </p>
            </>
          ) : (
            <>
              <Select
                title={l('Operation', '연산')}
                value={v.mode}
                items={modes}
                on={(mode) => edit({ ...v, mode })}
              />
              <Num
                label={l('opacity')}
                n={v.opacity}
                on={(opacity) => edit({ ...v, opacity })}
                step={0.01}
                max={1}
                range
              />
              <Num
                label={l('Scale', '배율')}
                n={v.scale}
                on={(scale) => edit({ ...v, scale })}
                step={0.01}
                min={0.01}
                max={16}
              />
              <Num
                label={l('Offset', '오프셋')}
                n={v.offset}
                on={(offset) => edit({ ...v, offset })}
                min={-255}
              />
              <Toggle
                title={l('Invert result', '결과 반전')}
                value={v.invert}
                on={(invert) => edit({ ...v, invert })}
              />
              <Source
                doc={d}
                value={useMask}
                label={l('Mask · constant = none', '마스크 · 고정값은 없음')}
                on={restrict}
                constant
              />
              <Select
                title={l('Alignment', '정렬')}
                value={v.align}
                items={['stretch', 'center', 'topLeft', 'reject']}
                on={(align) => edit({ ...v, align })}
              />
              <Select
                title={l('Resampling', '리샘플링')}
                value={v.method}
                items={methods}
                on={(method) => edit({ ...v, method })}
              />
            </>
          )}
          {!applyImage && (
            <Select
              title={l('Result', '결과')}
              value={destination}
              on={dest}
              items={['newAlpha', 'selection', 'document', 'newLayer', 'mask']}
            />
          )}
        </aside>
      </div>
      <footer>
        <span role="alert">{task.error}</span>
        <button onClick={task.dismiss}>{tr.cancel}</button>
        <button disabled={task.busy || blocked} className="ch-primary" onClick={save}>
          {l('Apply', '적용')}
        </button>
      </footer>
    </Dialog>
  )
}
