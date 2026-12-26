import { useEffect, useRef, useState, useMemo } from 'react'
import { Activity, Camera, PanelLeft, PanelRight, RefreshCw, Maximize2, X } from 'lucide-react'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useLocale, setLanguage } from '../../i18n'
import { useT } from '../chroma/controls'
import { closeScope, commitMask, newPattern, provider, type Request } from '../../services/scopes'
import { revision } from '../../core/chroma/extract/source'
import { accessMask } from '../../services/masks'
import { run } from '../../core/chroma/scopes/runner'
import {
  inputs,
  scenes,
  layouts,
  entire,
  overlays,
  modes,
  type Look,
  type Options,
  type Range,
  type Point,
} from '../../core/chroma/scopes/model'
import { patterns } from '../../core/chroma/scopes/patterns'
import { store, formats, archive, initial, type Preset } from '../../core/chroma/scopes/files'
import type { Summary } from '../../core/chroma/scopes/job'
import { Settings, Warnings } from './Settings'
import { useLabel, Flag, Num, Select } from './ui'
import { Panels } from './Panels'
import { Monitor } from './Monitor'
import { inspect, Inspector, Stats, type Pin } from './Inspect'
import { fmt } from './chart'
import { download, report, templates, types } from './report'
import './style.css'
type Shot = { a: Summary; name: string; v: Look }
export default function Studio({ tab }: { tab: Tab }) {
  const t = useT(),
    tr = useLabel(),
    lang = useLocale((s) => s.language),
    tabs = useWorkspace((s) => s.tabs)
  const [session, switchTab] = useState(tab.session),
    current = tabs.find((a) => a.session === session) ?? tab
  const d = current.doc
  const [request, configure] = useState<Request>({
    type: 'Composite',
    stage: 'Final',
    layer: '',
    stop: '',
    pattern: '100%',
    region: entire,
  })
  const [o, settings] = useState(initial.options),
    [v, visual] = useState(initial.look),
    [name, rename] = useState('Studio'),
    [presets, items] = useState<Preset[]>([]),
    [ready, start] = useState(false)
  const [a, result] = useState<Summary>(),
    [frozen, freeze] = useState(false),
    [error, fail] = useState(''),
    [progress, wait] = useState(0),
    [tick, refresh] = useState(0),
    [page, go] = useState('Settings')
  const [range, select] = useState<Range>(),
    [zoom, scale] = useState(1),
    [full, focus] = useState(false),
    [points, update] = useState<Pin>({ points: [], index: -1, size: 1, move: false }),
    [hover, follow] = useState<Point>([0.5, 0.5])
  const [mode, compare] = useState<(typeof modes)[number]>('Side'),
    [shots, album] = useState<Shot[]>([]),
    [refA, reference] = useState<Summary>()
  const [title, template] = useState<(typeof templates)[number]>('Professional'),
    [note, memo] = useState(''),
    [loading, lock] = useState(false)
  const [how, action] = useState<'replace' | 'add' | 'subtract' | 'intersect' | 'save' | 'mask'>(
    'replace',
  )
  const [mask, edit] = useState({ grow: 0, smooth: 0, feather: 0, inverse: false, luma: false })
  const dialog = useRef<HTMLDialogElement>(null),
    task = useRef<AbortController | undefined>(undefined),
    saveMask = useRef<AbortController | undefined>(undefined)
  const r = a?.result,
    region = request.region,
    l = v.layout
  const currentKey = JSON.stringify([
    revision(current),
    request,
    request.file?.name,
    request.file?.lastModified,
    o,
    tick,
  ])
  const [last, key] = useState('')
  const busy = progress >= 0,
    stale = last !== currentKey
  const set = (p: Partial<Options>) => settings({ ...o, ...p }),
    view = (p: Partial<Look>) => visual({ ...v, ...p }),
    layout = (p: Partial<Look['layout']>) => view({ layout: { ...l, ...p } })
  const change = (p: Partial<Request>) => {
    configure({ ...request, ...p })
    select(undefined)
    update({ ...points, index: -1, points: [] })
  }
  const roi = (p: Partial<typeof region>) => configure({ ...request, region: { ...region, ...p } })
  const user = useMemo(() => ({ name, options: o, look: v, region }), [name, o, v, region])
  function restore(p: Preset) {
    settings(p.options)
    visual(p.look)
    rename(p.name)
    change({ region: p.region })
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    let active = true
    store()
      .then((data) => {
        if (active) {
          settings(data.user.options)
          visual(data.user.look)
          rename(data.user.name)
          configure((prev) => ({ ...prev, region: data.user.region }))
          items(data.items)
        }
      })
      .catch(() => {
        if (active) fail('storage')
      })
      .finally(() => {
        if (active) start(true)
      })
    return () => {
      active = false
      el.close()
      saveMask.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (!ready) return
    const id = setTimeout(
      () => void store({ user, items: presets }).catch(() => fail('storage')),
      200,
    )
    return () => clearTimeout(id)
  }, [ready, user, presets])
  const saved = useRef({ user, items: presets, ready })
  useEffect(() => {
    saved.current = { user, items: presets, ready }
  }, [user, presets, ready])
  useEffect(
    () => () => {
      if (saved.current.ready) void store(saved.current).catch(() => undefined)
    },
    [],
  )
  const manual = useRef(-1)
  useEffect(() => {
    if (!ready || frozen || (!v.fps && manual.current === tick)) {
      wait(-1)
      return
    }
    const controller = new AbortController(),
      s = controller.signal
    task.current = controller
    wait(0)
    fail('')
    const id = setTimeout(
      async () => {
        manual.current = tick
        try {
          const { input, source } = await provider(current, request, s)
          try {
            const x = await run(input, source, o, s, (n) => wait(n))
            if (!s.aborted) {
              result(x)
              key(currentKey)
            }
          } finally {
            input.dispose?.()
          }
        } catch {
          if (!s.aborted) {
            result(undefined)
            fail('source')
          }
        } finally {
          if (!s.aborted) wait(-1)
        }
      },
      v.fps ? 1000 / v.fps : 0,
    )
    return () => {
      clearTimeout(id)
      controller.abort()
    }
  }, [currentKey, ready, tick, frozen, v.fps, request, o, current])
  function cancel() {
    task.current?.abort()
    saveMask.current?.abort()
    lock(false)
    wait(-1)
  }
  const live =
    !!a &&
    !busy &&
    !stale &&
    !frozen &&
    !loading &&
    current.session === tab.session &&
    r?.source.documentId === tab.doc.id &&
    r.source.sourceRevision === revision(tab)
  async function apply() {
    if (!live || !r) return
    const ctrl = new AbortController()
    saveMask.current = ctrl
    lock(true)
    try {
      const { input } = await provider(tab, request, ctrl.signal)
      const m = await run(input, r.source, o, ctrl.signal, undefined, { ...mask, range, look: v })
      ctrl.signal.throwIfAborted()
      commitMask(tab, m, how, name)
      closeScope()
    } catch {
      if (!ctrl.signal.aborted) fail('mask')
    } finally {
      lock(false)
    }
  }
  function shot() {
    if (!a || shots.length >= 8) return
    album([...shots, { a, v, name: name + ' ' + (shots.length + 1) }])
    reference(a)
  }
  async function load(file: File) {
    try {
      if (file.size > 1024 * 1024) throw Error()
      const x = archive.parse(JSON.parse(await file.text()))
      if (x.format === 'bscope') restore(x.item)
      else if (x.format === 'bscopelayout') view({ layout: x.layout })
      else items([...presets, ...x.items].slice(-64))
      fail('')
    } catch {
      fail('file')
    }
  }
  const pin = (p: Partial<Pin>) => update({ ...points, ...p })
  const point = points.points[points.index] ?? hover
  const cursor = useMemo(() => a && inspect(a, point, points.size), [a, point, points.size])
  const pick = (p: Point, click: boolean) => {
    if (!click) {
      if (points.index < 0 && page === 'Inspect') follow(p)
      return
    }
    if (region.shape === 'Polygon' && region.points.length < 128) {
      roi({ points: [...region.points, p] })
      return
    }
    if (region.shape === 'Profile') {
      roi({ y: p[1] })
      return
    }
    const ps =
      points.move && points.index >= 0
        ? points.points.map((q, i) => (i === points.index ? p : q))
        : [...points.points, p].slice(-16)
    pin({ points: ps, index: points.move && points.index >= 0 ? points.index : ps.length - 1 })
    go('Inspect')
    layout({ right: true })
  }
  const files = t('Report', '보고서')
  const message =
    error === 'source'
      ? t(
          'Check visibility, stage, file and region. A selection or mask must exist for those sources.',
          '레이어 표시, 단계, 파일 및 영역을 확인하세요. 선택과 마스크는 먼저 만들어야 합니다.',
        )
      : error === 'storage'
        ? t('Could not save preferences', '설정 저장 실패')
        : error === 'file'
          ? t('Invalid file', '잘못된 파일')
          : t('Unable to create selection or mask', '선택 또는 마스크 생성 실패')
  const wide = l.dock === 'Right',
    side = wide
      ? { gridTemplateColumns: '1fr ' + l.size + '%' }
      : { gridTemplateRows: l.dock === 'Top' ? l.size + '% 1fr' : '1fr ' + l.size + '%' }
  const match = refA?.result.settingsRevision === r?.settingsRevision
  return (
    <dialog
      ref={dialog}
      className="ss"
      aria-label={t('Scope Studio', '스코프 스튜디오')}
      aria-busy={busy || loading}
      onCancel={(e) => {
        e.preventDefault()
        closeScope()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <Activity size={20} />
        <b>BARA CHROMA</b>
        <strong>{t('Scope Studio', '스코프 스튜디오')}</strong>
        <button
          aria-label={t('Sources', '분석 대상')}
          aria-pressed={l.left}
          onClick={() => layout({ left: !l.left })}
        >
          <PanelLeft size={15} />
        </button>
        <select
          aria-label={t('Multi Scope', '다중 스코프')}
          value={layouts.findIndex((a) => a.join() === l.plots.join())}
          onChange={(e) => layout({ plots: layouts[+e.target.value]! })}
        >
          <option value="-1" disabled>
            {tr('Custom')}
          </option>
          {layouts.map((_, i) => (
            <option key={i} value={i}>
              {['1', '2', '3', '4', '4 · CIE', '6'][i]} · {t('Scopes', '스코프')}
            </option>
          ))}
        </select>
        <button
          aria-label={t('Settings', '설정')}
          aria-pressed={l.right}
          onClick={() => layout({ right: !l.right })}
        >
          <PanelRight size={15} />
        </button>
        <div className="ss-space" />
        <button
          disabled={!a}
          aria-pressed={frozen}
          onClick={() => {
            freeze(!frozen)
            refresh(tick + 1)
          }}
        >
          {frozen ? t('Resume Scope', '스코프 재개') : t('Freeze Scope', '스코프 고정')}
        </button>
        <button disabled={!a || busy || shots.length >= 8} onClick={shot}>
          <Camera size={14} />
          {t('Snapshot', '스냅샷')}
        </button>
        <button
          onClick={() => {
            layout({ right: true })
            go('Report')
          }}
        >
          {t('Export report', '보고서 내보내기')}
        </button>
        <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
          {lang === 'en' ? '한국어' : 'English'}
        </button>
        <button aria-label={t('Close', '닫기')} onClick={closeScope}>
          <X size={17} />
        </button>
      </header>
      <main
        style={{
          gridTemplateColumns:
            (l.left ? 'clamp(200px,17vw,295px) ' : '') +
            'minmax(0,1fr)' +
            (l.right ? ' clamp(243px,20vw,360px)' : ''),
        }}
      >
        {l.left && (
          <aside>
            <b>{t('Analysis source', '분석 대상')}</b>
            <select
              aria-label={t('Document', '문서')}
              value={current.session}
              onChange={(e) => {
                switchTab(e.target.value)
                change({ type: 'Composite', stop: '', layer: '', stage: 'Final' })
              }}
            >
              {tabs.map((a) => (
                <option key={a.session} value={a.session}>
                  {a.doc.name}
                </option>
              ))}
            </select>
            <Select
              label={t('Input', '입력')}
              list={inputs}
              v={request.type}
              on={(type) => change({ type, stage: 'Final' })}
            />
            {request.type === 'Pattern' ? (
              <>
                <Select
                  label={t('Pattern', '패턴')}
                  list={patterns}
                  v={request.pattern}
                  on={(pattern) => change({ pattern })}
                />
                <button onClick={() => void newPattern(request.pattern).catch(() => fail('file'))}>
                  {t('Open as new document', '새 문서로 열기')}
                </button>
              </>
            ) : request.type === 'External' ? (
              <input
                type="file"
                aria-label={t('Reference', '참고 이미지')}
                accept="image/*"
                onChange={(e) => change({ file: e.target.files?.[0] })}
              />
            ) : (
              <>
                {['Layer', 'Mask'].includes(request.type) && (
                  <select
                    aria-label={t('Layer', '레이어')}
                    value={request.layer || d.activeLayerId}
                    onChange={(e) => change({ layer: e.target.value })}
                  >
                    {d.layers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                )}
                {['Composite', 'Selection'].includes(request.type) && (
                  <>
                    <Select
                      label={t('Stage', '처리 단계')}
                      list={scenes}
                      v={request.stage}
                      on={(stage) => change({ stage, stop: '' })}
                    />
                    {request.stage !== 'Final' && request.stage !== 'Source' && (
                      <select
                        aria-label={t('Adjustment', '조정')}
                        value={request.stop}
                        onChange={(e) => change({ stop: e.target.value })}
                      >
                        <option value="">{t('Last matching layer', '마지막 해당 레이어')}</option>
                        {d.layers
                          .filter(
                            (a) =>
                              a.visible &&
                              a.type === 'adjustment' &&
                              (!request.stage.endsWith('Grade') || a.adjustment.kind === 'grade') &&
                              (!request.stage.endsWith('LUT') || a.adjustment.kind === 'lut'),
                          )
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                      </select>
                    )}
                  </>
                )}
              </>
            )}
            {r && (
              <small>
                {r.source.width} × {r.source.height} · {r.source.pipelineStage}
                <br />
                sRGB D65 · Full · RGBA8
                <br />
                {t('Document tag', '문서 태그')} · {r.source.profile ?? '—'}
              </small>
            )}
            <details open>
              <summary>{t('Region of interest', '분석 영역')}</summary>
              <Select
                label={t('Shape', '모양')}
                list={['Full', 'Rectangle', 'Ellipse', 'Polygon', 'Profile']}
                v={region.shape}
                on={(shape) => roi({ shape })}
              />
              {['Rectangle', 'Ellipse'].includes(region.shape) &&
                (['x', 'y', 'w', 'h'] as const).map((k) => (
                  <Num key={k} label={k.toUpperCase()} v={region[k]} on={(a) => roi({ [k]: a })} />
                ))}
              {region.shape === 'Polygon' && (
                <button onClick={() => roi({ points: [] })}>
                  {t('Click vertices · reset', '꼭짓점 클릭 · 초기화')} ({region.points.length})
                </button>
              )}
              {region.shape === 'Profile' && <Num label="Y" v={region.y} on={(y) => roi({ y })} />}
            </details>
            <details open>
              <summary>
                {t('Before and after', '보정 전후')} · {shots.length}/8
              </summary>
              {refA && (
                <>
                  <Select label={t('Compare', '비교')} v={mode} list={modes} on={compare} />
                  <button onClick={() => reference(undefined)}>{t('Clear A', 'A 해제')}</button>
                </>
              )}
              {shots.map((s, i) => (
                <div key={i} className="ss-shot">
                  <input
                    aria-label={t('Snapshot name', '스냅샷 이름')}
                    maxLength={100}
                    value={s.name}
                    onChange={(e) =>
                      album(shots.map((b, j) => (j === i ? { ...b, name: e.target.value } : b)))
                    }
                  />
                  <small>
                    {s.a.result.source.pipelineStage} ·{' '}
                    {new Date(s.a.result.timestamp).toLocaleTimeString()}
                  </small>
                  <button aria-pressed={s.a === refA} onClick={() => reference(s.a)}>
                    A
                  </button>
                  <button
                    onClick={() => {
                      cancel()
                      freeze(true)
                      result(s.a)
                      settings(s.a.result.options)
                      visual(s.v)
                      key('')
                      select(undefined)
                    }}
                  >
                    B
                  </button>
                  <button onClick={() => report(s.a, s.v, 'JSON', title, s.name)}>JSON</button>
                  <button
                    onClick={() => {
                      if (refA === s.a) reference(undefined)
                      album(shots.filter((_, j) => j !== i))
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </details>
            <details open>
              <summary>{t('Scope to selection', '선택 영역으로 변환')}</summary>
              <small>
                {range && v.overlay === 'Range'
                  ? range.plot +
                    ' · ' +
                    range.channel +
                    ' ' +
                    [range.x, range.x2, range.y, range.y2].map((x) => fmt(x)).join(' / ')
                  : t(
                      'Drag a plot or choose a warning.',
                      '그래프를 드래그하거나 경고를 선택하세요.',
                    )}
              </small>
              <Select
                label={t('Action', '동작')}
                list={['replace', 'add', 'subtract', 'intersect', 'mask', 'save']}
                v={how}
                on={action}
              />
              <Num
                label={t('Expand ±', '확장 ±')}
                min={-64}
                max={64}
                step={1}
                v={mask.grow}
                on={(grow) => edit({ ...mask, grow })}
              />
              <Num
                label={t('Smooth', '매끄럽게')}
                max={64}
                step={1}
                v={mask.smooth}
                on={(smooth) => edit({ ...mask, smooth })}
              />
              <Num
                label={t('Feather', '페더')}
                max={64}
                step={1}
                v={mask.feather}
                on={(feather) => edit({ ...mask, feather })}
              />
              <Flag
                label={t('Invert', '반전')}
                v={mask.inverse}
                on={(inverse) => edit({ ...mask, inverse })}
              />
              <Flag
                label={t('Luminosity mask', '광도 마스크')}
                v={mask.luma}
                on={(luma) => edit({ ...mask, luma })}
              />
              <button
                className="ss-primary"
                disabled={
                  !live ||
                  (!mask.luma && v.overlay === 'None' && region.shape === 'Full') ||
                  (v.overlay === 'Range' && !range) ||
                  (how === 'mask' && !accessMask(tab).create)
                }
                onClick={apply}
              >
                {t('Apply to document', '문서에 적용')}
              </button>
            </details>
            <details>
              <summary>{t('Layout', '배치')}</summary>
              <Select
                label={t('Dock', '도킹')}
                v={l.dock}
                list={['Bottom', 'Right', 'Top']}
                on={(dock) => layout({ dock })}
              />
              <Num
                label={t('Size %', '크기 %')}
                min={25}
                max={75}
                step={1}
                v={l.size}
                on={(size) => layout({ size })}
              />
              <Num
                label="↔ %"
                min={20}
                max={80}
                step={1}
                v={l.split}
                on={(split) => layout({ split })}
              />
              <Num
                label="↕ %"
                min={20}
                max={80}
                step={1}
                v={l.rows}
                on={(rows) => layout({ rows })}
              />
              <button
                disabled={l.plots.length >= 6}
                onClick={() => layout({ plots: [...l.plots, 'Waveform'] })}
              >
                + {tr('Waveform')}
              </button>
            </details>
          </aside>
        )}
        <section className="ss-stage">
          <div className="ss-tools">
            <Select
              hide
              label={t('Overlay', '오버레이')}
              v={v.overlay}
              list={overlays}
              on={(overlay) => view({ overlay })}
            />
            <span>
              {r?.options.basis} · {r?.options.matrix} · {r?.options.unit}
            </span>
            <div className="ss-space" />
            <button onClick={() => scale(Math.max(0.25, zoom / 1.5))}>−</button>
            <button onClick={() => scale(1)}>{Math.round(100 * zoom)}%</button>
            <button onClick={() => scale(Math.min(8, zoom * 1.5))}>+</button>
            <button aria-label={t('Full preview', '미리보기 확대')} onClick={() => focus(true)}>
              <Maximize2 size={14} />
            </button>
            <button
              aria-label={t('Refresh', '새로 고침')}
              onClick={() => {
                freeze(false)
                refresh(tick + 1)
              }}
            >
              <RefreshCw size={14} />
            </button>
            {(busy || loading) && <button onClick={cancel}>{t('Cancel', '취소')}</button>}
          </div>
          {a && r ? (
            <div className="ss-center" style={side}>
              <div
                className={full ? 'ss-focus ss-monitor' : 'ss-monitor'}
                style={{ order: l.dock === 'Top' ? 2 : 0 }}
              >
                {full && <button onClick={() => focus(false)}>× {t('Return', '돌아가기')}</button>}
                <Monitor
                  a={a}
                  v={v}
                  range={range}
                  points={points.points}
                  pick={pick}
                  zoom={zoom}
                  reference={refA}
                  mode={mode}
                />
                {v.overlay === 'False' && (
                  <div className="ss-legend">
                    {v.bands.map((b, i) => (
                      <button
                        key={i}
                        title={b.description || b.name}
                        onClick={() => view({ overlay: 'Zone', zone: i })}
                      >
                        <i style={{ background: b.color }} />
                        {b.name} · {fmt(100 * b.end)}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Panels
                r={r}
                v={v}
                cursor={page === 'Inspect' || points.index >= 0 ? cursor : undefined}
                range={range}
                layout={layout}
                reference={match ? refA?.result : undefined}
                on={(q) => {
                  select(q)
                  view({ overlay: 'Range' })
                }}
              />
            </div>
          ) : (
            <div className="ss-empty">{busy ? t('Sampling…', '분석 중…') : message}</div>
          )}
        </section>
        {l.right && (
          <aside>
            <nav>
              {['Settings', 'Warnings', 'Inspect', 'Channels', 'Report', 'Library'].map((p) => (
                <button key={p} aria-pressed={page === p} onClick={() => go(p)}>
                  {tr(p)}
                </button>
              ))}
            </nav>
            {page === 'Settings' && <Settings {...{ o, v, set, view }} />}
            {page === 'Warnings' && <Warnings {...{ o, v, set, view }} />}
            {page === 'Channels' && a && <Stats a={a} refA={refA} />}
            {page === 'Inspect' && a && (
              <Inspector a={a} refA={refA} p={point} pin={points} change={pin} allow={live} />
            )}
            {page === 'Report' && (
              <>
                <b>{files}</b>
                <Select label={t('Template', '템플릿')} list={templates} v={title} on={template} />
                <textarea
                  aria-label={t('Notes', '메모')}
                  value={note}
                  maxLength={2048}
                  onChange={(e) => memo(e.target.value)}
                />
                {types.map((type) => (
                  <button
                    key={type}
                    disabled={!a || busy}
                    onClick={() => a && report(a, v, type, title, note, refA)}
                  >
                    {type}
                  </button>
                ))}
                <small>
                  {t(
                    'PNG and SVG include the preview. SVG embeds a raster chart.',
                    'PNG와 SVG에 미리보기가 포함됩니다. SVG에는 래스터 그래프가 들어갑니다.',
                  )}
                </small>
              </>
            )}
            {page === 'Library' && (
              <>
                <input
                  aria-label={t('Preset name', '프리셋 이름')}
                  value={name}
                  maxLength={100}
                  onChange={(e) => rename(e.target.value)}
                />
                <button disabled={presets.length >= 64} onClick={() => items([...presets, user])}>
                  {t('Save settings', '설정 저장')}
                </button>
                {presets.map((p, i) => (
                  <div key={i}>
                    <button onClick={() => restore(p)}>{p.name}</button>
                    <button onClick={() => items(presets.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}
                <button onClick={() => restore(initial)}>
                  {t('Reset settings', '설정 초기화')}
                </button>
                {formats.map((format) => (
                  <button
                    key={format}
                    onClick={() =>
                      download(
                        'BARA.' + format,
                        JSON.stringify(
                          archive.parse({
                            format,
                            version: 1,
                            item: user,
                            items: presets,
                            layout: l,
                          }),
                        ),
                      )
                    }
                  >
                    .{format}
                  </button>
                ))}
                <input
                  aria-label={t('Import settings', '설정 가져오기')}
                  type="file"
                  accept=".bscope,.bscopepack,.bscopelayout"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) void load(f)
                    e.target.value = ''
                  }}
                />
              </>
            )}
          </aside>
        )}
      </main>
      <footer role="status">
        <b>
          {error
            ? '⚠ ' + message
            : frozen
              ? t('❚❚ Frozen', '❚❚ 고정')
              : busy
                ? '◌ ' + Math.round(progress * 100) + '%'
                : stale
                  ? t('Refresh required', '갱신 필요')
                  : t('● Live', '● 실시간')}
        </b>
        {r && (
          <>
            <span>
              {r.source.name} · {r.analysisWidth} × {r.analysisHeight} ·{' '}
              {r.validSampleCount.toLocaleString()} px
            </span>
            <span>
              {r.gpuPixels ? 'WebGPU + CPU' : 'CPU'} · {fmt(r.elapsedTime, 0)} ms
            </span>
            <div className="ss-space" />
            {r.warnings.map((x) => (
              <strong key={x}>
                ⚠ {tr(x)} {x === 'Clipping' ? r.flags.Clipping : x === 'Gamut' ? r.flags.Gamut : ''}
              </strong>
            ))}
          </>
        )}
      </footer>
    </dialog>
  )
}
