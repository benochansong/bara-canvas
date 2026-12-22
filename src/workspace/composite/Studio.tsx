import { useEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import { Source, Num, Toggle, Picture, useLang, useTask, download } from '../channels/ui'
import { View } from '../luma/View'
import { Settings, Choice, views, alignment } from './Controls'
import { Transform, Grid } from './Transform'
import {
  type Input,
  type Draft,
  type Options,
  type View as Mode,
  active,
  base,
  defaults,
  memory,
  reorder,
  replace,
} from '../../engines/composite/model'
import { canvas, estimate, projector, unmap } from '../../engines/composite/geometry'
import { run } from '../../engines/composite/jobs'
import type { register } from '../../engines/composite/alignment'
import type { Result } from '../../engines/composite/render'
import {
  inverse,
  homography,
  rect,
  mapQuad,
  normalized,
  pt,
  type Matrix,
  mul,
  translate,
} from '../../engines/transform/matrix'
import type { Point } from '../../core/types/geometry'
import { solid } from '../../engines/channels/model'
import { mask, resized, fit } from '../../engines/channels/pixels'
import { ink, stroke, type Point as Pen } from '../../engines/channels/edit'
import { job } from '../../engines/channels/jobs'
import { check, MAX_DECODED } from '../../engines/file/project/limits'
import { errorMessage, notice } from '../../services/lifecycle'
import {
  capture,
  files,
  initial,
  read,
  session,
  commitComposite,
  pin,
  type Output,
} from '../../services/composite'
import { key } from '../../services/channels'
import './style.css'
type Action = 'cpStudio' | 'cpAlign' | 'cpBlend'
type Start = { tab: Tab; draft: Draft; action: Action; edit: boolean }
const useStudio = create<{ start?: Start }>(() => ({}))
const close = () => useStudio.setState({ start: undefined })
function open(t: Tab, action: Action) {
  try {
    const old = session(t.doc)
    let draft: Draft | undefined
    if (old)
      try {
        draft = read(t.doc, old)
      } catch {
        notice(errorMessage(Error('cpMissing'), 'chMissing'))
      }
    useStudio.setState({
      start: { tab: t, draft: draft ?? initial(t, action === 'cpAlign'), action, edit: !!draft },
    })
  } catch (e) {
    notice(errorMessage(e, 'chError'))
  }
}
export function compositeMenu(t: Tab | undefined, edit: boolean) {
  const keys: Action[] = edit ? ['cpAlign', 'cpBlend'] : ['cpStudio']
  return keys.map((key, i) => ({
    key,
    divider: !i,
    disabled: !t || !!t.pending || !!t.solo,
    run: () => t && open(t, key),
  }))
}
export function CompositeDialogs() {
  const start = useStudio((s) => s.start),
    now = useWorkspace(current)
  const stale =
    !!start && (!now || now.session !== start.tab.session || now.stateId !== start.tab.stateId)
  useEffect(() => {
    if (stale) close()
  }, [stale])
  if (!start || stale) return null
  return <Studio {...start} />
}
function Thumb({ a }: { a: Input }) {
  const p = useMemo(() => resized(a.image, fit(a.image, 80)), [a.image])
  const alpha = useMemo(() => {
    for (let i = 3; i < a.image.data.length; i += 4) if (a.image.data[i] !== 255) return true
    return false
  }, [a.image])
  const l = useLang()
  return (
    <>
      <Picture image={p} />
      <span>
        {a.s.name}
        <small>
          {a.s.width}×{a.s.height} · {(a.s.width / a.s.height).toFixed(2)} · sRGB
          {alpha ? ' + α' : ''}
        </small>
        <small>
          {(a.image.data.length / 1048576).toFixed(2)} MiB ·{' '}
          {a.s.manual
            ? l('Manual', '수동')
            : a.s.confidence
              ? Math.round(a.s.confidence * 100) + '%'
              : l('Unverified', '미검증')}
        </small>
      </span>
    </>
  )
}
function Studio({ tab: t, draft, action, edit }: Start) {
  const l = useLang(),
    tr = useText(),
    task = useTask(t, close),
    tabs = useWorkspace((s) => s.tabs)
  const [state, update] = useState(draft),
    { items, reference, options: v } = state
  const [selected, select] = useState(items.find((a) => a.s.id !== reference)?.s.id ?? reference)
  const index = Math.max(
      0,
      items.findIndex((a) => a.s.id === selected),
    ),
    a = items[index],
    s = a?.s,
    r = base(state)
  const before = useRef<Draft[]>([]),
    after = useRef<Draft[]>([]),
    drag = useRef(false)
  const [sourceId, doc] = useState(t.doc.id),
    [src, source] = useState('merged')
  const d = tabs.find((x) => x.doc.id === sourceId)?.doc ?? t.doc
  const [mode, view] = useState<Mode>(action === 'cpAlign' ? 'overlay' : 'composite'),
    [opacity, opacitySet] = useState(0.5)
  const [target, dest] = useState<Output>(edit ? 'update' : 'group'),
    [tool, choose] = useState('pan'),
    [size, diameter] = useState(48),
    [corner, cornerAt] = useState(0)
  const [grid, toggle] = useState(false),
    [snap, enable] = useState(false),
    [revision, refresh] = useState(0),
    [debug, matches] = useState<ReturnType<typeof register>['debug']>({})
  const [best, automatic] = useState(true),
    [low, warn] = useState(false),
    [progress, report] = useState(0),
    [ready, show] = useState<Result>(),
    [error, fail] = useState(''),
    [working, pending] = useState(false)
  const [flip, swap] = useState(false),
    [full, native] = useState(false)
  const id = key(t),
    entry = useRef<HTMLInputElement>(null),
    replacing = useRef(false)
  const budget = useMemo(() => {
    try {
      return estimate(state, canvas(state))
    } catch {
      return
    }
  }, [state])
  const write = (next: Draft) => {
    if (memory(next.items) > MAX_DECODED) {
      task.fail(tr.tooLarge)
      return
    }
    if (!drag.current) {
      before.current.push(state)
      if (before.current.length > 24) before.current.shift()
      const live = new Set(next.items.map((a) => a.image))
      let bytes = memory(next.items)
      for (let i = before.current.length - 1; i >= 0; i--) {
        for (const p of before.current[i]!.items)
          if (!live.has(p.image)) {
            bytes += p.image.data.length
            live.add(p.image)
          }
        if (bytes > 512 * 1024 ** 2) {
          before.current.splice(0, i + 1)
          break
        }
      }
    }
    after.current = []
    update(next)
  }
  const set = (p: Partial<Options>) => write({ ...state, options: { ...v, ...p } })
  const change = (list: Input[]) => write(reorder(state, list))
  function modify(q: Input) {
    change(items.map((x, j) => (index === j ? q : x)))
  }
  function transform(m: Matrix) {
    if (!a) return
    try {
      const matrix = normalized(m, a.s)
      modify({
        ...a,
        s: { ...a.s, matrix, manual: true, confidence: 0, ratio: 0, error: 0, points: 0 },
      })
    } catch {
      task.fail(tr.badTransform)
    }
  }
  function undo(redo: boolean) {
    const next = (redo ? after : before).current.pop()
    if (!next) return
    const stack = redo ? before : after
    stack.current.push(state)
    update(next)
  }
  useEffect(() => {
    const release = () => {
      drag.current = false
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [])
  useEffect(() => {
    if (mode !== 'flicker') return
    const timer = setInterval(() => swap((v) => !v), 650)
    return () => clearInterval(timer)
  }, [mode])
  const previewMode = mode
  const busy = task.busy
  useEffect(() => {
    if (busy) return
    const ctrl = new AbortController(),
      signal = ctrl.signal
    pending(true)
    report(0)
    const timer = setTimeout(async () => {
      try {
        const value = await run(id, 'compose', state, signal, report, full ? Infinity : 800, {
          mode: previewMode,
          selected,
          opacity,
        })
        if (!signal.aborted) {
          show(value)
          fail(value.residual > 0.1 ? tr.cpConvergence : '')
        }
      } catch (e) {
        if (!signal.aborted) {
          show(undefined)
          fail(errorMessage(e, 'chError'))
        }
      } finally {
        if (!signal.aborted) pending(false)
      }
    }, 145)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [busy, id, state, full, previewMode, selected, opacity, revision, tr.cpConvergence])
  const flicker = ready?.reference
  function add(data: Input[], replaceSource = false) {
    const list =
      replaceSource && a
        ? items.map((q) =>
            q === a ? replace(q, data[0]!.image, data[0]!.s.name, data[0]!.s.origin) : q,
          )
        : [...items, ...data]
    check(memory(list) <= MAX_DECODED, 'tooLarge')
    change(list)
    select(list[replaceSource ? index : list.length - 1]!.s.id)
  }
  function fromDocument(replaceSource = false) {
    task.run(async () => add([capture(d, src)], replaceSource))
  }
  const matrix = s?.matrix
  function registerAll() {
    report(0)
    task.run(async (signal, guard) => {
      const result = await run(
        id,
        'register',
        { ...state, reference: best ? '' : reference },
        signal,
        report,
      )
      guard()
      matches(result.debug)
      warn(result.sources.some((a) => !a.confidence))
      const list = items.map((a) => ({
        ...a,
        s: result.sources.find((q) => q.id === a.s.id) ?? a.s,
      }))
      write({ ...state, items: list, reference: result.reference })
      select(result.sources.find((a) => a.id !== result.reference)?.id ?? result.reference)
      view(v.mode === 'panorama' ? 'seam' : 'overlay')
    })
  }
  function output(png = false) {
    report(0)
    task.run(async (signal, guard) => {
      const result = await run(id, 'compose', state, signal, report)
      guard()
      check(result.residual <= 0.1, 'cpConvergence')
      if (png) {
        const bytes = await job(id, 'encode', [result.image], signal)
        guard()
        download(bytes, 'Composite.png')
      } else {
        await commitComposite(t, state, result, target, signal, action)
        close()
      }
    })
  }
  const pj = r && projector(r.s, v)
  const frame = ready && {
    width: (ready.cut.width * ready.box.width) / ready.width,
    height: (ready.cut.height * ready.box.height) / ready.height,
  }
  function world(p: Point) {
    const { box, cut, width, height } = ready!
    return pt(
      p.x + box.x + (cut.x * box.width) / width,
      p.y + box.y + (cut.y * box.height) / height,
    )
  }
  function gridPoint(p: Point) {
    const origin = world(pt(0, 0)),
      q = pj!.forward(p)
    return pt(q.x - origin.x, q.y - origin.y)
  }
  function pick(p: Pen) {
    if (!ready || !pj || !a || !s || working) return
    const q = pj.undo(world(p))
    if (tool === 'pin') {
      const points = mapQuad(s.matrix, rect(s))
      points[corner] = snap ? pt(Math.round(q.x / 10) * 10, Math.round(q.y / 10) * 10) : q
      try {
        transform(homography(rect(s), points))
        cornerAt((corner + 1) % 4)
      } catch {
        task.fail(tr.badTransform)
      }
    } else if (tool === 'sample') {
      const q = unmap(world(p), inverse(s.matrix), pj),
        x = Math.floor(q.x),
        y = Math.floor(q.y)
      if (x < 0 || x >= s.width || y < 0 || y >= s.height) return
      const i = 4 * (y * s.width + x),
        b = a.image.data
      if (!b[i + 3]) return
      const red = b[i]!,
        blue = b[i + 2]!,
        green = b[i + 1]!
      set({
        temp: Math.max(-1, Math.min(1, (blue - red) / (0.4 * (blue + red) || 1))),
        tint: Math.max(-1, Math.min(1, ((red + blue) / 2 - green) / (0.4 * green || 1))),
      })
    }
  }
  function paint(points: Pen[]) {
    if (!a || !s || !pj || !ready || working) return
    const depth = tool === 'near' || tool === 'far'
    const map = depth
      ? (state.depth ??
        solid(
          { width: Math.min(8192, ready.box.width), height: Math.min(8192, ready.box.height) },
          128,
        ))
      : (a.mask ?? solid(s, 128))
    const inv = inverse(s.matrix),
      box = ready.box
    const mapped = points
      .map((p) => {
        const q = world(p)
        return {
          ...(depth
            ? pt(((q.x - box.x) * map.width) / box.width, ((q.y - box.y) * map.height) / box.height)
            : unmap(q, inv, pj)),
          pressure: p.pressure,
        }
      })
      .filter((p) => p.x >= 0 && p.y >= 0 && p.x < map.width && p.y < map.height)
    if (!mapped.length) return
    const pixels = stroke(map, mapped, {
      ...ink,
      hardness: 75,
      size,
      value: tool === 'restore' ? 128 : tool === 'prefer' || tool === 'far' ? 255 : 0,
    })
    if (depth) write({ ...state, depth: pixels })
    else modify({ ...a, mask: pixels })
  }
  const manual = v.mode === 'manual' || v.mode === 'seamlessClone'
  const draw = ['near', 'far', 'prefer', 'exclude', 'restore'].includes(tool)
  function brush(k: string) {
    choose(k)
    if (k === 'pin') {
      toggle(true)
      view('overlay')
    } else if (k === 'near' || k === 'far') view('depth')
    else if (k === 'sample') view('source')
    else if (k !== 'pan') view('mask')
  }
  const allow = active(state).length >= 2
  const title = l('Composite Studio', '합성 스튜디오')
  return (
    <Dialog
      className="ch ch-dialog lu cp"
      title={title + ' · ' + t.doc.name}
      dismiss={task.dismiss}
    >
      <div
        className="ch-columns"
        inert={busy}
        onPointerDownCapture={(e) => {
          if (e.target instanceof HTMLInputElement && e.target.type === 'range') {
            before.current.push(state)
            if (before.current.length > 24) before.current.shift()
            drag.current = true
          }
        }}
      >
        <aside>
          <h3>
            {l('Source images', '소스 이미지')} · {items.length}/20
          </h3>
          <div className="ch-grid">
            <button
              className="ch-primary"
              onClick={() => {
                replacing.current = false
                entry.current?.click()
              }}
            >
              {l('Add images', '이미지 추가')}
            </button>
            <button
              disabled={!a}
              onClick={() => {
                replacing.current = true
                entry.current?.click()
              }}
            >
              {l('Replace file', '파일 교체')}
            </button>
          </div>
          <input
            ref={entry}
            hidden
            type="file"
            accept="image/*,.bcanvas,.psd,.tga"
            multiple
            onChange={(e) => {
              const list = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (!list.length) return
              task.run(async (signal, guard) => {
                check(
                  replacing.current ? list.length === 1 : items.length + list.length <= 20,
                  'tooLarge',
                )
                const loaded = await files(
                  list,
                  signal,
                  MAX_DECODED - memory(items) + (replacing.current && a ? a.image.data.length : 0),
                )
                guard()
                add(loaded, replacing.current)
              })
            }}
          />
          <details>
            <summary>{l('Open documents & layers', '열린 문서와 레이어')}</summary>
            <select
              aria-label={l('Document', '문서')}
              value={sourceId}
              onChange={(e) => {
                doc(e.target.value)
                source('merged')
              }}
            >
              {tabs.map((x) => (
                <option key={x.session} value={x.doc.id}>
                  {x.doc.name}
                </option>
              ))}
            </select>
            <Source
              doc={d}
              value={src}
              label={l('Layer or mask', '레이어 또는 마스크')}
              on={source}
            />
            <div className="ch-grid">
              <button onClick={() => fromDocument()}>{l('Add source', '소스 추가')}</button>
              <button disabled={!a} onClick={() => fromDocument(true)}>
                {l('Replace', '교체')}
              </button>
              <button
                disabled={!a}
                onClick={() =>
                  task.run(async () => {
                    const im = capture(d, src).image
                    modify({ ...a!, mask: mask(resized(im, a!.image, 'bilinear')) })
                    view('mask')
                  })
                }
              >
                {l('Use as mask', '마스크로 사용')}
              </button>
              <button
                onClick={() =>
                  task.run(async () => {
                    write({ ...state, depth: mask(capture(d, src).image) })
                    view('depth')
                  })
                }
              >
                {l('Use as depth', '깊이로 사용')}
              </button>
            </div>
            <p>
              {l(
                'A black mask excludes. White prefers. Mid gray follows automatic weights.',
                '검정은 제외, 흰색은 우선, 중간 회색은 자동 가중치를 따릅니다.',
              )}
            </p>
          </details>
          <div className="cp-sources">
            {items.map((a, i) => (
              <div className="ch-row ch-item" data-current={index === i} key={a.s.id}>
                <input
                  type="checkbox"
                  aria-label={l('Enable ', '사용 ') + (i + 1)}
                  checked={a.s.enabled}
                  onChange={(e) =>
                    change(
                      items.map((q) =>
                        q === a ? { ...q, s: { ...q.s, enabled: e.target.checked } } : q,
                      ),
                    )
                  }
                />
                <button
                  className="ch-name"
                  aria-pressed={index === i}
                  onClick={() => {
                    select(a.s.id)
                    cornerAt(0)
                  }}
                >
                  <Thumb a={a} />
                </button>
                <input
                  type="radio"
                  name="reference"
                  aria-label={l('Reference image ', '기준 이미지 ') + (i + 1)}
                  title={l('Reference Image', '기준 이미지')}
                  disabled={!a.s.enabled}
                  checked={a.s.id === reference}
                  onChange={() => {
                    automatic(false)
                    write({ ...state, reference: a.s.id })
                  }}
                />
              </div>
            ))}
          </div>
          {a && s && (
            <>
              <div className="ch-row">
                {[-1, 1].map((n) => (
                  <button
                    key={n}
                    disabled={!items[index + n]}
                    onClick={() => {
                      const list = items.slice()
                      list.splice(index, 1)
                      list.splice(index + n, 0, a)
                      change(list)
                    }}
                  >
                    {n < 0 ? '↑' : '↓'}
                  </button>
                ))}
                <button
                  onClick={() =>
                    task.run(async () => add([{ ...a, s: { ...s, id: crypto.randomUUID() } }]))
                  }
                >
                  {l('Duplicate', '복제')}
                </button>
                <button
                  onClick={() => {
                    const list = items.filter((_, i) => i !== index)
                    change(list)
                    select(list.at(-1)?.s.id ?? '')
                  }}
                >
                  {l('Remove', '제거')}
                </button>
              </div>
              <Num
                range
                label={l('Source opacity', '소스 불투명도')}
                n={s.opacity}
                max={1}
                step={0.01}
                on={(opacity) => modify({ ...a, s: { ...s, opacity } })}
              />
              <h4>
                {l('Alignment confidence', '정렬 신뢰도')} · {Math.round(s.confidence * 100)}%
              </h4>
              <small>
                {s.points} {l('features', '특징점')} · {(s.ratio * 100).toFixed(1)}%{' '}
                {l('inliers', '인라이어')} · {s.error.toFixed(2)} px RMS
              </small>
              <button disabled={!a.mask} onClick={() => modify({ ...a, mask: undefined })}>
                {l('Reset source mask', '소스 마스크 초기화')}
              </button>
            </>
          )}
          <p>
            {l(
              'Select a row to edit it. The radio button sets the reference.',
              '행을 선택해 편집하세요. 오른쪽 원형 버튼은 기준 이미지를 지정합니다.',
            )}
          </p>
        </aside>
        <div
          className="ch-center"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget || !matrix) return
            if (e.key === 'Enter' && budget?.ok) {
              output()
              return
            }
            const k = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].indexOf(e.key)
            if (k < 0) return
            e.preventDefault()
            transform(
              mul(
                translate(k === 2 ? 1 : k === 0 ? -1 : 0, k === 3 ? 1 : k === 1 ? -1 : 0),
                matrix,
              ),
            )
          }}
        >
          <div className="ch-row cp-bar">
            <Choice
              title={l('Preview', '미리보기')}
              items={
                manual
                  ? views.filter(
                      (x) =>
                        !['index', 'seam', 'weights', 'confidence', 'ghost', 'focus'].includes(x),
                    )
                  : views
              }
              value={mode}
              on={view}
            />
            <button
              aria-pressed={mode === 'split'}
              onClick={() => view(mode === 'split' ? 'composite' : 'split')}
            >
              {l('Before / After', '전후 비교')}
            </button>
            <button aria-pressed={grid} onClick={() => toggle(!grid)}>
              {l('Grid', '격자')}
            </button>
            <button
              aria-pressed={full}
              disabled={!budget?.ok && !full}
              onClick={() => native(!full)}
            >
              {l('Full resolution', '원본 해상도')}
            </button>
          </div>
          {mode === 'overlay' && (
            <input
              aria-label={l('Overlay opacity', '비교 불투명도')}
              type="range"
              min="0"
              max="1"
              step=".01"
              value={opacity}
              onChange={(e) => opacitySet(+e.target.value)}
            />
          )}
          {ready && frame && pj && s ? (
            <View
              image={mode === 'flicker' && flip ? flicker : ready.image}
              size={frame}
              pan={tool === 'pan'}
              onPick={pick}
              draw={draw ? paint : undefined}
              brush={size}
              overlay={grid && <Grid s={s} point={gridPoint} pairs={debug[s.id]} />}
            />
          ) : (
            <div className="cp-empty">
              {!allow
                ? l('Add at least two enabled images.', '사용할 이미지를 두 장 이상 추가하세요.')
                : error || tr.sfWait}
            </div>
          )}
          <div className="ch-row cp-bar">
            <Choice
              title={l('Tool', '도구')}
              value={tool}
              on={brush}
              items={[
                'pan',
                'pin',
                ...(!manual ? ['prefer'] : []),
                'exclude',
                'restore',
                'sample',
                'near',
                'far',
              ]}
            />
            {tool === 'pin' && (
              <span>
                {l('Set corner ', '모서리 지정 ')}
                {corner + 1}
              </span>
            )}
            {draw && <Num label={l('Brush', '브러시')} n={size} min={1} max={512} on={diameter} />}
            <button disabled={!before.current.length} onClick={() => undo(false)}>
              {tr.undo}
            </button>
            <button disabled={!after.current.length} onClick={() => undo(true)}>
              {tr.redo}
            </button>
          </div>
          <div className="lu-status" role="status">
            {busy || working
              ? tr.sfWait + ' ' + Math.round(progress * 100) + '%'
              : error || l('Ready', '준비')}
            {budget &&
              ' · ' +
                budget.width +
                ' × ' +
                budget.height +
                ' · ' +
                (budget.bytes / 1048576).toFixed(0) +
                ' MiB ' +
                l('estimated', '예상')}
            {ready?.iterations
              ? ' · ' + ready.iterations + ' / Δ ' + ready.residual.toFixed(3)
              : ''}
          </div>
          {(busy || working) && <progress value={progress} max={1} />}
        </div>
        <aside>
          <Settings
            v={v}
            set={(p) => {
              set(p)
              if (p.mode) view('composite')
            }}
            align={
              <>
                <h4>{tr.cpAlign}</h4>
                <Choice
                  title={l('Alignment', '정렬')}
                  items={alignment}
                  value={v.alignment}
                  on={(alignment) => set({ alignment })}
                />
                <Toggle title={l('Auto reference', '기준 자동 선택')} value={best} on={automatic} />
                <button disabled={!allow || v.alignment === 'manual'} onClick={registerAll}>
                  {tr.cpAlign}
                </button>
                {low && (
                  <p role="alert">
                    {l(
                      'Low confidence · unverified positions retained. Adjust manually.',
                      '신뢰도 낮음 · 미확인 위치는 유지했습니다. 수동으로 조절하세요.',
                    )}
                  </p>
                )}
              </>
            }
            transform={
              s &&
              a && (
                <Transform
                  s={s}
                  on={transform}
                  grid={grid}
                  toggle={toggle}
                  snap={snap}
                  enable={enable}
                  pin={(i) => {
                    cornerAt(i)
                    brush('pin')
                  }}
                  smart={
                    v.projection === 'planar' && !v.horizon && !v.offsetX && !v.offsetY
                      ? () =>
                          task.run(async (signal) => {
                            await pin(t, a, signal)
                            close()
                          })
                      : undefined
                  }
                />
              )
            }
            depth={
              <>
                <small>
                  {state.depth
                    ? state.depth.width + ' × ' + state.depth.height
                    : l('Gradient · near black', '그레이디언트 · 가까운 쪽 검정')}
                </small>
                <label className="lu-file">
                  {l('Load depth map', '깊이 맵 열기')}
                  <input
                    type="file"
                    hidden
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f)
                        task.run(async (signal, guard) => {
                          const result = await files([f], signal, MAX_DECODED - memory(items))
                          guard()
                          write({ ...state, depth: mask(result[0]!.image) })
                          view('depth')
                        })
                    }}
                  />
                </label>
                <button
                  disabled={!state.depth}
                  onClick={() => write({ ...state, depth: undefined })}
                >
                  {l('Reset depth', '깊이 초기화')}
                </button>
              </>
            }
          />
          <p>
            {l(
              'Matching affects non-reference images. Use manual mode for shadows.',
              '기준 이외의 이미지에 일치 보정을 적용합니다. 그림자는 수동 합성에서 조절합니다.',
            )}
          </p>
        </aside>
      </div>
      <footer>
        <span role="alert">{task.error || (!allow ? '' : !budget?.ok ? tr.tooLarge : error)}</span>
        <button
          disabled={busy}
          onClick={() => {
            write(draft)
            select(draft.items[0]?.s.id ?? '')
            matches({})
            warn(false)
            view('composite')
          }}
        >
          {l('Reset session', '세션 초기화')}
        </button>
        <button disabled={busy} onClick={() => set({ ...defaults(), manualCrop: undefined })}>
          {l('Defaults', '기본값')}
        </button>
        <button disabled={busy || !allow} onClick={() => refresh(revision + 1)}>
          {l('Recalculate', '다시 계산')}
        </button>
        <button disabled={busy || !budget?.ok} onClick={() => output(true)}>
          PNG
        </button>
        <Choice
          title={l('Output', '출력')}
          items={edit ? ['update', 'group', 'layer', 'document'] : ['group', 'layer', 'document']}
          value={target}
          on={dest}
        />
        <button onClick={task.dismiss}>{tr.cancel}</button>
        <button className="ch-primary" disabled={busy || !budget?.ok} onClick={() => output()}>
          {tr.ajApply}
        </button>
      </footer>
    </Dialog>
  )
}
