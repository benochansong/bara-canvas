import { useEffect, useMemo, useState } from 'react'
import { Eye, EyeOff, Lock, Unlock, Plus, Trash2, Copy, ArrowUp, ArrowDown } from 'lucide-react'
import { useText } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { layer, active, commit, resolve, thumb, key, output } from '../../services/channels'
import { add, change, colors, referenced, solid, type Color } from '../../engines/channels/model'
import { invert, modes, type Mode } from '../../engines/selection/mask'
import { display, mask, type Input, type histogram } from '../../engines/channels/pixels'
import { job } from '../../engines/channels/jobs'
import { apply } from '../../services/selection'
import { showPanel } from '../layout/store'
import {
  useLang,
  useCh,
  choose,
  set,
  safe,
  Picture,
  Select,
  Toggle,
  Source,
  open,
  fresh,
  download,
  useTask,
} from './ui'
import { stem } from '../../engines/channels/packing'
import type { Size } from '../../core/types/geometry'
import type { View } from '../../engines/render/coordinates'
import { origin } from '../../engines/render/coordinates'
import './style.css'

// Share the current source between the inspector and viewport without retaining past documents.
const sources = new WeakMap<Tab['doc'], { ref: string; input: Input }>()
const histograms = new WeakMap<Input, Map<string, ReturnType<typeof histogram>>>()
const iconsByPlane = new WeakMap<
  NonNullable<Tab['doc']['channels']>['items'][number]['pixels'],
  ReturnType<typeof thumb>
>()
function useInput(t: Tab) {
  const s = useCh(),
    d = t.doc,
    c = active(d),
    a = c.items.find((x) => x.id === s.selected)
  const valid = s.session === t.session
  const source = valid ? s.source : 'merged'
  const ref =
    source.startsWith('asset:') || source.startsWith('layer:') || source === 'merged'
      ? source
      : 'merged'
  const p = useMemo(() => {
    try {
      const stored = sources.get(d)
      if (stored?.ref === ref) return stored.input
      const input = resolve(d, ref)
      sources.set(d, { ref, input })
      return input
    } catch {
      return undefined
    }
  }, [d, ref])
  const part = (
    valid && (['rgb', ...colors] as string[]).includes(s.selected) ? s.selected : 'rgb'
  ) as Color | 'rgb'
  return {
    s,
    d,
    c,
    a,
    ref,
    p,
    part,
    selected: a?.id ?? part,
    get: () => a?.pixels ?? (p && mask(p, part === 'rgb' ? 'gray' : part)),
  }
}
function Histogram({
  input,
  part,
  data,
  id,
}: {
  input: Input
  part: Color | 'rgb' | 'gray'
  data: boolean
  id: string
}) {
  const cacheKey = part + '/' + data
  const [result, update] = useState(() => histograms.get(input)?.get(cacheKey)),
    [bin, hover] = useState(0),
    [overlay, toggle] = useState(false)
  const t = useText(),
    l = useLang()
  useEffect(() => {
    if (histograms.get(input)?.has(cacheKey)) return
    const c = new AbortController()
    const timer = setTimeout(
      () =>
        job(id, 'histogram', [input, part, data], c.signal)
          .then((v) => {
            if (!c.signal.aborted) {
              const cache = histograms.get(input) ?? new Map()
              cache.set(cacheKey, v)
              histograms.set(input, cache)
              update(v)
            }
          })
          .catch(() => {}),
      100,
    )
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [input, part, data, id, cacheKey])
  if (!result) return <p>{l('Computing…', '계산 중…')}</p>
  const { bins, rgb, count, stats } = result
  return (
    <section>
      <h4>
        {l('histogram')} · {l('Full', '전체')} · {count.toLocaleString()}
      </h4>
      {part === 'rgb' && (
        <Toggle title={l('RGB overlay', 'RGB 중첩')} value={overlay} on={toggle} />
      )}
      <svg
        viewBox="0 0 256 74"
        className="ch-hist"
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect()
          hover(Math.max(0, Math.min(255, Math.floor(((e.clientX - b.left) * 256) / b.width))))
        }}
      >
        {(overlay && part === 'rgb' ? rgb : [bins]).map((v, k) => {
          const peak = Math.max(...v, 1)
          return (
            <path
              key={k}
              fill={overlay && part === 'rgb' ? ['#fc7c88', '#71edad', '#6ebcff'][k] : '#77cce8'}
              opacity=".75"
              d={
                'M0 74 ' +
                Array.from(v, (n, i) => 'L' + i + ' ' + (73 - 72 * Math.sqrt(n / peak))).join(' ') +
                'L255 74Z'
              }
            />
          )
        })}
        <path stroke="white" d={'M' + bin + ' 0v74'} />
      </svg>
      <p>
        {bin} · {+bins[bin]!.toFixed(2)} px
      </p>
      <div className="ch-stats">
        {Object.entries(stats).map(([k, v]) => (
          <span key={k}>
            {t[k as keyof typeof t] ?? k} <b>{v}</b>
          </span>
        ))}
      </div>
    </section>
  )
}
export function ChannelPanel({ tab: t, properties = false }: { tab: Tab; properties?: boolean }) {
  const { s, d, c, a, ref, p, part, selected, get } = useInput(t)
  const tr = useText(),
    l = useLang(),
    task = useTask(t)
  const [mode, combine] = useState<Mode>('replace')
  const [holding, hold] = useState(false)
  const thumbs = useMemo(
    () => (p ? (['rgb', ...colors] as const).map((v) => thumb(p, v)) : []),
    [p],
  )
  const icons = useMemo(
    () =>
      c.items.map(({ pixels }) => {
        const icon = iconsByPlane.get(pixels) ?? thumb(pixels, 'gray')
        iconsByPlane.set(pixels, icon)
        return icon
      }),
    [c.items],
  )
  useEffect(() => {
    const id = t.session
    if (useCh.getState().session !== id) set({ ...fresh, session: id })
    return () => {
      if (useCh.getState().session === id && (properties || !useCh.getState().properties))
        set({ solo: false, properties: false })
    }
  }, [t.session, properties])
  useEffect(() => {
    if (s.session !== t.session || s.sheet) return
    if (
      s.selected !== selected ||
      !p ||
      (s.show.length > 3 && !c.items.some((a) => a.id === s.show))
    ) {
      if (s.solo || s.source !== 'merged' || s.selected !== selected || s.show !== 'rgb')
        set({ ...fresh, properties })
    }
  }, [s, t.session, selected, p, c.items, properties])
  const select = (id: string) =>
    choose(t, {
      selected: id,
      show: id === 'rgb' ? 'rgb' : id,
      solo: id !== 'rgb' || ref !== 'merged',
      overlay: false,
      invert: false,
    })
  const push = (next: typeof c) => {
    commit(t, next)
    select(next.items.at(-1)!.id)
  }
  const load = (reverse = false) =>
    safe(() => {
      const m = get()
      if (m) apply(t, reverse ? invert(m) : m, mode)
    })
  const pick = (id: string) => {
    if (id === 'rgb' || id === 'a' || id.length > 1) {
      const hide = s.solo && s.show === id
      choose(t, {
        show: hide ? 'rgb' : id,
        solo: !hide && (id !== 'rgb' || ref !== 'merged'),
        overlay: false,
      })
      return
    }
    const prev = /^[rgb]+$/.test(s.show) ? s.show : ''
    const next = prev.includes(id) ? prev.replace(id, '') : prev + id
    choose(t, { show: next || 'rgb', solo: true, overlay: false })
  }
  const current = a?.pixels ?? p
  return (
    <div className="ch ch-panel">
      {properties ? (
        <button
          onClick={() => {
            set({ properties: false })
            showPanel('channels')
          }}
        >
          ← {tr.channels}
        </button>
      ) : (
        <>
          <div className="ch-row">
            <button onClick={() => open(t, 'chLab')}>{tr.chLab}</button>
            <button onClick={() => open(t, 'chCalc')}>{tr.chCalc}</button>
            <button onClick={() => open(t, 'chApply')}>{tr.chApply}</button>
          </div>
          <Source
            doc={{ ...d, marquee: undefined, channels: { ...c, items: [] } }}
            viewOnly
            value={ref}
            label={l('Source', '원본')}
            on={(source) =>
              choose(t, {
                source,
                selected: 'rgb',
                show: 'rgb',
                solo: source !== 'merged',
                overlay: false,
              })
            }
          />
          <div className="ch-list">
            {['rgb', ...colors, ...c.items.map((v) => v.id)].map((id, i) => {
              const item = c.items[i - 5],
                title = item?.name ?? l(id)
              const visible = s.solo
                ? s.show === id ||
                  (id.length === 1 && s.show.length <= 3 && s.show.includes(id)) ||
                  (s.overlay && i < 4)
                : i < 4
              return (
                <div className="ch-row ch-item" key={id} data-current={id === selected}>
                  <button
                    title={l('Visibility', '표시')}
                    aria-pressed={visible}
                    onClick={() => pick(id)}
                  >
                    {visible ? <Eye /> : <EyeOff />}
                  </button>
                  <button
                    className="ch-name"
                    title={
                      title +
                      ' · Ctrl/⌘ + ' +
                      l('Click to load selection', '클릭으로 선택 영역 불러오기')
                    }
                    onClick={(e) => {
                      if (e.ctrlKey || e.metaKey) {
                        safe(() => {
                          const m =
                            item?.pixels ?? (p && mask(p, id === 'rgb' ? 'gray' : (id as Color)))
                          if (m) apply(t, m, mode)
                        })
                        return
                      }
                      select(id)
                    }}
                    onDoubleClick={() => (item ? open(t, 'chEdit', item.id) : open(t, 'chPaint'))}
                  >
                    <Picture image={item ? icons[i - 5] : thumbs[i]} />
                    <span>
                      {title}
                      <small>
                        {item ? l(item.kind) : id === 'a' ? l('Read only', '읽기 전용') : 'RGB / 8'}
                      </small>
                    </span>
                  </button>
                  {item && (
                    <button
                      title={l('Lock', '잠금')}
                      aria-pressed={item.locked}
                      onClick={() => safe(() => commit(t, change(c, id, { locked: !item.locked })))}
                    >
                      {item.locked ? <Lock /> : <Unlock />}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="ch-row">
            <button title={l('New Channel', '새 채널')} onClick={() => open(t, 'chEdit')}>
              <Plus />
              {l('New', '새로')}
            </button>
            <button
              title={l('Duplicate Channel', '채널 복제')}
              disabled={!current}
              onClick={() =>
                safe(() => {
                  const m = get()
                  if (m)
                    push(
                      add(
                        c,
                        m,
                        a?.name ?? l(part),
                        a
                          ? {
                              color: a.color,
                              opacity: a.opacity,
                              masked: a.masked,
                              kind: a.kind,
                              semantic: a.semantic,
                            }
                          : {},
                      ),
                    )
                })
              }
            >
              <Copy />
            </button>
            {(['up', 'down', 'delete'] as const).map((op, i) => (
              <button
                key={op}
                title={
                  [
                    l('Move up', '위로'),
                    l('Move down', '아래로'),
                    l('Delete Channel', '채널 삭제'),
                  ][i]
                }
                disabled={!a || a.locked}
                onClick={() =>
                  safe(() => {
                    if (!a) return
                    if (
                      op === 'delete' &&
                      referenced(c.lab, a.id) &&
                      !confirm(
                        l(
                          'Texture Lab uses this channel. Replace its inputs with constants?',
                          '텍스처 랩에서 참조 중입니다. 고정값으로 바꾸고 삭제할까요?',
                        ),
                      )
                    )
                      return
                    commit(t, change(c, a.id, op, true))
                    if (op === 'delete') select('rgb')
                  })
                }
              >
                {i === 0 ? <ArrowUp /> : i === 1 ? <ArrowDown /> : <Trash2 />}
              </button>
            ))}
            <button
              onClick={() => {
                choose(t, { properties: true })
                showPanel('properties')
              }}
            >
              {tr.properties}
            </button>
          </div>
        </>
      )}
      <h4>
        {a?.name ?? l(part)} · {current?.width} × {current?.height} · 8 bit
      </h4>
      <p>
        {a
          ? l(a.kind) +
            ' · ' +
            l(a.semantic) +
            ' · 0–255 · ' +
            (a.locked ? l('Locked', '잠김') : tr.chEdit)
          : l('Read only · edit a raster source', '읽기 전용 · 래스터 원본에서 편집')}{' '}
        {c.lab?.slots
          .map((slot, i) => (slot.source === 'alpha:' + a?.id ? colors[i]!.toUpperCase() : ''))
          .join('')}
      </p>
      <div className="ch-row">
        <button onClick={() => choose(t, { solo: !s.solo, show: selected })} aria-pressed={s.solo}>
          {l('Solo', '단독')}
        </button>
        <button onClick={() => choose(t, { ...fresh, properties })}>
          {l('Restore RGB', 'RGB 복원')}
        </button>
        {a && (
          <button
            aria-pressed={s.overlay}
            onClick={() => choose(t, { solo: true, show: a.id, overlay: !s.overlay })}
          >
            {l('overlay')}
          </button>
        )}
        <button
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            hold(s.solo)
            choose(t, { solo: false })
          }}
          onLostPointerCapture={() => choose(t, { solo: holding })}
        >
          {l('Hold RGB', '원본 보기')}
        </button>
      </div>
      <div className="ch-row">
        <Toggle
          title={l('Color', '컬러')}
          value={s.color}
          on={(color) => choose(t, { color, solo: true })}
        />
        <Toggle
          title={l('Invert preview', '미리보기 반전')}
          value={s.invert}
          on={(invert) => choose(t, { invert, solo: true })}
        />
      </div>
      <div className="ch-grid">
        <button disabled={a?.locked} onClick={() => open(t, 'chPaint')}>
          {tr.chPaint}
        </button>
        <button disabled={!a || a.locked} onClick={() => open(t, 'chEdit', a?.id)}>
          {l('Channel Options', '채널 옵션')}
        </button>
        <button
          disabled={!a || a.locked}
          onClick={() => safe(() => a && commit(t, change(c, a.id, { pixels: invert(a.pixels) })))}
        >
          {l('Invert', '반전')}
        </button>
        <button
          disabled={!a || a.locked}
          onClick={() => safe(() => a && commit(t, change(c, a.id, { pixels: solid(d, 0) })))}
        >
          {l('Clear', '지우기')}
        </button>
        <button disabled={!current} onClick={() => safe(() => set({ copy: get() }))}>
          {l('Copy', '복사')}
        </button>
        <button
          disabled={
            !a || a.locked || !s.copy || s.copy.width !== d.width || s.copy.height !== d.height
          }
          onClick={() => safe(() => a && s.copy && commit(t, change(c, a.id, { pixels: s.copy })))}
        >
          {l('Paste', '붙여넣기')}
        </button>
        <button onClick={() => load()}>
          {l('Load Channel as Selection', '채널을 선택 영역으로 불러오기')}
        </button>
        <button onClick={() => load(true)}>{l('Load inverted', '반전 선택')}</button>
        <button
          disabled={!d.marquee?.active}
          onClick={() => safe(() => push(add(c, d.marquee!.active!)))}
        >
          {l('Save Selection as Channel', '선택 영역을 채널로 저장')}
        </button>
        <button disabled={!layer(d)} onClick={() => open(t, 'chMask')}>
          {tr.chMask}
        </button>
        <button onClick={() => open(t, 'chSplit')}>{tr.chSplit}</button>
        <button onClick={() => open(t, 'chMerge')}>{tr.chMerge}</button>
        <button
          onClick={() =>
            safe(() => {
              const pixels = get()
              if (pixels) return output(t, [{ name: a?.name ?? l(part), pixels }], 'layer')
            })
          }
        >
          {l('New gray layer', '새 회색 레이어')}
        </button>
        <button
          disabled={!current || task.busy}
          onClick={() =>
            task.run(async (signal, guard) => {
              const m = get()
              if (!m) return
              const files = await job(
                key(t, selected),
                'splitFiles',
                [[{ name: stem(a?.name ?? l(part)), pixels: m }], false, ''],
                signal,
              )
              guard()
              for (const [name, bytes] of Object.entries(files)) download(bytes, name)
            })
          }
        >
          {l('Export Channel', '채널 내보내기')}
        </button>
      </div>
      {task.busy && <button onClick={task.cancel}>{tr.cancel}</button>}
      {task.error && <p role="alert">{task.error}</p>}
      <Select title={l('Selection mode', '선택 모드')} value={mode} items={modes} on={combine} />
      {current && (
        <Histogram
          key={key(t, selected) + ref}
          input={current}
          part={a ? 'gray' : part}
          data={!!a || ref.startsWith('asset:')}
          id={key(t, selected)}
        />
      )}
    </div>
  )
}
export function ChannelOverlay({ tab, view, area }: { tab: Tab; view: View; area: Size }) {
  const s = useCh()
  if (!s.solo || s.session !== tab.session || tab.solo) return null
  return <Plane tab={tab} view={view} area={area} />
}
function Plane({ tab, view, area }: { tab: Tab; view: View; area: Size }) {
  const { s, d, p } = useInput(tab)
  const a = d.channels?.items.find((v) => v.id === s.show)
  const image = useMemo(() => {
    if (!p || 'tiles' in p || (!a && s.show.length > 3)) return
    const m = a?.pixels
    const base = m && (m.width !== p.width || m.height !== p.height) ? resolve(d, 'merged') : p
    if ('tiles' in base) return
    return display(base, m, {
      ...s,
      overlay: a && s.overlay ? { hex: a.color, opacity: a.opacity, masked: a.masked } : undefined,
    })
  }, [a, s, d, p])
  if (!image) return null
  const o = origin(d, area, view)
  return (
    <div
      className="ch-overlay"
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.button === 0) open(tab, 'chPaint')
      }}
      style={{ left: o.x, top: o.y, width: d.width * view.zoom, height: d.height * view.zoom }}
    >
      <Picture image={image} />
    </div>
  )
}
