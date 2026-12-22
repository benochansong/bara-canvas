import { useState, useMemo, useEffect } from 'react'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { useTask, useLang, Select, Num, Toggle, Source, refs } from '../channels/ui'
import { close } from './state'
import { Graph } from './Graph'
import { Series, Library, Refine } from './Controls'
import { View } from './View'
import {
  methods,
  defaults,
  types,
  presets,
  roman,
  type Settings,
  type Op,
} from '../../engines/luma/model'
import { sample, display, style, views, legend, type preview } from '../../engines/luma/engine'
import { protection } from '../../engines/luma/math'
import { safe, masks } from '../../engines/luma/dependencies'
import { at, build, modes, type Mode } from '../../engines/selection/mask'
import { type Point, ink } from '../../engines/channels/edit'
import { job } from '../../engines/channels/jobs'
import { kinds as adjustments, defaults as adjust, type Kind } from '../../engines/adjust/model'
import { kinds as filters, usable, type Kind as FilterKind } from '../../engines/filters/model'
import { layer, key } from '../../services/channels'
import { addAdjustments } from '../../services/adjustments'
import { check } from '../../engines/file/project/limits'
import { errorMessage } from '../../services/lifecycle'
import {
  restrict,
  input,
  recipe,
  joined,
  toSize,
  select,
  assign,
  local,
  save,
  freeze,
  budget,
  oldMask,
  type Target,
} from '../../services/luma'
import { showPanel } from '../layout/store'
import { polar } from '../../engines/color/polar'
import { type Image } from '../../engines/channels/png'

const outputs = [
  'selection',
  'alpha',
  'alphaSeries',
  'allSeries',
  'zoneSeries',
  'layerMask',
  'adjustment',
  'stack',
  'filter',
  'dodgeMask',
  'burnMask',
] as const
type Output = (typeof outputs)[number]
export function Studio({ tab: t, initial }: { tab: Tab; initial?: Settings }) {
  const d = t.doc,
    row = layer(d)!,
    tr = useText(),
    l = useLang(),
    task = useTask(t, close),
    tabs = useWorkspace((s) => s.tabs)
  const known = masks(row).findIndex((m) => !!m?.luminosity)
  const prev = initial ? undefined : masks(row)[known]?.luminosity
  const [v, update] = useState<Settings>(initial ?? prev?.value ?? defaults()),
    set = (p: Partial<Settings>) => update((old) => ({ ...old, ...p }))
  const origin = (project?: string) =>
    !project || d.projectId === project
      ? d.id
      : (tabs.find((tab) => tab.doc.projectId === project)?.doc.id ?? 'missing')
  const [ref, pick] = useState(prev?.source ?? 'merged'),
    [docId, doc] = useState(origin(prev?.document)),
    [file, load] = useState<Image>()
  const src = tabs.find((v) => v.doc.id === docId)?.doc
  const [target, dest] = useState<Output>(
    prev ? (known === 0 ? 'layerMask' : known === 1 ? 'stack' : 'filter') : 'selection',
  )
  const [kind, choose] = useState<Kind>('curves'),
    [filter, fx] = useState<FilterKind>('surfaceBlur'),
    [index, ix] = useState(known > 1 ? known - 2 : -1)
  const [dynamic, live] = useState(prev?.mode === 'dynamic'),
    [op, combine] = useState<Mode | 'multiply'>('replace')
  const [settings, view] = useState(style),
    [result, show] = useState<ReturnType<typeof preview>>(),
    [error, warn] = useState(''),
    [waiting, wait] = useState(true),
    [refresh, again] = useState(0)
  const [exact, full] = useState(false),
    [native, detail] = useState(false),
    [stats, stat] = useState<'all' | 'weighted' | 'distribution'>('all')
  const [tool, action] = useState('point'),
    [size, diameter] = useState('1'),
    [width, span] = useState(30),
    [colorPick, drop] = useState(false)
  const [hover, inspect] = useState<ReturnType<typeof sample> & { weight: number }>()
  const [brush, change] = useState(ink),
    [strokes, paint] = useState<Point[][]>([]),
    [dose, expose] = useState(25)
  const [label, rename] = useState('')
  const a = target === 'adjustment',
    retouch = target === 'dodgeMask' || target === 'burnMask'
  const maskTarget: Target = target === 'filter' ? 'filter' : target === 'stack' ? 'stack' : 'layer'
  const applies = target === 'layerMask' || target === 'stack' || target === 'filter'
  const existing = applies ? oldMask(row, maskTarget, index) : undefined
  const validSource = src === d && (!v.spatial.startsWith('alpha:') ? v.spatial === 'none' : true)
  const binding = recipe(t, v, ref, dynamic, src?.projectId)
  const allowed =
    (applies || a) &&
    validSource &&
    (a
      ? (!row.parentId && ref === 'below') ||
        ref.startsWith('alpha:') ||
        (/^(layer|raw):/.test(ref) &&
          d.layers
            .slice(0, d.layers.indexOf(row) + 1)
            .some(
              (r) =>
                !r.parentId &&
                r.id === ref.split(':')[1] &&
                r.type !== 'adjustment' &&
                !r.localFilter &&
                !r.retouch,
            ))
      : safe(d.layers, row, { ...binding, mode: 'dynamic' })) &&
    (!existing || op === 'replace')
  const locked =
    (dynamic && !allowed) ||
    ((target === 'stack' || target === 'filter') && !usable(row)) ||
    (target === 'layerMask' && !!(row.retouch || row.localFilter))
  const refsList = refs(d).filter((s) => /^(mask|dual|vector|filters|alpha):|^selection$/.test(s))
  const source = useMemo(() => {
    try {
      if (!src) return
      if (ref === 'file') return file && toSize(file, d)
      // A new top adjustment reads the composite below its insertion point.
      if (ref === 'below' && a && src === d) {
        const rows = d.layers.slice(0, d.layers.indexOf(row) + 1)
        return input({ ...d, layers: rows }, 'merged')
      }
      return toSize(input(src, ref), d)
    } catch {
      return
    }
    // Manual refresh invalidates the rendered input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, src, ref, file, a, row, refresh])
  const space = useMemo(() => {
    try {
      return restrict(d, v.spatial)
    } catch {
      return
    }
  }, [d, v.spatial])
  const version = key(t)
  useEffect(() => {
    const c = new AbortController()
    const timer = setTimeout(async () => {
      try {
        check(source, 'chMissing')
        const response = await job(
          version,
          'lumaPreview',
          [source, v, space, native ? 8192 : 840, exact],
          c.signal,
        )
        if (!c.signal.aborted) {
          show(response)
          warn('')
        }
      } catch (e) {
        if (!c.signal.aborted) {
          show(undefined)
          warn(errorMessage(e, 'chError'))
        }
      } finally {
        if (!c.signal.aborted) wait(false)
      }
    }, 95)
    wait(true)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [source, space, v, exact, native, version])
  const image = useMemo(
    () => result && display(result.image, result.pixels, v, settings),
    [result, v, settings],
  )
  const analysis = result?.analysis
  const indices =
    target === 'zoneSeries'
      ? v.zones
      : target === 'allSeries'
        ? Array.from({ length: 18 }, (_, i) => i)
        : target === 'alphaSeries'
          ? Array.from({ length: 6 }, (_, i) => i + Math.max(0, types.indexOf(v.type)) * 6)
          : []
  const multiple = target.endsWith('Series')
  const estimate = budget(d, multiple ? indices.length : 1)
  const sampleAt = (p: Point) => {
    if (!source || !result) return
    const x = Math.max(0, Math.min(d.width - 1, Math.floor(p.x))),
      y = Math.max(0, Math.min(d.height - 1, Math.floor(p.y)))
    const s = sample(source, x, y, Math.floor(+size / 2), v)
    inspect({
      ...s,
      weight: at(
        result.pixels,
        Math.floor((x * result.pixels.width) / d.width),
        Math.floor((y * result.pixels.height) / d.height),
      ),
    })
    return s
  }
  function eyedrop(p: Point) {
    const c = sampleAt(p)
    if (!c?.valid) return
    if (colorPick) {
      const { r, g, b } = c
      set({
        tint: '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join(''),
        hue: Math.round(polar(r, g, b).h ?? 0),
        color: v.color === 'hue' ? 'hue' : 'similarity',
      })
      return
    }
    const low = Math.max(0, Math.round(c.l * 255 - width / 2)),
      high = Math.min(255, Math.round(c.l * 255 + width / 2))
    if (tool === 'point' || v.type !== 'range') set({ type: 'range', low, high, samples: [] })
    else if (v.samples.length < 32)
      set({
        samples: [
          ...v.samples,
          { low, high, lower: v.lower, upper: v.upper, exclude: tool === 'minus' },
        ],
      })
  }
  function apply() {
    if (
      existing &&
      op === 'replace' &&
      !confirm(l('Replace existing mask?', '기존 마스크를 교체할까요?'))
    )
      return
    task.run(async (signal, guard) => {
      check(source && !locked, 'chMissing')
      const verify = () => {
        guard()
        check(
          useWorkspace.getState().tabs.some((t) => t.doc === src),
          'smartStale',
        )
      }
      if (multiple) {
        check(estimate.ok && indices.length, 'tooLarge')
        const zones = target === 'zoneSeries'
        const planes = zones ? [] : await job(version, 'batch', [source, v, indices, space], signal)
        if (zones)
          for (const i of indices)
            planes.push(
              await job(
                version,
                'generate',
                [source, { ...v, type: 'zone', zones: [i] }, space],
                signal,
              ),
            )
        verify()
        save(
          t,
          planes.map((pixels, j) => {
            const k = indices[j]!,
              preset = presets[k]!
            const q: Settings = zones
              ? { ...v, type: 'zone', zones: [k] }
              : { ...v, type: preset.value.type, level: preset.value.level }
            return {
              pixels,
              binding: recipe(t, q, ref, false, src?.projectId),
              name: zones ? 'Zone ' + roman[k] : preset.name,
            }
          }),
        )
      } else {
        let m = await job(version, 'generate', [source, v, space], signal)
        if (retouch) {
          let marks = build(d)
          for (const path of strokes) {
            const { result, shared } = await job(version, 'paint', [marks, path, brush], signal)
            for (const k of shared) result.tiles[k] = marks.tiles[k]!
            marks = result
          }
          m = joined(m, marks, 'multiply')
        }
        verify()
        if (target === 'selection') select(t, m, op, v.spatial)
        else if (target === 'alpha')
          save(t, [
            {
              name:
                label.trim() ||
                l(v.type) +
                  ' ' +
                  (v.type === 'zone' ? v.zones.map((i) => roman[i]).join(' + ') : v.level),
              pixels: m,
              binding,
            },
          ])
        else if (a) {
          addAdjustments(t, [adjust(kind)], undefined, 'luStudio', { pixels: m, binding })
          showPanel('properties')
        } else if (retouch)
          local(t, m, binding, target === 'dodgeMask' ? 'rtDodge' : 'rtBurn', dose)
        else assign(t, m, binding, maskTarget, index, filter, op as Op)
      }
      close()
    })
  }
  const localSource = src ?? d
  const changeTarget = (k: Output) => {
    dest(k)
    live(false)
    combine('replace')
    if (k === 'adjustment' && ref === 'merged') pick('below')
  }
  const outputName = (k: Output) =>
    k === 'stack'
      ? l('Smart Filter Mask', '스마트 필터 마스크')
      : k === 'selection'
        ? l('Selection', '선택 영역')
        : l(k)
  const labelSource = (id: string) => {
    const [kind, k] = id.split(':')
    return (
      l(kind!) +
      ' · ' +
      (d.marquee?.saved.find((a) => a.id === k)?.name ??
        d.channels?.items.find((a) => a.id === k)?.name ??
        d.layers.find((a) => a.id === k)?.name ??
        '')
    )
  }
  return (
    <Dialog className="ch ch-dialog lu" title={tr.luStudio + ' · ' + d.name} dismiss={task.dismiss}>
      <div className="ch-columns" inert={task.busy}>
        <aside>
          <h3>{l('Source', '원본')}</h3>
          <select
            aria-label={l('Source document', '원본 문서')}
            value={docId}
            onChange={(e) => {
              doc(e.target.value)
              pick('merged')
              live(false)
            }}
          >
            {!src && (
              <option disabled value="missing">
                {l('Source unavailable · snapshot retained', '원본 문서 없음 · 마스크 유지')}
              </option>
            )}
            {tabs.map((t) => (
              <option key={t.session} value={t.doc.id}>
                {t.doc.name} · {t.doc.width} × {t.doc.height}
              </option>
            ))}
          </select>
          <Source
            doc={localSource}
            label={l('Layer or channel', '레이어 또는 채널')}
            on={pick}
            value={ref}
            extra={[
              ['below', l('Layers Below', '하단 레이어')],
              ...(file ? [['file', l('Imported PNG', '가져온 PNG')] as [string, string]] : []),
            ]}
          />
          <label className="lu-file">
            {l('Import grayscale PNG', '회색조 PNG 가져오기')}
            <input
              hidden
              type="file"
              accept=".png"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f)
                  task.run(async (signal, guard) => {
                    check(f.size < 320 * 1024 ** 2, 'tooLarge')
                    const image = await job(
                      version,
                      'decode',
                      [new Uint8Array(await f.arrayBuffer())],
                      signal,
                    )
                    guard()
                    load(image)
                    doc(d.id)
                    pick('file')
                    live(false)
                  })
              }}
            />
          </label>
          <Select
            title={l('Luminance', '휘도')}
            items={methods}
            value={v.method}
            on={(method) => set({ method })}
          />
          <Toggle
            title={l('Data texture · include transparent pixels', '데이터 텍스처 · 투명 픽셀 포함')}
            value={v.data}
            on={(data) => set({ data })}
          />
          <Library v={v} on={update} />
          <Series v={v} set={set} result={result} />
          <h4>{l('Spatial selection', '공간 선택')}</h4>
          <select
            aria-label={l('Spatial selection', '공간 선택')}
            value={v.spatial}
            onChange={(e) => set({ spatial: e.target.value })}
          >
            <option value="none">{l('none')}</option>
            {v.spatial !== 'none' && !space && (
              <option value={v.spatial} disabled>
                {l('Missing mask', '마스크 없음')}
              </option>
            )}
            {[...refsList, ...(d.marquee?.saved.map((x) => 'saved:' + x.id) ?? [])].map((id) => (
              <option key={id} value={id}>
                {labelSource(id)}
              </option>
            ))}
          </select>
          <Toggle
            title={l('Invert mask', '마스크 반전')}
            value={v.invert}
            on={(invert) => set({ invert })}
          />
        </aside>
        <div className="ch-center">
          <div className="ch-row lu-viewbar">
            <select
              aria-label={l('Preview', '미리보기')}
              value={settings.mode}
              onChange={(e) => view({ ...settings, mode: e.target.value as typeof settings.mode })}
            >
              {views.map((k) => (
                <option key={k} value={k}>
                  {l(k)}
                </option>
              ))}
            </select>
            <button
              aria-pressed={settings.split > 0}
              onClick={() => view({ ...settings, split: settings.split ? 0 : 0.5 })}
            >
              {l('Compare', '비교')}
            </button>
            <button
              aria-pressed={settings.invert}
              onClick={() => view({ ...settings, invert: !settings.invert })}
            >
              {l('Invert preview', '보기 반전')}
            </button>
            <button aria-pressed={native} onClick={() => detail(!native)}>
              {l('Full resolution', '원본 해상도')}
            </button>
          </div>
          <View
            image={image}
            size={d}
            pan={tool === 'pan'}
            onMove={sampleAt}
            onPick={eyedrop}
            draw={retouch ? (p) => paint([...strokes, p]) : undefined}
            marks={strokes}
            brush={brush.size}
          />
          {['zones', 'falseColor'].includes(settings.mode) && (
            <div className="lu-legend">
              {legend.map((color, i) => (
                <i key={i} style={{ background: color }}>
                  {roman[i]}
                </i>
              ))}
            </div>
          )}
          <div className="lu-status" role="status">
            {waiting
              ? l('Updating…', '계산 중…')
              : error || (result?.sampled ? l('Sampled', '축소 분석') : l('Full', '전체 분석'))}
            {analysis &&
              ' · ' +
                l('Coverage', '커버리지') +
                ' ' +
                (analysis.ratio * 100).toFixed(2) +
                '% · ' +
                Math.round(analysis.coverage).toLocaleString() +
                ' px'}
          </div>
          <div className="ch-row lu-tools">
            <select
              aria-label={l('Eyedropper', '스포이트')}
              value={tool}
              onChange={(e) => action(e.target.value)}
            >
              {['point', 'plus', 'minus', 'pan'].map((k) => (
                <option key={k} value={k}>
                  {l(k)}
                </option>
              ))}
            </select>
            <select
              aria-label={l('Sample size', '샘플 크기')}
              value={size}
              onChange={(e) => diameter(e.target.value)}
            >
              {[1, 3, 5, 11, 31].map((k) => (
                <option key={k} value={k}>
                  {k} × {k}
                </option>
              ))}
            </select>
            <input
              aria-label={l('Sample width', '샘플 너비')}
              type="number"
              min={0}
              max={255}
              value={width}
              onChange={(e) => span(Math.max(0, Math.min(255, +e.target.value)))}
            />
            <Toggle title={l('Pick color', '색상 선택')} value={colorPick} on={drop} />
            <button aria-pressed={exact} onClick={() => full(!exact)}>
              {l('Exact stats', '정확한 통계')}
            </button>
          </div>
          <small>
            {hover
              ? 'RGB ' +
                [hover.r, hover.g, hover.b].join(' / ') +
                ' · L ' +
                Math.round(hover.l * 255) +
                ' (' +
                hover.l.toFixed(4) +
                ') · Zone ' +
                roman[hover.zone] +
                ' · ' +
                l('Mask', '마스크') +
                ' ' +
                hover.weight +
                ' · ' +
                l('Protection factor', '보호 후 강도') +
                ' ' +
                protection(v, hover.l, hover.r, hover.g, hover.b).toFixed(2)
              : l('Sample the image to set a range.', '이미지를 클릭해 명도 범위를 지정하세요.')}
          </small>
        </div>
        <aside>
          <div className="ch-row lu-head">
            <h3>
              {l(v.type)} {types.indexOf(v.type) < 3 ? v.level : ''}
            </h3>
            <select
              aria-label={l('Histogram', '히스토그램')}
              value={stats}
              onChange={(e) => stat(e.target.value as typeof stats)}
            >
              {(['all', 'weighted', 'distribution'] as const).map((s) => (
                <option key={s} value={s}>
                  {l(s)}
                </option>
              ))}
            </select>
          </div>
          <Graph
            v={v}
            set={set}
            bins={
              analysis &&
              (stats === 'all'
                ? analysis.bins
                : stats === 'weighted'
                  ? analysis.selected
                  : analysis.distribution)
            }
          />
          {analysis && (
            <div className="ch-stats">
              {Object.entries(stats === 'weighted' ? analysis.weighted : analysis.stats)
                .slice(0, 5)
                .map(([k, x]) => (
                  <span key={k}>
                    {tr[k as keyof typeof tr] ?? k} <b>{x}</b>
                  </span>
                ))}
            </div>
          )}
          <Refine v={v} set={set} />
          <details>
            <summary>{l('Overlay & Clipping Warning', '오버레이·명암 잘림 경고')}</summary>
            <input
              aria-label={l('Color', '색상')}
              type="color"
              value={settings.tint}
              onChange={(e) => view({ ...settings, mode: 'overlay', tint: e.target.value })}
            />
            <Num
              label={l('Overlay opacity', '오버레이 불투명도')}
              min={0}
              max={1}
              n={settings.opacity}
              step={0.01}
              range
              on={(opacity) => view({ ...settings, opacity })}
            />
            <Num
              label={l('Split', '분할 위치')}
              min={0}
              max={1}
              n={settings.split}
              step={0.01}
              range
              on={(split) => view({ ...settings, split })}
            />
            <Toggle
              title={l('Shadow warning', '어두운 영역 경고')}
              value={settings.low}
              on={(low) => view({ ...settings, low })}
            />
            <Toggle
              title={l('Highlight warning', '밝은 영역 경고')}
              value={settings.high}
              on={(high) => view({ ...settings, high })}
            />
            <Toggle
              title={l('Individual RGB', '개별 RGB')}
              value={settings.rgb}
              on={(rgb) => view({ ...settings, rgb })}
            />
            <Num
              label={l('Threshold', '임계값')}
              max={127}
              n={settings.threshold}
              on={(threshold) => view({ ...settings, threshold })}
            />
            <Num
              label={l('Warning opacity', '경고 불투명도')}
              max={1}
              step={0.01}
              n={settings.alert}
              range
              on={(alert) => view({ ...settings, alert })}
            />
            <p>
              {l(
                'Blue marks low values, red marks high values. At threshold 0 the limits are 0 and 255.',
                '파랑은 하한, 빨강은 상한입니다. 임계값이 0이면 0과 255만 표시합니다.',
              )}
            </p>
          </details>
          <h4>
            {l('Output', '출력')} · {row.name}
          </h4>
          <select
            aria-label={l('Destination', '대상')}
            value={target}
            onChange={(e) => changeTarget(e.target.value as Output)}
          >
            {outputs.map((k) => (
              <option
                key={k}
                value={k}
                disabled={
                  ((k === 'filter' || k === 'stack') && !usable(row)) ||
                  (k === 'layerMask' && !!(row.retouch || row.localFilter)) ||
                  (k === 'alphaSeries' && types.indexOf(v.type) > 2) ||
                  (k === 'zoneSeries' && v.type !== 'zone')
                }
              >
                {outputName(k)}
              </option>
            ))}
          </select>
          {a && (
            <select
              aria-label={l('Adjustment', '조정')}
              value={kind}
              onChange={(e) => choose(e.target.value as Kind)}
            >
              {adjustments.map((k) => (
                <option key={k} value={k}>
                  {tr[`aj${k}`]}
                </option>
              ))}
            </select>
          )}
          {target === 'filter' && (
            <select
              aria-label={l('Filter target', '필터 대상')}
              value={index}
              onChange={(e) => ix(+e.target.value)}
            >
              <option value={-1}>{l('New filter', '새 필터')}</option>
              {row.filterStack?.filters.map((f, j) => (
                <option value={j} key={f.id}>
                  {j + 1} · {tr[`sf${f.parameters.type}`]}
                </option>
              ))}
            </select>
          )}
          {((target === 'filter' && index < 0) ||
            (target === 'stack' && !row.filterStack?.filters.length)) && (
            <select
              aria-label={l('Filter', '필터')}
              value={filter}
              onChange={(e) => fx(e.target.value as FilterKind)}
            >
              {filters.map((k) => (
                <option key={k} value={k}>
                  {tr[`sf${k}`]}
                </option>
              ))}
            </select>
          )}
          {(a || applies) && (
            <>
              <div className="ch-grid">
                <button aria-pressed={!dynamic} onClick={() => live(false)}>
                  {l('Static Mask', '정적 마스크')}
                </button>
                <button disabled={!allowed} aria-pressed={dynamic} onClick={() => live(true)}>
                  {l('Dynamic Mask', '동적 마스크')}
                </button>
              </div>
              {!allowed && (
                <p>
                  {l(
                    'For live updates choose Layers Below or an independent saved channel, with Replace and no temporary selection.',
                    '자동 갱신은 하단 레이어나 독립 채널을 고르고, 임시 선택 없이 대체 모드를 사용하세요.',
                  )}
                </p>
              )}
              {existing?.luminosity && (
                <button
                  onClick={() => {
                    const b = existing.luminosity!
                    update(b.value)
                    doc(origin(b.document))
                    pick(b.source)
                    live(b.mode === 'dynamic')
                  }}
                >
                  {l('Load settings', '설정 불러오기')}
                </button>
              )}
              {existing?.luminosity?.mode === 'dynamic' && (
                <button
                  onClick={() =>
                    task.run(async () => {
                      freeze(t, maskTarget, index)
                      close()
                    })
                  }
                >
                  {tr.luFreeze}
                </button>
              )}
            </>
          )}
          {(target === 'selection' || existing) && (
            <Select
              title={l('Operation', '연산')}
              items={[...modes, 'multiply']}
              value={op}
              on={combine}
            />
          )}
          {target === 'alpha' && (
            <input
              aria-label={l('Channel name', '채널 이름')}
              value={label}
              maxLength={89}
              placeholder={l(v.type)}
              onChange={(e) => rename(e.target.value)}
            />
          )}
          {multiple && (
            <p>
              {indices.length} · {(estimate.bytes / 1024 ** 2).toFixed(1)} MiB{' '}
              {l('before compression', '압축 전')}
              {!estimate.ok ? ' · ' + tr.tooLarge : ''}
            </p>
          )}
          {retouch && (
            <>
              <p>
                {l(
                  'Paint on the image to create a non-destructive correction. Cyan marks the stroke path.',
                  '이미지에 칠해 비파괴 보정 레이어를 만듭니다. 청록색은 획 위치입니다.',
                )}
              </p>
              <Num label={l('Exposure', '노출')} n={dose} max={100} range on={expose} />
              <Num
                label={l('Strength', '광도 강도')}
                n={brush.opacity}
                max={1}
                step={0.01}
                range
                on={(opacity) => change({ ...brush, opacity })}
              />
              <Num
                label={l('Size', '크기')}
                max={512}
                min={1}
                n={brush.size}
                range
                on={(size) => change({ ...brush, size })}
              />
              <Num
                label={l('Hardness', '경도')}
                n={brush.hardness}
                max={100}
                range
                on={(hardness) => change({ ...brush, hardness })}
              />
              <Num
                label={l('Flow', '흐름')}
                n={brush.flow}
                max={1}
                step={0.01}
                range
                on={(flow) => change({ ...brush, flow })}
              />
              <Toggle
                title={l('Pressure', '필압')}
                value={brush.pressure}
                on={(pressure) => change({ ...brush, pressure })}
              />
              <button disabled={!strokes.length} onClick={() => paint(strokes.slice(0, -1))}>
                {tr.undo}
              </button>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span role="alert">
          {task.busy ? tr.sfWait : task.error || error || (locked ? tr.protectedLayer : '')}
        </span>
        <button
          disabled={task.busy}
          onClick={() => {
            update(defaults())
            view(style)
            paint([])
            live(false)
          }}
        >
          {l('Reset', '초기화')}
        </button>
        <button disabled={task.busy} onClick={() => again(refresh + 1)}>
          {l('Refresh', '갱신')}
        </button>
        <button onClick={task.dismiss}>{tr.cancel}</button>
        <button
          className="ch-primary"
          disabled={
            task.busy ||
            !source ||
            !!error ||
            locked ||
            (retouch && !strokes.length) ||
            (multiple && (!indices.length || !estimate.ok))
          }
          onClick={apply}
        >
          {tr.ajApply} · {outputName(target)}
        </button>
      </footer>
    </Dialog>
  )
}
