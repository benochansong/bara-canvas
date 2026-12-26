import { useState, useRef, useEffect, useMemo } from 'react'
import {
  Star,
  Plus,
  FolderPlus,
  SlidersHorizontal,
  ArrowDownUp,
  Undo2,
  Redo2,
  X,
  Search,
} from 'lucide-react'
import { current, useWorkspace } from '../../stores/workspace'
import { usePalettes, initialize, transact, focusPalette } from '../../stores/palette'
import { useChroma, ui, useLibrary, save } from '../../stores/chroma'
import { ink, choose } from '../../stores/brush'
import { setLanguage, useLocale, useText } from '../../i18n'
import { publish } from '../../services/smart'
import { Options, useT } from '../chroma/controls'
import { Editor } from '../chroma/Picker'
import { mapped, type Color } from '../../core/chroma/math'
import { fromHex, hex, parse } from '../../core/chroma/text'
import { collections } from '../../core/chroma/palette/collections'
import {
  check,
  copyItems,
  palette,
  projectSchema,
  protectedItem,
  revise,
  swatch,
  visible,
  type Palette,
  type Swatch,
  type Scope,
} from '../../core/chroma/palette/model'
import { insert, modify, place, reorder, subtree } from '../../core/chroma/palette/commands'
import { applyStyle, collect, fromHarmony, harmonyOf } from '../../core/chroma/palette/bridge'
import { basic, index, filter, sort, compare, type Row } from '../../core/chroma/palette/search'
import { sorts, views, type Preferences } from '../../core/chroma/palette/storage'
import { loadFile } from '../../core/chroma/palette/files'
import { Check, code, nav, panes, Ribbon, target, useLabel, type Props, type Mode } from './common'
import { Grid } from './Grid'
import { Filters, comparison } from './Filters'
import { Preview } from './Preview'
import { Export, Import } from './Files'
import { Groups, Manage, NewPalette } from './Manage'
import { Inspector, Duplicates } from './Inspector'
import { Trash } from './Trash'
import './palette.css'
const close = () => ui({ palettes: undefined })
const blank: Palette[] = []
type Request = NonNullable<ReturnType<typeof useChroma.getState>['palettes']>
function merge(list: Palette[], changes: Palette[]) {
  const map = new Map(changes.map((p) => [p.id, p]))
  return [
    ...changes.filter((p) => !list.some((x) => x.id === p.id)),
    ...list.map((p) => map.get(p.id) ?? p),
  ]
}
const applyInk = (c: Color, alt = false) =>
  choose(alt ? 'background' : 'foreground', { hex: hex(mapped(c)), alpha: c.a * 100 }, c)
const fromInk = (slot: 'foreground' | 'background') => fromHex(ink(slot).hex, ink(slot).alpha / 100)
export default function Studio({ request }: { request: Request }) {
  const { history, ready, error, saving, active } = usePalettes(),
    user = history.now,
    prefs = user.prefs
  const tab = useWorkspace(current),
    project = tab?.doc.palettes ?? blank
  const recents = useLibrary((s) => s.history)
  const [section, navTo] = useState<Mode>('My Palettes'),
    [pane, setPane] = useState<(typeof panes)[number]>('Inspector')
  const [group, setGroup] = useState<string | null>(null),
    [ids, select] = useState<string[]>([]),
    [f, filterBy] = useState(basic),
    [filters, expand] = useState(false),
    [sim, compareBy] = useState(comparison)
  const [message, notify] = useState(''),
    [newItem, create] = useState(false),
    [picker, pick] = useState<{ seed: Color; c?: Swatch }>(),
    [loaded, importing] = useState<ReturnType<typeof loadFile> | undefined>(
      request.items ? { items: request.items, skipped: 0 } : undefined,
    )
  const [menu, popup] = useState<{ x: number; y: number }>(),
    [keep, preserve] = useState(true)
  const [values, score] = useState<{ id: object; scores: Map<string, number> }>()
  const t = useT(),
    txt = useText(),
    label = useLabel(),
    locale = useLocale((s) => s.language)
  const ref = useRef<HTMLDialogElement>(null),
    query = useRef<HTMLInputElement>(null),
    input = useRef<HTMLInputElement>(null),
    drag = useRef<Row[]>([])
  const [dragging, showDrag] = useState('')
  useEffect(() => {
    void initialize()
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (!message) return
    const id = setTimeout(() => notify(''), 3800)
    return () => clearTimeout(id)
  }, [message])
  const all = useMemo(() => [...user.user, ...project, ...collections], [user.user, project])
  const available = useMemo(() => all.filter((p) => !p.deleted), [all])
  const matches = useMemo(
    () =>
      available.filter((p) => {
        switch (section) {
          case 'My Palettes':
            return p.scope === 'user'
          case 'Project Colors':
            return p.scope === 'project'
          case 'Built-in Collections':
            return p.scope === 'builtin'
          case 'Brand Libraries':
            return p.brand
          case 'Imported Palettes':
            return p.source === 'Import'
          case 'Favorites':
            return (
              p.favorite ||
              user.stars.includes(p.id) ||
              p.groups.some((g) => !g.deleted && g.favorite) ||
              p.swatches.some((c) => !c.deleted && (c.favorite || user.stars.includes(c.id)))
            )
          default:
            return true
        }
      }),
    [available, section, user.stars],
  )
  const global = section === 'All Colors' || section === 'Favorites'
  const currentP = matches.find((p) => p.id === active) ?? matches[0]
  const scope = section === 'Project Colors' ? 'project' : 'user'
  const [fallback] = useState(() => palette('Chroma'))
  const recent = useMemo(
    () => ({
      ...palette(
        'Recent',
        'user',
        recents.map((r, i) => ({ ...swatch(r.color), id: 'recent-' + i, favorite: r.favorite })),
      ),
      scope: 'builtin' as const,
    }),
    [recents],
  )
  const base = section === 'Recent Colors' ? recent : currentP
  const source = useMemo(
    () => index(global ? matches : base ? [base] : [], user.stars),
    [base, global, matches, user.stars],
  )
  const included = useMemo(() => {
    if (section === 'Favorites') {
      const favorites = new Set(
        matches.flatMap((p) =>
          p.groups
            .filter((g) => g.favorite)
            .flatMap((g) => subtree(p, g.id).swatches.map((c) => c.id)),
        ),
      )
      return source.filter(
        (r) => r.favorite || r.p.favorite || user.stars.includes(r.p.id) || favorites.has(r.c.id),
      )
    }
    if (!group || !base || global) return source
    const allowed = new Set(subtree(base, group).swatches.map((s) => s.id))
    return source.filter((r) => allowed.has(r.c.id))
  }, [section, matches, source, user.stars, global, group, base])
  const batch = useMemo(
    () => ({ ref: sim.ref, metric: sim.metric, ground: sim.ground, source: included }),
    [sim.ref, sim.metric, sim.ground, included],
  )
  useEffect(() => {
    if (!batch.ref) return
    const colors = batch.source.map((r) => r.c.color),
      ref = batch.ref
    const done = (v: Float64Array) =>
      score({ id: batch, scores: new Map(batch.source.map((r, i) => [r.c.id, v[i]!])) })
    const sync = () => done(compare(colors, ref, batch.metric, batch.ground))
    if (colors.length < 300) {
      queueMicrotask(sync)
      return
    }
    try {
      const w = new Worker(new URL('./compare.worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e) => done(e.data)
      w.onerror = sync
      w.postMessage({ colors, ref, metric: batch.metric, ground: batch.ground })
      return () => w.terminate()
    } catch {
      queueMicrotask(sync)
    }
  }, [batch])
  const scores = batch === values?.id ? values.scores : undefined
  const rows = useMemo(() => {
    let list = filter(included, f)
    if (sim.ref) {
      if (!scores) return []
      list = list.filter((r) => {
        const n = scores.get(r.c.id)!
        return Number.isFinite(n) && (sim.nearest || n <= sim.max)
      })
    }
    return sort(list, sim.ref ? { sort: 'Distance', reverse: false } : prefs, user.usage, scores)
  }, [included, f, sim, prefs, scores, user.usage])
  const chosen = useMemo(() => {
    const map = new Map(rows.map((r) => [r.c.id, r]))
    return ids.flatMap((id) => map.get(id) ?? [])
  }, [rows, ids])
  const row = chosen[0] ?? rows[0],
    p = row?.p ?? base ?? fallback,
    c = row?.c
  const selected = chosen.filter((r) => r.p === p).map((r) => r.c)
  const items = selected.length ? selected : c ? [c] : []
  const selectedIds = items.map((x) => x.id)
  const currentScope =
    section === 'Project Colors' ? 'project' : p.scope === 'project' ? 'project' : 'user'
  function run(fn: () => unknown) {
    const fail = (e: unknown) =>
      notify(
        label(
          e instanceof Error &&
            ['scope', 'locked', 'cycle', 'empty', 'limit', 'conflict'].includes(e.message)
            ? e.message
            : 'invalid',
        ),
      )
    try {
      void Promise.resolve(fn()).catch(fail)
    } catch (e) {
      fail(e)
    }
  }
  function go(x: Mode) {
    navTo(x)
    select([])
    focusPalette('')
    setGroup(null)
    filterBy(basic)
    compareBy(comparison)
    popup(undefined)
  }
  function open(next: Palette) {
    focusPalette(next.id)
    setGroup(null)
    select([])
    filterBy(basic)
    compareBy(comparison)
    navTo(
      next.scope === 'builtin'
        ? 'Built-in Collections'
        : next.scope === 'project'
          ? 'Project Colors'
          : 'My Palettes',
    )
    if (prefs.view === 'Cards') configure({ view: 'Medium' })
  }
  function configure(part: Partial<Preferences>) {
    run(() => transact((d) => ({ ...d, prefs: { ...d.prefs, ...part } }), 'prefs'))
  }
  function commit(changes: Palette[], scope: Scope, permanent = false, show = true) {
    const publishChange = () => {
      const prev = scope === 'user' ? user.user : project
      const next =
        permanent ||
        (changes.length === prev.length && prev.every((v) => changes.some((y) => y.id === v.id)))
          ? changes
          : merge(prev, changes)
      const follow = () => {
        if (!permanent && changes[0] && show && !changes[0].deleted) open(changes[0])
        if (changes.some((x) => x.deleted)) select([])
      }
      if (scope === 'project') {
        check(tab && !tab.pending && !tab.solo, 'scope')
        projectSchema.parse(next)
        publish(tab, 'paletteEdit', { ...tab.doc, palettes: next })
        follow()
      } else
        return transact(
          (d) => {
            check(d.user === prev, 'conflict')
            return { ...d, user: next }
          },
          permanent ? 'purge' : 'edit',
        ).then(follow)
    }
    run(publishChange)
  }
  function write(next: Palette, show = false) {
    if (next.scope === 'builtin') {
      notify(label('locked'))
      return
    }
    commit([next], next.scope, false, show)
    if (group && !next.groups.some((g) => g.id === group && !g.deleted)) setGroup(null)
  }
  function add(list: Swatch[]) {
    check(list.length, 'empty')
    if (!base || p.scope === 'builtin') {
      commit([palette('Chroma', scope, copyItems(list))], scope)
      return
    }
    write(insert(p, list, group))
  }
  function edit(item?: Swatch) {
    if (item && protectedItem(p, item)) {
      notify(label('locked'))
      return
    }
    pick({ c: item, seed: item?.color ?? request.color ?? fromInk('foreground') })
  }
  function similar(color: Color) {
    go('All Colors')
    compareBy({ ...comparison, ref: color, nearest: true })
    expand(true)
    setPane('Inspector')
  }
  function activate(item: Swatch, alt = false) {
    if (request.pick) {
      request.pick(item.color)
      close()
      return
    }
    applyInk(item.color, alt)
    if (section !== 'Recent Colors')
      run(() =>
        transact(
          (d) => ({
            ...d,
            usage: { ...d.usage, [item.id]: [Date.now(), (d.usage[item.id]?.[1] ?? 0) + 1] },
          }),
          'prefs',
        ),
      )
  }
  function click(r: Row, e: React.MouseEvent | React.KeyboardEvent) {
    popup(undefined)
    const key = r.c.id
    if (e.shiftKey && ids.length) {
      const a = rows.findIndex((v) => v.c.id === ids[0]),
        b = rows.indexOf(r)
      if (a >= 0) {
        select(rows.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.c.id))
        return
      }
    }
    if (e.ctrlKey || e.metaKey) {
      select(ids.includes(key) ? ids.filter((x) => x !== key) : [key, ...ids])
      return
    }
    select([key])
    if (!request.pick) activate(r.c, e.altKey)
  }
  function changeRecent(action: 'favorite' | 'pinned' | 'remove' | 'clear') {
    const i = Number(c?.id.split('-')[1])
    const next =
      action === 'clear'
        ? []
        : recents.flatMap((r, j) =>
            j !== i ? [r] : action === 'remove' ? [] : [{ ...r, [action]: !r[action] }],
          )
    save({ history: next })
    select([])
  }
  function favorite() {
    if (section === 'Recent Colors') {
      changeRecent('favorite')
      return
    }
    if (!c) return
    if (p.scope === 'builtin') run(() => star(c.id))
    else run(() => write(modify(p, selectedIds, { favorite: !c.favorite })))
  }
  function star(id: string) {
    return transact((d) => ({
      ...d,
      stars: d.stars.includes(id) ? d.stars.filter((v) => v !== id) : [...d.stars, id],
    }))
  }
  function duplicate() {
    run(() => add(copyItems(items)))
  }
  function remove() {
    run(() => {
      check(
        chosen.every((r) => r.p === p),
        'scope',
      )
      write(modify(p, selectedIds, { deleted: Date.now() }))
      select([])
    })
  }
  function move(n: number) {
    if (!c) return
    run(() => {
      check(!protectedItem(p, c), 'locked')
      write(revise(p, { swatches: reorder(p.swatches, p.swatches.indexOf(c), n) }))
    })
  }
  function transfer(to: Palette, dest: string | null, before?: string, copy = false) {
    const batch = drag.current
    check(batch.length && !protectedItem(to), 'locked')
    const at = before ? to.swatches.findIndex((s) => s.id === before) : to.swatches.length
    const next =
      !copy && batch.every((r) => r.p === to)
        ? place(
            to,
            batch.map((r) => r.c.id),
            before,
            dest,
          )
        : insert(to, copyItems(batch.map((r) => r.c)), dest, at)
    write(next)
  }
  function drop(e: React.DragEvent, to: Palette, dest: string | null, before?: string) {
    e.preventDefault()
    run(() => transfer(to, dest, before, e.ctrlKey || e.metaKey))
  }
  function undo(redo = false) {
    if (currentScope === 'project' || section === 'Project Colors')
      useWorkspace.getState().history(redo ? 'redo' : 'undo')
    else run(() => transact(redo ? 'redo' : 'undo'))
    select([])
    setGroup(null)
  }
  function harmony(list: Swatch[]) {
    check(list.length && list.length <= 16, 'limit')
    if (request.base) {
      request.base(list[0]!.color)
      close()
      return
    }
    const h = harmonyOf(p, list)
    ui({ palettes: undefined, harmony: true, harmonySeed: h })
  }
  function route(action: string, drop = false) {
    const list = drop ? drag.current.map((r) => r.c) : items,
      item = list[0]
    check(item, 'empty')
    if (action === 'Picker') {
      if (request.pick) activate(item)
      else edit(item)
    } else if (action === 'Harmony') harmony(list)
    else if (action === 'Project') {
      commit([palette(p.name, 'project', copyItems(list))], 'project')
    } else if (action === 'Fill' || action === 'Stroke') {
      check(tab && !tab.solo && !tab.pending, 'scope')
      publish(
        tab,
        'paletteEdit',
        applyStyle(
          tab.doc,
          tab.selected,
          action === 'Fill' ? 'colorOverlay' : 'stroke',
          item.color,
        ),
      )
    } else applyInk(item.color, action === 'Background')
  }
  const props: Props = {
    p,
    list: rows.filter((r) => r.p === p).map((r) => r.c),
    selected,
    row,
    user,
    all,
    group,
    setGroup: (id) => {
      setGroup(id)
      select([])
    },
    select,
    open,
    setPane,
    write,
    commit,
    run,
    notify,
    edit,
    drop,
  }
  const historyLabel =
    currentScope === 'project' ? t('Document', '문서') : t('Library', '라이브러리')
  function key(e: React.KeyboardEvent) {
    e.stopPropagation()
    if (
      section === 'Trash' ||
      e.nativeEvent.isComposing ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement ||
      e.target instanceof HTMLSelectElement ||
      newItem ||
      picker ||
      loaded
    )
      return
    const k = e.key.toLowerCase()
    if (e.ctrlKey || e.metaKey) {
      if (k === 'a') select(rows.map((x) => x.c.id))
      else if (k === 'f') query.current?.focus()
      else if (k === 'd') duplicate()
      else if (k === 'c')
        run(() => navigator.clipboard.writeText(items.map((x) => code(x.color)).join('\n')))
      else if (k === 'v')
        run(async () =>
          add(
            (await navigator.clipboard.readText())
              .trim()
              .split(/\r?\n/)
              .map((x) => swatch(parse(x))),
          ),
        )
      else if (k === 'z') undo(e.shiftKey)
      else return
    } else if (k === 'delete') remove()
    else if (k === 'f2') {
      setPane('Inspector')
      requestAnimationFrame(() =>
        ref.current
          ?.querySelector<HTMLInputElement>(
            '.pl-inspector input[aria-label="' + label('Name') + '"]',
          )
          ?.focus(),
      )
    } else if (
      k === 'enter' &&
      request.pick &&
      c &&
      (e.target as Element).getAttribute('role') === 'option'
    )
      activate(c)
    else return
    e.preventDefault()
  }
  const destinations = [
    ['Foreground', t('Foreground', '전경색')],
    ['Background', t('Background', '배경색')],
    ['Picker', t('Picker', '선택기')],
    ['Harmony', t('Harmony', '배색')],
    ['Project', t('Project', '프로젝트')],
    ['Fill', t('Overlay', '오버레이')],
    ['Stroke', t('Stroke', '선')],
  ] as const
  return (
    <dialog
      className="pl"
      aria-label={txt.paletteStudio}
      ref={ref}
      onKeyDown={key}
      onCancel={(e) => {
        e.preventDefault()
        if (newItem || loaded || menu) {
          create(false)
          importing(undefined)
          popup(undefined)
        } else close()
      }}
      onDragEnd={() => {
        showDrag('')
        drag.current = []
      }}
    >
      <div className="pl-top">
        <b>
          BARA <em>CHROMA</em>
        </b>
        <span>{txt.paletteStudio}</span>
        <label>
          <Search size={15} />
          <input
            ref={query}
            type="search"
            aria-label={t('Search', '검색')}
            placeholder={t('Search names, roles, HEX…', '이름, 역할, HEX 검색…')}
            value={f.q}
            onChange={(e) => filterBy({ ...f, q: e.target.value })}
          />
        </label>
        <button title={historyLabel} aria-label={txt.undo} onClick={() => undo()}>
          <Undo2 size={15} />
        </button>
        <button title={historyLabel} aria-label={txt.redo} onClick={() => undo(true)}>
          <Redo2 size={15} />
        </button>
        <button onClick={() => setLanguage(locale === 'en' ? 'ko' : 'en')}>
          {locale === 'en' ? '한국어' : 'EN'}
        </button>
        <button aria-label={txt.close} onClick={close}>
          <X size={16} />
        </button>
      </div>
      <div className="pl-body">
        <div className="pl-nav">
          {nav.map((x) => (
            <button key={x} aria-pressed={x === section} onClick={() => go(x)}>
              {x === 'Favorites' ? <Star size={13} /> : <i />}
              {label(x)}
            </button>
          ))}
          <h4>
            {label('Palette')} · {matches.length}
          </h4>
          <div className="pl-shelf">
            {matches.map((a) => (
              <button
                key={a.id}
                aria-pressed={p === a}
                data-palette={a.name}
                onClick={() => open(a)}
                onDragOver={(e) => target(e, !protectedItem(a), drag.current[0]?.p !== a)}
                onDrop={(e) => drop(e, a, null)}
              >
                <Ribbon p={a} />
                {a.favorite || user.stars.includes(a.id) ? '★ ' : ''}
                {a.name}
              </button>
            ))}
          </div>
        </div>
        <div className="pl-center">
          <div className="pl-row pl-actions">
            <button className="pl-primary" onClick={() => create(true)}>
              <Plus size={14} />
              {t('New Palette', '새 팔레트')}
            </button>
            <button disabled={!base || p.scope === 'builtin'} onClick={() => setPane('Groups')}>
              <FolderPlus size={14} />
              {t('New Group', '새 그룹')}
            </button>
            <button
              title={t(
                'ASE RGB, Lab, Gray · GPL RGB · unsupported models skipped',
                'ASE RGB, Lab, Gray · GPL RGB · 미지원 모델 제외',
              )}
              onClick={() => input.current?.click()}
            >
              {label('Import')}
            </button>
            <input
              ref={input}
              type="file"
              hidden
              accept=".bpalette,.bcolorlib,.json,.css,.gpl,.ase,.csv,.txt,.hex"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file)
                  run(async () => {
                    check(file.size <= 64 * 1024 ** 2)
                    importing(loadFile(file.name, new Uint8Array(await file.arrayBuffer())))
                  })
              }}
            />
            <button onClick={() => setPane('Export')}>{label('Export')}</button>
            <button
              aria-label={t('Filters', '필터')}
              aria-pressed={filters}
              onClick={() => expand(!filters)}
            >
              <SlidersHorizontal size={15} />
            </button>
          </div>
          {section === 'Trash' ? (
            <Trash all={all} commit={commit} run={run} />
          ) : (
            <>
              <div className="pl-row pl-heading">
                <h3>
                  {global ? label(section) : (base?.name ?? label(section))} · {rows.length}
                </h3>
                <Options
                  label={t('View', '보기')}
                  items={views}
                  value={prefs.view}
                  display={label}
                  on={(view) =>
                    configure({
                      view,
                      size: {
                        Compact: 44,
                        Small: 84,
                        Medium: 132,
                        Large: 184,
                        Strip: 56,
                        List: 130,
                        Cards: 170,
                      }[view],
                    })
                  }
                />
                <Options
                  label={t('Sort', '정렬')}
                  value={prefs.sort}
                  items={sorts}
                  display={label}
                  on={(sort) => configure({ sort })}
                />
                <button
                  aria-label={t('Reverse sort', '역순')}
                  aria-pressed={prefs.reverse}
                  onClick={() => configure({ reverse: !prefs.reverse })}
                >
                  <ArrowDownUp size={14} />
                </button>
                <input
                  type="range"
                  aria-label={t('Swatch size', '견본 크기')}
                  min="44"
                  max="300"
                  defaultValue={prefs.size}
                  key={prefs.size}
                  onPointerUp={(e) => configure({ size: e.currentTarget.valueAsNumber })}
                  onKeyUp={(e) => configure({ size: e.currentTarget.valueAsNumber })}
                />
              </div>
              {filters && (
                <Filters
                  f={f}
                  filter={filterBy}
                  prefs={prefs}
                  configure={configure}
                  sim={sim}
                  compare={compareBy}
                  all={available}
                />
              )}
              {request.color && (
                <div className="pl-row">
                  <i style={{ background: code(request.color) }} />
                  {code(request.color)}
                  <button onClick={() => run(() => add([swatch(request.color!)]))}>
                    {t('Save current', '현재 색상 저장')}
                  </button>
                  <button
                    onClick={() => run(() => add([{ ...swatch(request.color!), favorite: true }]))}
                  >
                    ★
                  </button>
                  <button onClick={() => similar(request.color!)}>
                    {t('Find similar', '유사색 찾기')}
                  </button>
                </div>
              )}
              {request.harmony && (
                <div className="pl-wrap">
                  <button
                    onClick={() => commit([fromHarmony(request.harmony!, false, keep)], 'user')}
                  >
                    {t('Save Harmony Palette', '배색 팔레트 저장')}
                  </button>
                  <button
                    onClick={() => run(() => add(fromHarmony(request.harmony!, true).swatches))}
                  >
                    {t('Add handle', '조절점 추가')}
                  </button>
                  <Check value={keep} on={preserve}>
                    {t('Keep rules', '규칙 보존')}
                  </Check>
                </div>
              )}
              {section === 'Recent Colors' && (
                <div className="pl-wrap">
                  {(['pinned', 'remove', 'clear'] as const).map((a, i) => (
                    <button
                      key={a}
                      aria-pressed={
                        a === 'pinned' ? recents[Number(c?.id.split('-')[1])]?.pinned : undefined
                      }
                      onClick={() => changeRecent(a)}
                    >
                      {
                        [
                          t('Pin / unpin', '고정 전환'),
                          t('Remove', '기록 제거'),
                          t('Clear history', '기록 비우기'),
                        ][i]
                      }
                    </button>
                  ))}
                </div>
              )}
              {section === 'Project Colors' && (
                <button
                  disabled={!tab}
                  onClick={() => tab && importing({ items: [collect(tab.doc)], skipped: 0 })}
                >
                  {t('Collect document colors', '문서 색상 수집')}
                </button>
              )}
              {prefs.view === 'Cards' ? (
                <div className="pl-cards">
                  {[...new Set(rows.map((x) => x.p))].map((a) => (
                    <button key={a.id} onClick={() => open(a)}>
                      <Ribbon p={a} />
                      <b>{a.name}</b>
                      <small>
                        {a.category} · {a.swatches.length}
                      </small>
                    </button>
                  ))}
                </div>
              ) : (
                <Grid
                  rows={rows}
                  prefs={prefs}
                  ids={ids.length ? ids : selectedIds}
                  onClick={click}
                  edit={edit}
                  drop={drop}
                  scores={scores}
                  drag={(r) => {
                    drag.current = chosen.includes(r) ? chosen : [r]
                    showDrag(code(r.c.color))
                  }}
                  context={(e, r) => {
                    e.preventDefault()
                    select([r.c.id])
                    popup({
                      x: Math.min(e.clientX, window.innerWidth - 220),
                      y: Math.min(e.clientY, window.innerHeight - 240),
                    })
                  }}
                />
              )}
              <div className="pl-wrap pl-dest">
                {destinations.map(([action, title]) => (
                  <button
                    key={action}
                    disabled={!c || (!!request.pick && action !== 'Picker')}
                    onDragOver={(e) => target(e, true, true)}
                    onDrop={(e) => {
                      e.preventDefault()
                      run(() => route(action, true))
                    }}
                    onClick={() => run(() => route(action))}
                  >
                    {title}
                  </button>
                ))}
              </div>
              <div className="pl-wrap">
                <button aria-label={t('Add Swatch', '색상 견본 추가')} onClick={() => edit()}>
                  + {t('Add Swatch', '색상 견본 추가')}
                </button>
                {(['foreground', 'background'] as const).map((slot) => (
                  <button key={slot} onClick={() => run(() => add([swatch(fromInk(slot))]))}>
                    + {txt[slot]}
                  </button>
                ))}
                <button
                  disabled={!tab?.doc.harmony}
                  onClick={() => run(() => add(fromHarmony(tab!.doc.harmony!).swatches))}
                >
                  + {t('Document harmony', '문서 배색')}
                </button>
              </div>
            </>
          )}
        </div>
        <div className="pl-right">
          <div className="pl-tabs">
            {panes.map((x) => (
              <button key={x} aria-pressed={pane === x} onClick={() => setPane(x)}>
                {label(x)}
              </button>
            ))}
          </div>
          <div className="pl-inspector" key={pane + p.id}>
            {section !== 'Trash' && items.length > 0 && (
              <select
                aria-label={t('Copy selected colors to', '선택 색상 복사 대상')}
                value=""
                onChange={(e) => {
                  const to = available.find((x) => x.id === e.target.value)
                  if (to) run(() => write(insert(to, copyItems(items))))
                }}
              >
                <option value="">{t('Copy selected colors to…', '선택 색상 복사 대상…')}</option>
                {available
                  .filter((a) => !protectedItem(a))
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {label(a.scope)} · {a.name}
                    </option>
                  ))}
              </select>
            )}
            {section === 'Trash' ? (
              <small>
                {t('Restore deleted items to edit them.', '삭제 항목을 복원한 후 편집하세요.')}
              </small>
            ) : !base && pane !== 'Export' ? (
              <small>
                {t('Create or import a palette to begin.', '팔레트를 만들거나 가져오세요.')}
              </small>
            ) : pane === 'Inspector' ? (
              <Inspector
                {...props}
                similar={() => c && similar(c.color)}
                use={activate}
                favorite={favorite}
                duplicate={duplicate}
                remove={remove}
                move={move}
              />
            ) : pane === 'Palette' ? (
              <>
                <Manage {...props} />
                {p.scope === 'builtin' ? (
                  <button onClick={() => run(() => star(p.id))}>★ {label('Palette')}</button>
                ) : (
                  <>
                    {[-1, 1].map((n) => (
                      <button
                        key={n}
                        onClick={() => {
                          const a = currentScope === 'project' ? project : user.user
                          commit(
                            reorder(a, a.indexOf(p), n).map((v, order) => ({ ...v, order })),
                            currentScope,
                            false,
                            false,
                          )
                        }}
                      >
                        {n < 0 ? '↑' : '↓'}
                      </button>
                    ))}
                    <button
                      disabled={
                        global ||
                        !!group ||
                        rows.length !== p.swatches.length ||
                        p.swatches.some((x) => x.locked)
                      }
                      onClick={() =>
                        run(() => write(revise(p, { swatches: rows.map((r) => r.c) })))
                      }
                    >
                      {t('Store view order', '정렬 순서 저장')}
                    </button>
                  </>
                )}
                <button
                  disabled={!visible(p).length}
                  onClick={() => run(() => harmony(visible(p)))}
                >
                  {t('Open in Harmony', '배색으로 열기')}
                </button>
              </>
            ) : pane === 'Groups' ? (
              <Groups {...props} />
            ) : pane === 'Preview' ? (
              <Preview {...props} />
            ) : pane === 'Duplicates' ? (
              <Duplicates {...props} />
            ) : (
              <Export {...props} />
            )}
          </div>
        </div>
      </div>
      <div className="pl-foot">
        <span>BARA CHROMA · {historyLabel}</span>
        <span role="status">
          {message ||
            (error ? label(error) : saving ? label('saving') : ready ? label('ready') : '…')}
        </span>
        {dragging && (
          <b>
            {dragging} ·{' '}
            {t('Move here or copy to another palette', '현재 위치로 이동 또는 다른 팔레트에 복사')}
          </b>
        )}
        <button onClick={close}>{t('Done', '완료')}</button>
      </div>
      {menu && (
        <div
          className="pl-context"
          style={{ top: menu.y, left: menu.x }}
          onClick={() => popup(undefined)}
        >
          <button onClick={() => edit(c)}>{t('Edit', '편집')}</button>
          <button onClick={favorite}>{label('Favorite')}</button>
          <button onClick={duplicate}>{t('Duplicate', '복제')}</button>
          <button onClick={remove}>{t('Delete', '삭제')}</button>
          <button onClick={() => popup(undefined)}>{txt.cancel}</button>
        </div>
      )}
      {(newItem || loaded) && (
        <div className="pl-cover">
          {newItem ? (
            <NewPalette run={run} scope={scope} close={() => create(false)} commit={commit} />
          ) : (
            loaded && (
              <Import
                items={loaded}
                user={user}
                close={() => importing(undefined)}
                run={run}
                commit={commit}
              />
            )
          )}
        </div>
      )}
      {picker && (
        <Editor
          studio
          slot="foreground"
          seed={picker.seed}
          onChoose={(v) => {
            if (v)
              run(() =>
                picker.c
                  ? write(modify(p, [picker.c.id], { color: v }))
                  : add([{ ...swatch(v), colorSpace: p.space }]),
              )
            pick(undefined)
          }}
        />
      )}
    </dialog>
  )
}
