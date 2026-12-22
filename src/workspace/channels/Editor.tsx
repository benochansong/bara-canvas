import { useMemo, useState, useRef } from 'react'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import {
  active,
  layer,
  commit,
  existing,
  resolve,
  setMask,
  key,
  localSelection,
  write,
  writable,
  raw,
  output,
} from '../../services/channels'
import {
  solid,
  change,
  add,
  unique,
  semantics,
  colors,
  type Color,
} from '../../engines/channels/model'
import { mask, gray, replace, display, initial } from '../../engines/channels/pixels'
import { invert, modes, type Mask } from '../../engines/selection/mask'
import { ink, tools, tone, type Point } from '../../engines/channels/edit'
import { job } from '../../engines/channels/jobs'
import { useCh, useTask, useLang, close, Num, Toggle, Select, Picture, choose, open } from './ui'
import { Calculations } from './Calculations'
import { Lab } from './Lab'
export function ChannelDialogs() {
  const s = useCh(),
    t = useWorkspace(current)
  if (!t || s.session !== t.session || !s.sheet) return null
  switch (s.sheet) {
    case 'chEdit':
    case 'chMask':
      return <Options tab={t} bridge={s.sheet === 'chMask'} />
    case 'chPaint':
      return <Editor tab={t} />
    case 'chCalc':
    case 'chApply':
      return <Calculations tab={t} applyImage={s.sheet === 'chApply'} />
    default:
      return <Lab tab={t} mode={s.sheet} />
  }
}
export function picked(t: Tab, selected: string, source: string) {
  const p = active(t.doc).items.find((a) => a.id === selected)
  if (p) return p.pixels
  if (!['rgb', ...colors].includes(selected)) throw Error('chMissing')
  return mask(resolve(t.doc, source), selected === 'rgb' ? 'gray' : (selected as Color))
}
function Options({ tab: t, bridge }: { tab: Tab; bridge: boolean }) {
  const l = useLang(),
    tr = useText(),
    s = useCh(),
    d = t.doc,
    c = active(d),
    a = c.items.find((v) => v.id === s.edit),
    row = layer(d)
  const [name, rename] = useState(a?.name ?? unique(c.items)),
    [input, pick] = useState('black'),
    [effective, fx] = useState(true)
  const [color, tint] = useState(a?.color ?? '#ff0000'),
    [opacity, fade] = useState(a?.opacity ?? 0.5),
    [masked, hide] = useState(a?.masked ?? true),
    [semantic, assign] = useState(a?.semantic ?? 'custom'),
    [data, texture] = useState(a?.kind === 'textureData')
  const [filter, stack] = useState(false),
    [negative, flip] = useState(false),
    [mode, combine] = useState<(typeof modes)[number] | 'multiply'>('replace')
  const task = useTask(t)
  const sources = [
    'black',
    'white',
    'gray',
    'picked',
    ...(d.marquee?.active ? ['selection'] : []),
    ...(row ? ['a'] : []),
    ...(row?.pasteMask ? ['mask'] : []),
    ...(row?.vectorMask ? ['vector'] : []),
    ...(row?.pasteMask && row.vectorMask ? ['dual'] : []),
    ...(row?.filterStack?.mask || row?.filterStack?.vector ? ['filters'] : []),
    ...(row?.filterStack?.mask ? ['filterRaster'] : []),
    ...(row?.filterStack?.filters.filter((f) => f.mask).map((f) => f.id) ?? []),
  ]
  function source() {
    if (input === 'selection') return d.marquee!.active!
    if (input === 'a') return mask(resolve(d, 'layer:' + row!.id), 'a')
    if (input === 'picked' || bridge) return picked(t, s.selected, s.source)
    if (['black', 'white', 'gray'].includes(input))
      return solid(d, input === 'white' ? 255 : input === 'gray' ? 128 : 0)
    return existing(d, row!, input, effective)
  }
  const old = filter ? row?.filterStack?.mask : row?.pasteMask
  async function apply() {
    if (bridge && row) {
      if (
        old &&
        mode === 'replace' &&
        !confirm(l('Replace existing mask?', '기존 마스크를 교체할까요?'))
      )
        return
      const p = source()
      setMask(t, row, negative ? invert(p) : p, filter, mode)
    } else {
      const patch = {
        name,
        color,
        opacity,
        masked,
        semantic,
        kind: data ? ('textureData' as const) : ('alpha' as const),
      }
      const next = a
        ? change(c, a.id, patch)
        : add(c, source(), name, { color, opacity, masked, semantic, kind: patch.kind })
      commit(t, next)
      choose(t, { selected: a?.id ?? next.items.at(-1)!.id, solo: false })
    }
    close()
  }
  return (
    <Dialog
      className="ch ch-dialog ch-small"
      title={
        bridge ? tr.chMask : a ? l('Channel Options', '채널 옵션') : l('New Channel', '새 채널')
      }
      dismiss={close}
    >
      <section>
        {bridge ? (
          <>
            <h3>{row?.name}</h3>
            <Toggle
              title={l('Smart Filter mask', '스마트 필터 마스크')}
              value={filter}
              on={stack}
            />
            {filter && !row?.filterStack && (
              <p>{l('Add a filter first', '먼저 필터를 추가하세요')}</p>
            )}
            <Toggle title={l('Invert', '반전')} value={negative} on={flip} />
            {old && (
              <Select
                title={l('Existing mask', '기존 마스크')}
                value={mode}
                items={[...modes, 'multiply']}
                on={combine}
              />
            )}
          </>
        ) : (
          <>
            <label>
              {l('Name', '이름')}
              <input value={name} maxLength={90} onChange={(e) => rename(e.target.value)} />
            </label>
            {!a && (
              <>
                <label>
                  {l('Initial value', '초기값')}
                  <select value={input} onChange={(e) => pick(e.target.value)}>
                    {sources.map((k) => (
                      <option key={k} value={k}>
                        {k === 'picked'
                          ? l('Selected channel', '선택한 채널')
                          : k === 'black'
                            ? l('Black', '검정')
                            : k === 'white'
                              ? l('White', '흰색')
                              : k === 'gray'
                                ? '50%'
                                : k === 'a'
                                  ? l('Layer transparency', '레이어 투명도')
                                  : row?.filterStack?.filters.some((f) => f.id === k)
                                    ? tr.sfmask +
                                      ' · ' +
                                      (1 + row.filterStack.filters.findIndex((f) => f.id === k))
                                    : l(k)}
                      </option>
                    ))}
                  </select>
                </label>
                <Toggle title={l('Effective mask', '유효 마스크')} value={effective} on={fx} />
              </>
            )}
            <label>
              {l('Overlay', '오버레이')}
              <input type="color" value={color} onChange={(e) => tint(e.target.value)} />
            </label>
            <Num
              label={l('Opacity %', '불투명도 %')}
              n={Math.round(opacity * 100)}
              on={(n) => fade(n / 100)}
              max={100}
              range
            />
            <Toggle title={l('Show masked areas', '가려진 영역 표시')} value={masked} on={hide} />
            <Toggle title={l('textureData')} value={data} on={texture} />
            <Select
              title={l('Semantic', '데이터 의미')}
              value={semantic}
              items={semantics}
              on={assign}
            />
            <p>
              {d.width} × {d.height} · 8 bit · {l('Independent grayscale', '독립 회색조')}
            </p>
          </>
        )}
        <p role="alert">{task.error}</p>
      </section>
      <footer>
        <button onClick={close}>{tr.cancel}</button>
        <button
          className="ch-primary"
          disabled={
            task.busy ||
            (!bridge && !name.trim()) ||
            (bridge && (!row || (filter && !row.filterStack)))
          }
          onClick={() => task.run(apply)}
        >
          {tr.ajApply}
        </button>
      </footer>
    </Dialog>
  )
}
function Editor({ tab: t }: { tab: Tab }) {
  const s = useCh(),
    tr = useText(),
    l = useLang(),
    task = useTask(t),
    d = t.doc,
    c = active(d),
    a = c.items.find((v) => v.id === s.selected),
    row = layer(d)
  const [brush, modify] = useState(ink),
    [bands, select] = useState(['r', 'g', 'b'].includes(s.selected) ? s.selected : 'rgb'),
    [zoom, magnify] = useState(0)
  const [black, lo] = useState(0),
    [white, hi] = useState(255),
    [gamma, power] = useState(1),
    [mid, curve] = useState(128)
  const points = useRef<Point[]>([]),
    [line, trace] = useState(''),
    [cursor, move] = useState<Point>()
  const rgb = ['rgb', 'r', 'g', 'b'].includes(s.selected)
  const direct = rgb && (s.source === 'merged' || s.source === 'layer:' + row?.id)
  const input = useMemo(() => {
    if (!direct || !row || !writable(d, row)) return
    try {
      return raw(d, row)
    } catch {
      return undefined
    }
  }, [d, row, direct])
  const available = a ? !a.locked : !!input
  const preview = useMemo(
    () =>
      a
        ? gray(a.pixels)
        : input
          ? display(input, undefined, { show: bands, color: false, invert: false })
          : undefined,
    [a, input, bands],
  )
  const target = a?.name ?? (direct ? row?.name : l('Read only', '읽기 전용'))
  async function edit(mode: 'stroke' | 'fill' | 'tone' | 'invert', path: Point[] = []) {
    await task.run(async (signal, guard) => {
      if (!available) throw Error('protectedLayer')
      const sel = a ? d.marquee?.active : localSelection(t, row!)
      async function run(m: Mask) {
        if (mode === 'stroke') {
          const { result, shared } = await job(
            key(t, s.selected),
            'paint',
            [m, path, brush, sel],
            signal,
          )
          for (const k of shared) result.tiles[k] = m.tiles[k]!
          return result
        }
        const result =
          mode === 'fill'
            ? solid(m, brush.value)
            : mode === 'tone'
              ? tone(m, black, white, gamma, mid)
              : invert(m)
        if (!sel) return result
        return job(
          key(t, s.selected),
          'calculate',
          [m, result, { width: m.width, height: m.height }, { ...initial, mode: 'normal' }, sel],
          signal,
        )
      }
      if (a) {
        const pixels = await run(a.pixels)
        guard()
        commit(t, change(c, a.id, { pixels }), 'chPaint')
      } else if (input && row) {
        const parts: Partial<Record<Color, Mask>> = {}
        for (const k of colors) if (bands.includes(k)) parts[k] = await run(mask(input, k))
        guard()
        await write(t, row, replace(input, parts), 'chPaint', false, signal)
      }
    })
  }
  function point(e: React.PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - b.x) * preview!.width) / b.width,
      y: ((e.clientY - b.y) * preview!.height) / b.height,
      pressure: e.pointerType === 'pen' && e.pressure ? e.pressure : 1,
    }
  }
  return (
    <Dialog
      className="ch ch-dialog"
      title={
        tr.chPaint +
        ' · ' +
        target +
        ' · ' +
        (a ? l(a.kind) : rgb ? bands.toUpperCase() : l('Read only', '읽기 전용'))
      }
      dismiss={task.dismiss}
    >
      <div className="ch-columns ch-two" inert={task.busy}>
        <div className="ch-center">
          <div className="ch-row">
            {[0, 0.125, 0.25, 0.5, 1, 2, 4, 8, 16].map((z) => (
              <button key={z} aria-pressed={zoom === z} onClick={() => magnify(z)}>
                {z ? z * 100 + '%' : tr.fit}
              </button>
            ))}
          </div>
          {preview ? (
            <div className="ch-scroll">
              <div
                className="ch-paper"
                style={{
                  width: zoom
                    ? preview.width * zoom
                    : 'min(100%, ' + (preview.width / preview.height) * 71 + 'vh)',
                  aspectRatio: preview.width / preview.height,
                }}
                onPointerDown={(e) => {
                  if (e.button || !available) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  points.current = [point(e)]
                  trace('')
                }}
                onPointerMove={(e) => {
                  const p = point(e)
                  move(p)
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                  points.current.push(p)
                  trace(points.current.map((v) => v.x + ',' + v.y).join(' '))
                }}
                onPointerUp={(e) => {
                  if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                  const path = points.current
                  points.current = []
                  trace('')
                  void edit('stroke', path)
                }}
                onPointerLeave={() => move(undefined)}
                onPointerCancel={() => {
                  points.current = []
                  trace('')
                }}
              >
                <Picture image={preview} />
                <svg viewBox={'0 0 ' + preview.width + ' ' + preview.height}>
                  {line && (
                    <polyline
                      points={line}
                      opacity=".48"
                      fill="none"
                      stroke={'rgb(' + [brush.value, brush.value, brush.value].join(',') + ')'}
                      strokeLinecap="round"
                      strokeWidth={brush.size}
                    />
                  )}
                  {cursor && (
                    <circle
                      cx={cursor.x}
                      cy={cursor.y}
                      r={brush.size / 2}
                      fill="none"
                      stroke="#5de2ff"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>
              </div>
            </div>
          ) : (
            <p>
              {l(
                'Select an editable image layer or create a copy.',
                '편집 가능한 이미지 레이어를 선택하거나 복사본을 만드세요.',
              )}
            </p>
          )}
        </div>
        <aside>
          {input && (
            <>
              <p>
                {l('Raw layer pixels · preserve transparency', '원본 레이어 픽셀 · 투명도 유지')}
              </p>
              <div className="ch-row">
                {['r', 'g', 'b'].map((k) => (
                  <button
                    key={k}
                    aria-pressed={bands.includes(k)}
                    disabled={bands === k}
                    onClick={() => select(bands.includes(k) ? bands.replace(k, '') : bands + k)}
                  >
                    {l(k)}
                  </button>
                ))}
              </div>
            </>
          )}
          {!available ? (
            <button
              onClick={() =>
                task.run(async (signal) => {
                  if (!rgb && !a && s.selected !== 'a') throw Error('chMissing')
                  if (a || s.selected === 'a' || s.source.startsWith('asset:')) {
                    const next = add(c, picked(t, s.selected, s.source), a?.name ?? l(s.selected), {
                      kind: a?.kind ?? (s.source.startsWith('asset:') ? 'textureData' : 'alpha'),
                      semantic: a?.semantic ?? 'custom',
                    })
                    commit(t, next)
                    const id = next.items.at(-1)!.id
                    choose(t, { selected: id, show: id, solo: true, overlay: false })
                  } else {
                    await output(
                      t,
                      [{ name: 'RGB', pixels: resolve(d, s.source) }],
                      'layer',
                      'chMerge',
                      signal,
                    )
                    choose(t, { source: 'merged', show: s.selected, solo: s.selected !== 'rgb' })
                  }
                  open(t, 'chPaint')
                })
              }
            >
              {l('Create editable copy', '편집용 복사본 만들기')}
            </button>
          ) : (
            <>
              <Select
                title={l('Tool', '도구')}
                items={tools}
                value={brush.tool}
                on={(tool) => modify({ ...brush, tool })}
              />
              {(['value', 'size', 'flow', 'opacity', 'hardness'] as const).map((k, i) => (
                <Num
                  key={k}
                  label={
                    [
                      l('Gray value', '회색 값'),
                      l('Size', '크기'),
                      l('Flow', '흐름'),
                      l('opacity'),
                      l('Hardness', '경도'),
                    ][i]!
                  }
                  n={brush[k]}
                  on={(v) => modify({ ...brush, [k]: v })}
                  min={i === 1 ? 1 : 0}
                  max={[255, 512, 1, 1, 100][i]}
                  step={i === 2 || i === 3 ? 0.01 : 1}
                  range
                />
              ))}
              {brush.tool === 'clone' &&
                (['dx', 'dy'] as const).map((k) => (
                  <Num
                    key={k}
                    label={k}
                    n={brush[k]}
                    min={-8192}
                    max={8192}
                    on={(v) => modify({ ...brush, [k]: v })}
                  />
                ))}
              <Toggle
                title={l('Pressure', '필압')}
                value={brush.pressure}
                on={(pressure) => modify({ ...brush, pressure })}
              />
              <Toggle
                title={l('Dual tip', '듀얼 팁')}
                value={brush.dual}
                on={(dual) => modify({ ...brush, dual })}
              />
              <div className="ch-row">
                <button onClick={() => edit('fill')}>{l('fill')}</button>
                <button onClick={() => edit('invert')}>{l('Invert', '반전')}</button>
              </div>
              <h4>{l('levels')}</h4>
              <Num label={l('Black', '검정')} n={black} on={lo} max={white - 1} />
              <Num label={l('White', '흰색')} n={white} on={hi} min={black + 1} />
              <Num label={l('Gamma', '감마')} n={gamma} on={power} min={0.1} max={10} step={0.1} />
              <Num label={l('Curve midpoint', '커브 중간점')} n={mid} on={curve} range />
              <button onClick={() => edit('tone')}>{tr.ajApply}</button>
              <p>
                {l(
                  'Each stroke or command updates the document.',
                  '획 또는 명령마다 문서에 반영됩니다.',
                )}
              </p>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span role="alert">{task.error}</span>
        {task.busy ? (
          <button onClick={task.cancel}>{tr.cancel}</button>
        ) : (
          <>
            <button onClick={() => useWorkspace.getState().history('undo')}>{tr.undo}</button>
            <button onClick={() => useWorkspace.getState().history('redo')}>{tr.redo}</button>
            <button className="ch-primary" onClick={close}>
              {tr.close}
            </button>
          </>
        )}
      </footer>
    </Dialog>
  )
}
