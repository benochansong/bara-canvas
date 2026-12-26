import { useEffect, useMemo, useState, useRef } from 'react'
import { Link2, Lock, Star, GitFork, X } from 'lucide-react'
import { type Tab } from '../../stores/workspace'
import { closeTheme, useTheme, type Draft, commit } from '../../services/themes'
import { useLocale, setLanguage } from '../../i18n'
import { type Book, key, ensure } from '../../core/chroma/theme/model'
import { inspect, project } from '../../core/chroma/theme/properties'
import { validate, Index } from '../../core/chroma/theme/graph'
import { starter } from '../../core/chroma/theme/catalog'
import { type Color } from '../../core/chroma/math'
import { hex } from '../../core/chroma/text'
import { useT } from '../chroma/controls'
import { Editor } from '../chroma/Picker'
import { pages, useLabel, type State, Windowed, Ink, List } from './ui'
import { Manager, Transfer, Shelf, Vault } from './Manager'
import { Properties, Tokens, Create, Brand, Usage, GradientPanel } from './Tokens'
import { Recolor } from './Recolor'
import { Preview } from './Preview'
import './studio.css'
export default function Studio({ tab: source }: { tab: Tab }) {
  const [tab] = useState(source),
    [initial] = useState(() => ({ doc: tab.doc, book: tab.doc.themeBook ?? starter() }))
  const [d, stage] = useState<Draft>(initial),
    [temp, draft] = useState<Draft>(),
    [controller] = useState(() => new AbortController())
  const [page, route] = useState(useTheme.getState().page),
    [id, focus] = useState(useTheme.getState().token),
    [gid, gradient] = useState('')
  const [keys, choose] = useState<string[]>([]),
    [selected, select] = useState(tab.selected),
    [q, search] = useState(''),
    [filter, show] = useState('All')
  const [picker, setPicker] = useState<{ c: Color; on: (c: Color) => void }>(),
    [busy, wait] = useState(false),
    [msg, notice] = useState('')
  const t = useT(),
    label = useLabel(),
    lang = useLocale((s) => s.language),
    dialog = useRef<HTMLDialogElement>(null)
  const { book: b, doc } = temp ?? d
  const r = useMemo(() => validate(b), [b]),
    idx = useMemo(() => new Index(b), [b])
  const result = useMemo(() => {
    const stored = doc.themeBook
    if (
      stored &&
      b.refs === stored.refs &&
      b.active === stored.active &&
      b.scopes === stored.scopes &&
      b.themes === stored.themes &&
      b.gradients === stored.gradients &&
      b.tokens.length === stored.tokens.length
    ) {
      const edits = b.tokens.filter((v, i) => v !== stored.tokens[i]).map((v) => v.id)
      if (edits.length) return project(doc, b, undefined, r, idx.affected(edits).layers)
    }
    return project(doc, b, undefined, r)
  }, [doc, b, r, idx])
  const items = useMemo(() => inspect(result.doc), [result.doc])
  const v = r.tokens.get(id) ?? b.tokens[0]!
  const theme = r.themes.get(b.active ?? ''),
    g = r.gradient(gid || b.gradients[0]?.g.id || '')
  const c = r.resolve(v.id).color,
    checked = items.filter((p) => keys.includes(key(p)))
  const resolved = useMemo(
    () => new Map(b.tokens.map((o) => [o.id, r.resolve(o.id)])),
    [r, b.tokens],
  )
  const rows = useMemo(
    () =>
      b.tokens.filter(
        (p) =>
          (filter === 'All' ||
            filter === p.kind ||
            (filter === '★' && p.favorite) ||
            (filter === 'Unused' && !idx.reverse.has(p.id) && !idx.refs.has(p.id)) ||
            (filter === 'Missing' && resolved.get(p.id)?.missing)) &&
          [p.name, p.role, p.category, ...p.tags, hex(resolved.get(p.id)!.color)]
            .join(' ')
            .toLowerCase()
            .includes(q.toLowerCase()),
      ),
    [filter, b.tokens, idx, resolved, q],
  )
  function go(i: number) {
    route(i)
    draft(undefined)
    notice('')
    show('All')
  }
  const guard = async (fn: () => unknown) => {
    notice('')
    try {
      await fn()
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      notice(
        code === 'cycle' || code === 'inheritance'
          ? t('Circular reference', '순환 참조')
          : code === 'name'
            ? t('Duplicate name in this group', '그룹 내 중복 이름')
            : code === 'locked'
              ? t('Locked or incompatible target', '잠겨 있거나 호환되지 않는 대상')
              : code === 'stale'
                ? t('Document changed. Reopen Studio.', '문서가 변경되었습니다. 다시 여세요.')
                : t(
                    'Unable to apply. Check values, version, limits and storage.',
                    '적용하지 못했습니다. 입력값, 버전, 한도와 저장 공간을 확인하세요.',
                  ),
      )
    }
  }
  function set(next: Book, document = d.doc) {
    void guard(() => {
      ensure(next.tokens.length)
      validate(next)
      draft(undefined)
      stage({ book: next, doc: document })
    })
  }
  const x: State = {
    tab,
    d,
    b,
    r,
    idx,
    v,
    g,
    theme,
    c,
    page,
    items,
    checked,
    selected,
    go,
    focus,
    gradient,
    set,
    choose,
    select,
    pick: (c, on) => setPicker({ c, on }),
    guard,
    draft,
    notice,
    signal: controller.signal,
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  function cancel() {
    controller.abort()
    closeTheme()
  }
  async function apply() {
    wait(true)
    await guard(async () => {
      const next =
        result.doc.activeLayerId !== tab.doc.activeLayerId ? [result.doc.activeLayerId] : selected
      await commit(tab, result.doc, next, controller.signal)
      closeTheme()
    })
    wait(false)
  }
  const affected = result.doc.layers.filter(
    (l, i) => l !== tab.doc.layers[i] && !tab.doc.layers.includes(l),
  ).length
  return (
    <>
      <dialog
        ref={dialog}
        className="ts"
        aria-label={t('Theme Studio', '테마 스튜디오')}
        onCancel={(ev) => {
          ev.preventDefault()
          cancel()
        }}
        onKeyDown={(ev) => ev.stopPropagation()}
      >
        <header>
          <Link2 size={18} />
          <b>BARA CHROMA</b>
          <strong>{t('Theme Studio', '테마 스튜디오')}</strong>
          <span className="ts-grow" />
          {t('Applied', '적용 중')} ·{' '}
          {tab.doc.themeBook?.themes.find((t) => t.id === tab.doc.themeBook?.active)?.name ?? '—'} →{' '}
          <em>{theme?.name ?? t('Base', '기본')}</em>
          <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
            {lang === 'en' ? '한국어' : 'English'}
          </button>
          <button aria-label={t('Close', '닫기')} onClick={cancel}>
            <X size={15} />
          </button>
        </header>
        <nav>
          {pages.map((p, i) => (
            <button key={p} aria-pressed={page === i} onClick={() => go(i)}>
              {label(i)}
            </button>
          ))}
        </nav>
        <main inert={busy}>
          <aside>
            <Vault x={x} />
            <div className="ts-row">
              <strong>{t('Document colors', '문서 색상')}</strong>
              <span className="ts-grow" />
              {rows.length} / {b.tokens.length}
            </div>
            <div className="ts-row">
              <input
                type="search"
                placeholder={t('Search colors, roles, tags', '색상, 역할, 태그 검색')}
                aria-label={t('Search', '검색')}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <List
                name=""
                value={filter}
                items={[
                  'All',
                  'Global',
                  'Variable',
                  'Primitive',
                  'Semantic',
                  'Component',
                  '★',
                  'Unused',
                  'Missing',
                ]}
                on={show}
              />
            </div>
            <Windowed
              items={rows}
              height={page === 5 || page === 9 ? 134 : 280}
              row={(p) => {
                const s = resolved.get(p.id)!
                return (
                  <button
                    className="ts-line"
                    aria-pressed={p.id === v.id}
                    title={p.name + ' · ' + p.role + ' · ' + s.source}
                    onClick={() => focus(p.id)}
                  >
                    <Ink c={s.color} />
                    <span>{p.name}</span>
                    {s.missing ? (
                      '⚠'
                    ) : p.locked ? (
                      <Lock size={12} />
                    ) : p.favorite ? (
                      <Star size={12} />
                    ) : p.derive ? (
                      <GitFork size={12} />
                    ) : (
                      <Link2 size={12} />
                    )}
                    <small>{idx.refs.get(p.id)?.length ?? 0}</small>
                  </button>
                )
              }}
            />
            {page === 5 || page === 9 ? (
              <Shelf x={x} />
            ) : page === 3 || page === 4 || page === 7 || page === 8 || page === 11 ? (
              <Properties x={x} />
            ) : (
              <Create x={x} />
            )}
          </aside>
          <section className="ts-view">
            <Preview x={x} doc={result.doc} original={initial} />
          </section>
          <aside key={page}>
            <strong>{label(page)}</strong>
            {page < 3 ? (
              <Tokens x={x} />
            ) : page === 4 ? (
              <GradientPanel x={x} />
            ) : page === 5 || page === 9 ? (
              <Manager x={x} />
            ) : page === 6 ? (
              <Brand x={x} />
            ) : page === 7 || page === 8 ? (
              <Recolor x={x} />
            ) : page === 10 ? (
              <Transfer x={x} />
            ) : (
              <Usage x={x} />
            )}
          </aside>
        </main>
        <footer>
          <div role="status">
            {msg || (
              <>
                {' '}
                {affected} {t('layers', '레이어')} · {temp?.count ?? result.count}{' '}
                {t('properties', '속성')} · {b.refs.length} {t('links', '연결')}{' '}
                {result.locked.length > 0 && (
                  <em>
                    ⚠ {t('Locked appearance changes', '잠긴 레이어 표시 변경')}{' '}
                    {result.locked.length}
                  </em>
                )}{' '}
                {result.missing.size > 0 && (
                  <em>
                    ⚠ {t('Missing reference', '누락된 참조')} {result.missing.size}
                  </em>
                )}
              </>
            )}
          </div>
          <button
            disabled={busy}
            onClick={() => {
              stage(initial)
              go(0)
              select(tab.selected)
              choose([])
              focus('')
              gradient('')
            }}
          >
            {t('Reset', '초기화')}
          </button>
          <button
            disabled={busy}
            onClick={() => {
              dialog.current!.querySelector('details')!.open = true
              dialog.current!.querySelector('aside')!.scrollTop = 0
            }}
          >
            {t('Save theme', '테마 저장')}
          </button>
          <button disabled={busy} onClick={() => go(10)}>
            {t('Export', '내보내기')}
          </button>
          <button onClick={cancel}>{t('Cancel', '취소')}</button>
          <button className="ts-primary" disabled={busy} onClick={apply}>
            {busy ? '…' : t('Apply theme', '테마 적용')}
          </button>
        </footer>
      </dialog>
      {picker && (
        <Editor
          seed={picker.c}
          slot="foreground"
          studio
          onChoose={(c) => {
            if (c) picker.on(c)
            setPicker(undefined)
          }}
        />
      )}
    </>
  )
}
