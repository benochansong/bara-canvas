import { useLayoutEffect, useDeferredValue, useMemo, useRef, useState } from 'react'
import {
  Plus,
  Star,
  Search,
  FolderPlus,
  Settings2,
  ArrowDownToLine,
  ArrowUpFromLine,
  PanelLeft,
  Ellipsis,
} from 'lucide-react'
import { useLocale } from '../../i18n'
import { useLabels, type Key } from '../../i18n/library'
import { Dialog } from '../../components/Dialog'
import { Editor, type Draft } from './Editor'
import { Thumb } from './Fields'
import { Exporter, Importer, parseFile, exportTip } from './Exchange'
import {
  openLibrary,
  useLibrary,
  patch,
  initialize,
  activate,
  persist,
  draft,
  restore,
  type Page,
} from '../../stores/library'
import { getTab } from '../../services/selection'
import { capture, imageFile } from '../../engines/library/source'
import {
  duplicate,
  find,
  orders,
  views,
  sizes,
  remove,
  shift,
  type Catalog,
} from '../../engines/library/catalog'
import { vault } from '../../engines/library/vault'
import { groups } from '../../engines/library/collection'
import { uid, blank, type Brush, type Group } from '../../engines/library/definition'
import type { Bundle } from '../../engines/library/archive'
import './library.css'
const title = (v: Brush | Group, ko: boolean) => (ko && v.ko) || v.name
const close = () => patch({ page: undefined })
function newDraft(page: Page, file?: Draft['source']): Draft {
  const doc = getTab()?.doc,
    pattern = page === 'pattern',
    s = draft(),
    brush = blank(pattern ? 'Pattern' : 'Brush')
  const source = file
    ? 'image'
    : page === 'layer'
      ? 'layer'
      : page === 'selection' || doc?.marquee?.active
        ? 'selection'
        : doc
          ? 'layer'
          : 'shape'
  Object.assign(brush, {
    source,
    settings: s.brush.tool === 'brush' ? s.brush.settings : brush.settings,
    dynamics: s.brush.dynamics,
    pressure: s.brush.pressure,
    type: file || pattern ? 'color' : 'alpha',
  })
  brush.material.preserve = !!file
  if (pattern) {
    brush.category = 'pattern'
    brush.material.pattern.on = true
  }
  if (file) brush.material.single = true
  const value = { brush, assets: {} }
  try {
    return {
      value,
      pattern,
      source:
        file ??
        (doc && source !== 'image' && source !== 'shape' ? capture(doc, source) : undefined),
    }
  } catch {
    return { value, pattern }
  }
}
export function Drawer() {
  const t = useLabels(),
    ko = useLocale((s) => s.language === 'ko')
  const { data, active } = useLibrary()
  return (
    <details
      className="bl-dock"
      onToggle={(e) => {
        if (e.currentTarget.open) void initialize()
      }}
    >
      <summary>
        {t.library} · {active ? title(active.brush, ko) : data.items.length}
      </summary>
      <div>
        {(data.recent.length
          ? data.recent.map((k) => data.items.find((b) => b.id === k)!)
          : data.items.slice(0, 6)
        )
          .slice(0, 8)
          .map((b) => (
            <button
              key={b.id}
              title={title(b, ko)}
              aria-label={title(b, ko)}
              onClick={() => activate(b, false)}
            >
              <Thumb b={b} size={48} view="stroke" />
            </button>
          ))}
      </div>
      <button onClick={() => openLibrary()}>{t.library}</button>
      <button onClick={() => openLibrary('create')}>{t.define}</button>
    </details>
  )
}
export function Library() {
  const page = useLibrary((s) => s.page)
  return page ? <Browser key={page} page={page} /> : null
}
type Action = 'rename' | 'move' | 'delete' | 'newGroup' | 'category' | 'backup' | 'import'
function Browser({ page }: { page: Page }) {
  const t = useLabels(),
    ko = useLocale((s) => s.language === 'ko'),
    { data: s, ready, error, working, active } = useLibrary()
  const [editor, edit] = useState<Draft | undefined>(() =>
    page === 'create' || page === 'pattern' || page === 'selection' || page === 'layer'
      ? newDraft(page)
      : undefined,
  )
  const [bundle, review] = useState<Bundle>(),
    [saving, save] = useState<{ items: Brush[]; pack: boolean }>()
  const [query, search] = useState(''),
    value = useDeferredValue(query),
    [filter, filterBy] = useState('all')
  const [ids, select] = useState<string[]>([]),
    [action, run] = useState<Action | undefined>(page === 'import' ? 'import' : undefined)
  const [label, rename] = useState(''),
    [target, move] = useState('mine'),
    [hide, fold] = useState(false)
  const [menu, show] = useState<{ x: number; y: number }>(),
    [busy, wait] = useState(false)
  const job = useRef<AbortController>(undefined)
  const rows = useMemo(() => find(s, value, filter), [s, value, filter])
  const cards = useRef<HTMLDivElement>(null)
  const [viewport, measure] = useState({ width: 700, height: 550, top: 0 })
  const itemWidth =
    s.view === 'compact' ? 290 : s.view === 'grid' ? 230 : Math.max(136, s.size * 1.65)
  const columns = Math.max(1, Math.floor((viewport.width + 1) / (itemWidth + 9)))
  const height =
    s.view === 'compact'
      ? 72
      : Math.ceil((viewport.width - 8 - (columns - 1) * 9) / columns / 2) + 50
  const virtual = rows.length > 80
  const start = virtual
    ? Math.min(
        Math.max(0, Math.floor(viewport.top / (height + 9)) - 2),
        Math.floor((rows.length - 1) / columns),
      ) * columns
    : 0
  const end = virtual
    ? Math.min(rows.length, start + (Math.ceil(viewport.height / (height + 9)) + 5) * columns)
    : rows.length
  useLayoutEffect(() => {
    const el = cards.current
    if (!el || !virtual) return
    const read = () =>
      measure({ width: el.clientWidth, height: el.clientHeight, top: el.scrollTop })
    const observer = new ResizeObserver(read)
    observer.observe(el)
    el.addEventListener('scroll', read)
    read()
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', read)
    }
  }, [virtual, editor, bundle, action, saving, busy])
  const selected = s.items.filter((v) => ids.includes(v.id)),
    b = selected[0] ?? rows[0],
    batch = selected.length ? selected : b ? [b] : []
  const group = s.groups.find((g) => g.id === filter),
    custom = group && !groups.some((g) => g.id === group.id)
  const names = (g: Group | Brush) => title(g, ko)
  function choose(k: string) {
    filterBy(k)
    select([])
    show(undefined)
  }
  function reset() {
    job.current?.abort()
    wait(false)
    show(undefined)
    edit(undefined)
    review(undefined)
    save(undefined)
    run(undefined)
    rename('')
    patch({ error: '' })
  }
  function dismiss() {
    if (action || editor || saving || bundle || busy) reset()
    else close()
  }
  async function file(f?: File) {
    if (!f || working || busy) return
    reset()
    const c = (job.current = new AbortController())
    wait(true)
    try {
      if (/\.bbrush(pack)?$/i.test(f.name)) {
        const bundle = await parseFile(f, c.signal)
        c.signal.throwIfAborted()
        review(bundle)
      } else {
        const p = await imageFile(f)
        c.signal.throwIfAborted()
        edit(newDraft('create', p))
      }
    } catch {
      if (!c.signal.aborted) patch({ error: 'invalid' })
    } finally {
      if (job.current === c) wait(false)
    }
  }
  async function modify(copy = false) {
    if (!b) return
    try {
      const old = copy ? draft() : { brush: b, assets: await vault.assets(b) }
      const brush = copy || b.builtIn ? duplicate(s.items, old.brush) : old.brush
      edit({ value: { ...old, brush }, edit: true })
    } catch {
      patch({ error: 'missing' })
    }
  }
  function favorite(k: string) {
    void persist({
      favorites: s.favorites.includes(k) ? s.favorites.filter((v) => v !== k) : [k, ...s.favorites],
    })
  }
  function order(n: number) {
    if (!b) return
    void persist({ items: shift(s.items, s.items.indexOf(b), n), order: 'manual' })
  }
  async function commit() {
    const name = label.trim()
    const cat = group?.id ?? 'mine'
    let changes: Partial<Catalog> = {}
    if (action === 'newGroup' || action === 'category') {
      if (!name) return
      changes.groups =
        action === 'newGroup'
          ? [...s.groups, { id: uid(), name, parent: group?.id }]
          : s.groups.map((g) => (g.id === cat ? { ...g, name } : g))
    } else if (action === 'delete')
      changes = remove(
        s,
        batch.map((v) => v.id),
      )
    else if (action === 'rename' || action === 'move') {
      if (action === 'rename' && (!name || s.items.some((v) => v !== b && v.name === name))) return
      changes.items = s.items.map((v) =>
        action === 'rename'
          ? v === b
            ? { ...v, name, ko: undefined, updatedAt: Date.now() }
            : v
          : batch.includes(v)
            ? { ...v, category: target, updatedAt: Date.now() }
            : v,
      )
    }
    if (await persist(changes)) {
      reset()
      choose('all')
    }
  }
  async function deleteGroup() {
    if (!custom) return
    const groups = s.groups
      .filter((g) => g !== group)
      .map((g) => (g.parent === filter ? { ...g, parent: group.parent } : g))
    if (
      await persist({
        groups,
        items: s.items.map((v) => (v.category === filter ? { ...v, category: 'mine' } : v)),
      })
    )
      choose('all')
  }
  function exportList(items: Brush[], pack = true) {
    if (!items.length) return
    run(undefined)
    save({ items, pack })
  }
  function actions() {
    if (!b) return
    return (
      <>
        <button onClick={() => activate(b)}>{t.use}</button>
        <button onClick={() => modify()}>{t.edit}</button>
        <button onClick={() => modify(true)}>{t.copySettings}</button>
        <button onClick={() => persist({ items: [duplicate(s.items, b), ...s.items] })}>
          {t.duplicate}
        </button>
        <button onClick={() => favorite(b.id)}>★ {t.favorites}</button>
        <button onClick={() => run('move')}>{t.move}</button>
        <button
          disabled={b.builtIn}
          onClick={() => {
            rename(b.name)
            run('rename')
          }}
        >
          {t.rename}
        </button>
        <button onClick={() => exportList(batch, false)}>
          {t.export} ({batch.length})
        </button>
        <button onClick={() => exportTip(b).catch(() => patch({ error: 'missing' }))}>
          {t.tipPNG}
        </button>
        <button disabled={!b.builtIn} onClick={() => restore(b)}>
          {t.restore}
        </button>
        <button disabled={!batch.some((v) => !v.builtIn)} onClick={() => run('delete')}>
          {t.delete}
        </button>
      </>
    )
  }
  const popup = action && (
    <div className="bl-action">
      <h3>{t[action]}</h3>
      {action === 'backup' ? (
        <>
          <button onClick={() => exportList(s.items)}>
            {t.all} · {s.items.length}
          </button>
          <button
            disabled={s.items.every((b) => b.builtIn)}
            onClick={() => exportList(s.items.filter((b) => !b.builtIn))}
          >
            {t.user}
          </button>
          <button
            disabled={!rows.length}
            onClick={() =>
              exportList(group ? s.items.filter((v) => v.category === group.id) : rows)
            }
          >
            {t.category} · {group ? names(group) : t.selected}
          </button>
          <button onClick={() => exportList(batch)}>
            {t.pack} · {batch.length}
          </button>
          <button onClick={() => run('import')}>{t.restoreLibrary}</button>
        </>
      ) : action === 'import' ? (
        <>
          <p>{t.drop}</p>
          <input
            aria-label={t.file}
            type="file"
            accept=".bbrush,.bbrushpack,.png,.jpg,.jpeg,.webp"
            onChange={(e) => file(e.target.files?.[0])}
          />
          <small>{t.help}</small>
        </>
      ) : action === 'move' ? (
        <select value={target} onChange={(e) => move(e.target.value)}>
          {s.groups.map((g) => (
            <option key={g.id} value={g.id}>
              {names(g)}
            </option>
          ))}
        </select>
      ) : action === 'delete' ? (
        <p>
          {batch.filter((v) => !v.builtIn).length} ·{' '}
          {batch
            .filter((v) => !v.builtIn)
            .map(names)
            .join(', ')}
        </p>
      ) : (
        <>
          {action === 'newGroup' && group && (
            <small>
              {t.parent} · {names(group)}
            </small>
          )}
          <input
            aria-label={t.name}
            maxLength={80}
            value={label}
            onChange={(e) => rename(e.target.value)}
          />
        </>
      )}
      <footer>
        <button onClick={reset}>{t.cancel}</button>
        {action !== 'backup' && action !== 'import' && (
          <button className="primary" onClick={commit}>
            {t[action]}
          </button>
        )}
      </footer>
    </div>
  )
  const visible = !(editor || saving || bundle || action)
  return (
    <Dialog
      className="bl-library"
      title={
        editor
          ? editor.edit
            ? t.edit
            : t.create
          : bundle
            ? t.import
            : saving
              ? t.export
              : t.library
      }
      dismiss={dismiss}
    >
      <div
        className="bl-shell"
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (!editor && !saving && !bundle) void file(e.dataTransfer.files[0])
        }}
        onClick={() => show(undefined)}
      >
        {error && <p role="alert">{t[error as Key]}</p>}
        {busy ? (
          <div className="bl-action">
            {t.loading}
            <button onClick={reset}>{t.cancel}</button>
          </div>
        ) : editor ? (
          <Editor draft={editor} back={reset} />
        ) : bundle ? (
          <Importer
            bundle={bundle}
            close={() => {
              reset()
              choose('all')
            }}
          />
        ) : saving ? (
          <Exporter {...saving} close={reset} />
        ) : (
          popup
        )}
        {visible && !busy && (
          <>
            <div className="bl-head">
              <button title={t.groups} onClick={() => fold(!hide)}>
                <PanelLeft />
              </button>
              <span>
                <Search />
                <input
                  type="search"
                  placeholder={t.search}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value)
                    select([])
                  }}
                />
              </span>
              <button className="primary" onClick={() => edit(newDraft('create'))}>
                <Plus />
                {t.newBrush}
              </button>
              <button title={t.newGroup} aria-label={t.newGroup} onClick={() => run('newGroup')}>
                <FolderPlus />
              </button>
              <button onClick={() => run('import')}>
                <ArrowDownToLine />
                {t.import}
              </button>
              <button disabled={!b} onClick={() => exportList(batch, false)}>
                <ArrowUpFromLine />
                {t.export}
              </button>
              <button title={t.backup} aria-label={t.backup} onClick={() => run('backup')}>
                <Ellipsis />
              </button>
            </div>
            <div className="bl-body">
              {!hide && (
                <section className="bl-side">
                  {(['all', 'favorites', 'recent', 'builtIn', 'user', 'packs'] as const).map(
                    (k) => (
                      <button key={k} aria-pressed={filter === k} onClick={() => choose(k)}>
                        {t[k]}
                      </button>
                    ),
                  )}
                  {s.packs.map((p) => (
                    <button
                      key={p.id}
                      aria-label={t.pack + ' ' + p.name}
                      aria-pressed={filter === p.id}
                      onClick={() => choose(p.id)}
                    >
                      {p.name}
                    </button>
                  ))}
                  <h3>{t.groups}</h3>
                  {s.groups.map((g) => (
                    <button
                      key={g.id}
                      aria-pressed={filter === g.id}
                      title={g.parent ? names(s.groups.find((a) => a.id === g.parent)!) : ''}
                      onClick={() => choose(g.id)}
                    >
                      {g.parent ? '↳ ' : ''}
                      {names(g)}
                    </button>
                  ))}
                </section>
              )}
              <section className="bl-main">
                <div className="bl-filters">
                  <select
                    aria-label={t.order}
                    value={s.order}
                    onChange={(e) => persist({ order: e.target.value as Catalog['order'] })}
                  >
                    {orders.map((k) => (
                      <option value={k} key={k}>
                        {t[k]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.view}
                    value={s.view}
                    onChange={(e) => persist({ view: e.target.value as Catalog['view'] })}
                  >
                    {views.map((k) => (
                      <option value={k} key={k}>
                        {t[k]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={t.size}
                    value={s.size}
                    onChange={(e) => persist({ size: +e.target.value as Catalog['size'] })}
                  >
                    {sizes.map((k) => (
                      <option value={k} key={k}>
                        {k}px
                      </option>
                    ))}
                  </select>
                  <span>
                    {rows.length} / {s.items.length}
                  </span>
                  {filter === 'recent' && (
                    <button onClick={() => persist({ recent: [] })}>{t.clear}</button>
                  )}
                  {group && (
                    <>
                      <button
                        onClick={() =>
                          persist({ groups: shift(s.groups, s.groups.indexOf(group), -1) })
                        }
                      >
                        ↑
                      </button>
                      <button
                        onClick={() =>
                          persist({ groups: shift(s.groups, s.groups.indexOf(group), 1) })
                        }
                      >
                        ↓
                      </button>
                      {custom && (
                        <>
                          <button
                            onClick={() => {
                              rename(group.name)
                              run('category')
                            }}
                          >
                            {t.rename}
                          </button>
                          <button onClick={deleteGroup}>{t.delete}</button>
                        </>
                      )}
                    </>
                  )}
                </div>
                <div
                  className={'bl-cards ' + s.view}
                  ref={cards}
                  data-count={rows.length}
                  style={{
                    gridTemplateColumns: 'repeat(auto-fill,minmax(' + itemWidth + 'px,1fr))',
                    ...(virtual
                      ? {
                          gridTemplateRows:
                            'repeat(' + Math.ceil(rows.length / columns) + ',' + height + 'px)',
                          overflowAnchor: 'none',
                        }
                      : {}),
                  }}
                >
                  {!rows.length && (
                    <button
                      onClick={() => {
                        search('')
                        choose('all')
                      }}
                    >
                      {t.noMatch} · {t.reset}
                    </button>
                  )}
                  {rows.slice(start, end).map((v, i) => (
                    <div
                      className={'bl-card' + (active?.brush.id === v.id ? ' active' : '')}
                      style={
                        virtual ? { gridRow: Math.floor((start + i) / columns) + 1 } : undefined
                      }
                      key={v.id}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        if (!ids.includes(v.id)) select([v.id])
                        show({
                          x: Math.min(window.innerWidth - 228, e.clientX),
                          y: Math.max(1, Math.min(window.innerHeight - 396, e.clientY)),
                        })
                      }}
                    >
                      <button
                        className="bl-pick"
                        aria-label={names(v)}
                        aria-pressed={ids.includes(v.id)}
                        onClick={(e) => {
                          if (e.ctrlKey || e.metaKey || e.shiftKey)
                            select(
                              ids.includes(v.id) ? ids.filter((k) => k !== v.id) : [...ids, v.id],
                            )
                          else select([v.id])
                        }}
                        onDoubleClick={() => activate(v)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            void activate(v)
                          }
                        }}
                      >
                        <Thumb b={v} size={s.size} view={s.view} />
                        <span>
                          {names(v)}
                          <small>
                            {v.settings.size}px · {t[v.material.pattern.on ? 'pattern' : v.type]}
                          </small>
                        </span>
                      </button>
                      <button
                        className="bl-star"
                        aria-label={t.favorites + ' ' + names(v)}
                        aria-pressed={s.favorites.includes(v.id)}
                        onClick={() => favorite(v.id)}
                      >
                        <Star />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <footer>
              <div className="bl-info">
                {b ? names(b) + ' · ' + batch.length + ' ' + t.selected : t.pick}
                <small>{active ? t.active + ' · ' + names(active.brush) : t.storageHint}</small>
              </div>
              <button disabled={!b} onClick={() => order(-1)}>
                ↑
              </button>
              <button disabled={!b} onClick={() => order(1)}>
                ↓
              </button>
              <button
                disabled={!b}
                onClick={(e) => {
                  e.stopPropagation()
                  show({
                    x: Math.min(innerWidth - 225, e.clientX),
                    y: Math.max(2, e.clientY - 380),
                  })
                }}
              >
                {t.actions}
              </button>
              <button disabled={!b} onClick={() => modify()}>
                <Settings2 />
                {t.edit}
              </button>
              <button
                disabled={!ready || !b || working}
                className="primary"
                onClick={() => b && activate(b)}
              >
                {t.use}
              </button>
            </footer>
            {menu && (
              <div className="bl-menu" style={{ top: menu.y, left: menu.x }}>
                {actions()}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
