import { useMemo, useState } from 'react'
import { ink } from '../../stores/brush'
import { library } from '../../stores/chroma'
import { storePalette, usePalettes } from '../../stores/palette'
import { visible, palette, swatch } from '../../core/chroma/palette/model'
import { collections } from '../../core/chroma/palette/collections'
import { currentInput } from '../../core/chroma/extract/source'
import { defaults } from '../../core/chroma/extract/settings'
import { processInput } from '../../core/chroma/extract/runner'
import { createHarmony } from '../../core/chroma/harmony/rules'
import { LayerTree } from '../../core/layer/tree'
import { type Color, spaces, inside } from '../../core/chroma/math'
import { fromHex, hex, format } from '../../core/chroma/text'
import {
  type Token,
  type Value,
  key,
  token,
  kinds,
  uid,
  link,
  operations,
  overrideValue,
  put,
  putTheme,
  uniqueName,
  ensure,
  theme,
} from '../../core/chroma/theme/model'
import { allRoles } from '../../core/chroma/theme/catalog'
import { scale, standard, derived } from '../../core/chroma/theme/scale'
import {
  inspect,
  detach,
  bind,
  removeToken,
  overlay,
  same,
  gradientSlots,
  stops,
  globalValue,
} from '../../core/chroma/theme/properties'
import { difference } from '../../core/chroma/theme/replace'
import { create, dithers, types, kind, spaces as methods } from '../../core/chroma/gradient/model'
import { useT } from '../chroma/controls'
import { Field, Check, List, Range, Ink, TokenList, Windowed, type State } from './ui'
const pen = (slot: 'foreground' | 'background') => {
  const p = ink(slot)
  return fromHex(p.hex, p.alpha / 100)
}
function useBooks(x: State) {
  const stored = usePalettes((s) => s.history.now.user)
  const all = [...stored.filter((p) => !p.deleted), ...(x.tab.doc.palettes ?? []), ...collections]
  const [id, select] = useState('0'),
    p = all[+id] ?? all[0]!
  return {
    all,
    p,
    stored,
    rows: visible(p),
    options: (
      <List
        name=""
        value={id}
        items={all.map((_, i) => String(i))}
        labels={all.map((p) => p.name)}
        on={select}
      />
    ),
  }
}
function createFrom(x: State, c: Color, name: string, kind: Token['kind'] = 'Global') {
  const v = token(uniqueName(name, x.b.tokens), c, kind, 'Custom')
  x.set(put(x.b, v))
  x.focus(v.id)
}
export function Create({ x }: { x: State }) {
  const t = useT(),
    { b, tab, page } = x,
    { options, rows } = useBooks(x)
  const kind = page === 1 ? 'Variable' : page === 2 ? 'Primitive' : 'Global'
  const add = (c: Color, name: string = hex(c)) => createFrom(x, c, name, kind)
  function batch(list: { color: Color; name?: string; role?: string }[]) {
    const tokens = b.tokens.slice()
    for (const p of list.slice(0, 256))
      tokens.push(
        token(uniqueName(p.name ?? hex(p.color), tokens), p.color, kind, p.role ?? 'Custom'),
      )
    x.set({ ...b, tokens })
    x.focus(tokens[b.tokens.length]?.id ?? '')
  }
  const local = x.items.filter((p) => !p.gradient)
  return (
    <>
      <button
        onClick={() => add(pen('foreground'), kind === 'Variable' ? 'color.custom' : 'New ' + kind)}
      >
        ＋ {t('New', '새로 만들기')} · {kind}
      </button>
      <div className="ts-row">
        <button onClick={() => add(pen('foreground'))}>{t('Foreground', '전경색')}</button>
        <button onClick={() => add(pen('background'))}>{t('Background', '배경색')}</button>
        <button onClick={() => x.pick(x.c, (c) => add(c))}>{t('Picker', '피커')}</button>
      </div>
      <div className="ts-row">
        <button
          disabled={!local.some((p) => tab.selected.includes(p.layer))}
          onClick={() => batch(local.filter((p) => tab.selected.includes(p.layer)))}
        >
          {t('Selected', '선택 객체')}
        </button>
        <button onClick={() => batch((tab.doc.harmony ?? createHarmony(x.c)).colors)}>
          {t('Harmony', '조화')}
        </button>
        <button
          onClick={() =>
            x.guard(async () => {
              const { result } = await processInput(
                currentInput(tab, 'Composite', defaults),
                defaults,
                x.signal,
                () => {},
              )
              ensure(result)
              batch(result.r.extractedColors)
            })
          }
        >
          {t('Image', '이미지')}
        </button>
      </div>
      <details>
        <summary>{t('Swatches & palettes', '견본 및 팔레트')}</summary>
        <div className="ts-dots">
          {library()
            .swatches.slice(0, 256)
            .map((s) => (
              <button key={s.id} title={s.name} onClick={() => add(s.color, s.name)}>
                <Ink c={s.color} />
              </button>
            ))}
        </div>
        {options}
        <button onClick={() => batch(rows)}>{t('From palette', '팔레트에서 생성')}</button>
      </details>
      <details>
        <summary>
          {t('Document colors', '문서 색상')} · {local.length}
        </summary>
        <Windowed
          items={local}
          row={(p) => (
            <button onClick={() => add(p.color, p.name)}>
              <Ink c={p.color} />
              {p.name} · {p.path.split(':')[0]}
            </button>
          )}
        />
      </details>
    </>
  )
}
export function Tokens({ x }: { x: State }) {
  const t = useT(),
    { b, v, set, c, r, theme: current } = x
  const [scope, change] = useState(false),
    [o, config] = useState(standard),
    [target, to] = useState('')
  const active = scope && current,
    locked = v.locked || (!!active && active.locked)
  const item = active ? r.value(v.id)! : v,
    display = active ? c : r.resolve(v.id, []).color
  const edit = (p: Partial<Token>) => set(put(b, { ...v, ...p }))
  const value = (p: Value) =>
    active ? set(overrideValue(b, active.id, v.id, p)) : edit({ color: p.color, derive: p.derive })
  const solid = (color: Color) => value({ color, derive: undefined })
  const recipe = item.derive
  const list = scale(b, v, o)
  return (
    <>
      <div className="ts-row">
        <Ink
          c={display}
          on={() => !locked && x.pick(display, solid)}
          title={t('Edit color', '색상 편집')}
        />
        <Check name={t('Lock', '잠금')} value={v.locked} on={(locked) => edit({ locked })} />
        <Check name="★" value={v.favorite} on={(favorite) => edit({ favorite })} />
      </div>
      <small>
        {t('Resolved', '계산값')} · {hex(c, true)} · {r.resolve(v.id).source} · {format(c, 'oklch')}
      </small>
      <fieldset disabled={v.locked}>
        <Field name={t('Name', '이름')} value={v.name} on={(name) => edit({ name })} />
        <List name={t('Kind', '종류')} items={kinds} value={v.kind} on={(kind) => edit({ kind })} />
        <label>
          {t('Role', '역할')}
          <input list="ts-roles" value={v.role} onChange={(e) => edit({ role: e.target.value })} />
          <datalist id="ts-roles">
            {allRoles.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </datalist>
        </label>
        <details>
          <summary>{t('Group, tags & space', '그룹, 태그 및 색상 공간')}</summary>
          <Field
            name={t('Group', '그룹')}
            value={v.category}
            max={96}
            on={(category) => edit({ category })}
          />
          <Field
            name={t('Description', '설명')}
            max={2048}
            value={v.description}
            on={(description) => edit({ description })}
          />
          <Field
            name={t('Tags', '태그')}
            value={v.tags.join(',')}
            on={(s) => edit({ tags: s ? s.split(',').slice(0, 48) : [] })}
          />
          <List
            name={t('Space', '색상 공간')}
            value={v.space}
            items={spaces}
            on={(space) => edit({ space })}
          />
        </details>
      </fieldset>
      <Check
        name={t('Override in theme', '테마별 재정의') + ' · ' + (current?.name ?? '—')}
        value={!!active}
        on={change}
      />
      <fieldset disabled={locked}>
        <label>
          HEX
          <input
            type="color"
            aria-label="HEX"
            value={hex(display)}
            onChange={(e) => solid(fromHex(e.target.value, display.a))}
          />
        </label>
        <Range name={t('Alpha', '알파')} value={display.a} on={(a) => solid({ ...display, a })} />
        <TokenList
          x={x}
          exclude={v.id}
          value={recipe?.base ?? ''}
          on={(base) =>
            base
              ? value({ color: display, derive: { op: 'Alias', amount: 0.2, base } })
              : solid(display)
          }
        />
        {recipe && (
          <>
            <List
              name={t('Derived color', '파생 색상')}
              items={operations}
              value={recipe.op}
              on={(op) =>
                value({
                  ...item,
                  derive: {
                    ...recipe,
                    op,
                    amount: 0.25,
                    other: op === 'Mix' ? recipe.base : undefined,
                  },
                })
              }
            />
            {recipe.op === 'Mix' && (
              <TokenList
                x={x}
                exclude={v.id}
                value={recipe.other ?? ''}
                on={(other) => other && value({ ...item, derive: { ...recipe, other } })}
              />
            )}
            {recipe.op !== 'Alias' && (
              <Range
                name={t('Amount', '강도')}
                value={recipe.amount}
                min={recipe.op === 'Hue Shift' ? -180 : 0}
                max={recipe.op === 'Hue Shift' ? 180 : 1}
                on={(amount) => value({ ...item, derive: { ...recipe, amount } })}
              />
            )}
            <button onClick={() => solid(display)}>
              {t('Convert to literal', '일반 색상으로 확정')}
            </button>
          </>
        )}
        {active && (
          <button onClick={() => set(overrideValue(b, active.id, v.id))}>
            {t('Reset override', '재정의 초기화')}
          </button>
        )}
      </fieldset>
      <div className="ts-row">
        <button
          onClick={() => {
            const copy = {
              ...v,
              name: uniqueName(v.name, b.tokens),
              id: uid(),
              locked: false,
              brand: undefined,
            }
            set(put(b, copy))
            x.focus(copy.id)
          }}
        >
          {t('Duplicate', '복제')}
        </button>
        <button onClick={() => x.go(3)}>
          {t('Link color', '색상 연결')} · {x.idx.affected([v.id]).refs.size}
        </button>
        <button onClick={() => x.go(11)}>{t('Usage', '사용 현황')}</button>
      </div>
      <details>
        <summary>{t('Automatic scale', '자동 색상 스케일')}</summary>
        <div>
          {list.map((o) => (
            <Ink key={o.id} c={o.color} />
          ))}
        </div>
        <Range
          name={t('Steps', '단계')}
          value={o.count}
          min={2}
          max={32}
          step={1}
          on={(count) => config({ ...o, count, at: Math.min(o.at, count - 1) })}
        />
        <Range
          name={t('Base', '기준')}
          value={o.at}
          max={o.count - 1}
          step={1}
          on={(at) => config({ ...o, at })}
        />
        {(['low', 'high', 'curve', 'reduce'] as const).map((k, i) => (
          <Range
            key={k}
            name={t(k, ['최소', '최대', '곡선', '색도 감소'][i]!)}
            value={o[k]}
            min={k === 'high' ? o.low : k === 'curve' ? 0.1 : 0}
            max={k === 'low' ? o.high : k === 'curve' ? 3 : 1}
            on={(n) => config({ ...o, [k]: n })}
          />
        ))}
        <div className="ts-row">
          <button onClick={() => set({ ...b, tokens: b.tokens.concat(list) })}>
            ＋ {t('Tokens', '토큰')}
          </button>
          <button
            onClick={() =>
              x.guard(() =>
                storePalette(
                  palette(
                    v.name,
                    'user',
                    list.map((p) => swatch(p.color, p.name, p.role)),
                  ),
                ),
              )
            }
          >
            ＋ {t('Palette', '팔레트')}
          </button>
          <button
            onClick={() =>
              set({
                ...b,
                tokens: b.tokens.concat(
                  ['Hover', 'Active', 'Disabled', 'Light', 'Dark', 'Border'].map((name, i) =>
                    derived(
                      v,
                      c,
                      uniqueName(v.name + '.' + name, b.tokens),
                      i === 2 || i === 5 ? 'Alpha' : i === 1 || i === 4 ? 'Darken' : 'Lighten',
                      [0.13, 0.2, 0.45, 0.6, 0.55, 0.25][i]!,
                    ),
                  ),
                ),
              })
            }
          >
            ＋ {t('States', '상태')}
          </button>
        </div>
      </details>
      <details>
        <summary>{t('Delete or merge', '삭제 또는 병합')}</summary>
        <TokenList
          x={x}
          value={target}
          on={to}
          exclude={v.id}
          none={t('Keep appearance', '현재 색상 유지')}
        />
        <button
          disabled={v.locked || b.tokens.length === 1}
          onClick={() =>
            x.guard(() => {
              const res = removeToken(x.d.doc, b, v.id, target || undefined)
              set(res.book, res.doc)
              x.focus(target)
            })
          }
        >
          {target
            ? t('Replace & delete', '교체 후 삭제')
            : t('Unlink & delete', '연결 해제 후 삭제')}
        </button>
      </details>
    </>
  )
}
export function Properties({ x }: { x: State }) {
  const t = useT(),
    { items, tab, idx, v, b } = x,
    [query, filter] = useState(''),
    [group, scope] = useState('All'),
    [hidden, include] = useState(false),
    [nested, groups] = useState(true)
  const tree = new LayerTree(tab.doc.layers),
    linked = idx.affected([v.id]),
    refs = new Map(b.refs.map((p) => [key(p), p]))
  const rows = items.filter((p) => {
    const l = tab.doc.layers.find((l) => l.id === p.layer),
      r = refs.get(key(p))
    return (
      (hidden || !p.hidden) &&
      (nested || !l?.parentId) &&
      (group === 'All' ||
        (group === 'Selected' &&
          (tab.selected.includes(p.layer) ||
            (l && tree.ancestors(l).some((o) => tab.selected.includes(o.id))))) ||
        (group === 'Linked' && r && linked.refs.has(r)) ||
        (group === 'Same' && hex(p.color) === hex(x.c)) ||
        (group === 'Gradient' && p.gradient)) &&
      [p.name, p.path, hex(p.color)].join(' ').toLowerCase().includes(query.toLowerCase())
    )
  })
  const state = new Set(x.checked.map(key))
  const counts = new Map<string, number>()
  for (const p of rows) counts.set(hex(p.color), (counts.get(hex(p.color)) ?? 0) + 1)
  return (
    <>
      <strong>
        {t('Object properties', '객체 속성')} · {rows.length}
      </strong>
      <List
        name={t('Scope', '범위')}
        items={['All', 'Selected', 'Linked', 'Same', 'Gradient']}
        labels={[
          t('Document', '문서'),
          t('Selected / group', '선택 및 그룹'),
          t('Linked', '연결된 색상'),
          t('Same RGB', '동일 RGB'),
          t('Gradients', '그라디언트'),
        ]}
        value={group}
        on={scope}
      />
      <Field name={t('Filter', '필터')} value={query} on={filter} />
      <div className="ts-row">
        <Check name={t('Hidden', '숨김')} value={hidden} on={include} />
        <Check name={t('Nested', '하위 그룹')} value={nested} on={groups} />
        <button onClick={() => x.choose(rows.filter((p) => !p.locked).map(key))}>
          {t('All', '전체')}
        </button>
        <button onClick={() => x.choose([])}>×</button>
      </div>
      <small>
        {x.checked.length} {t('selected', '선택')} · {items.filter((p) => p.locked).length}{' '}
        {t('locked', '잠김')} · {items.filter((p) => p.hidden).length} {t('hidden', '숨김')}
      </small>
      <Windowed
        height={275}
        items={rows}
        row={(p) => {
          const r = refs.get(key(p)),
            k = key(p)
          return (
            <label className="ts-line" title={p.name + ' · ' + p.path + ' · ' + hex(p.color, true)}>
              <input
                type="checkbox"
                disabled={p.locked}
                checked={state.has(k)}
                onChange={(e) =>
                  x.choose(e.target.checked ? [...state, k] : [...state].filter((id) => id !== k))
                }
              />
              <Ink c={p.color} />
              <span>
                {p.name} · {p.path.split(':').slice(0, 2).join(' ')}
              </span>
              {p.locked ? '🔒' : r?.type === 'color' && r.local ? '◈' : r ? '↗' : '○'} ×
              {counts.get(hex(p.color))}
            </label>
          )
        }}
      />
    </>
  )
}
export function Usage({ x }: { x: State }) {
  const t = useT(),
    { b, r, v, idx, c, set, d } = x,
    aff = idx.affected([v.id]),
    checked = x.checked.filter((p) => !p.locked),
    keys = new Set(checked.map(key))
  const refs = b.refs.filter((r) => keys.has(key(r)))
  const used = [...aff.refs],
    orphan = b.refs.filter(
      (r) =>
        !x.items.some((p) => key(p) === key(r)) ||
        !(r.type === 'color' ? x.r.tokens : x.r.globals).has(r.token),
    )
  const stats = useMemo(() => {
    const unused = b.tokens.filter(
      (p) =>
        !idx.reverse.has(p.id) &&
        !idx.refs.has(p.id) &&
        !b.themes.some((t) => t.values.some((o) => o.token === p.id)) &&
        !p.locked,
    )
    const similar = b.tokens.filter(
      (p) => p !== v && difference(c, r.resolve(p.id).color, 'OKLab') < 3,
    )
    return { unused, similar, bad: b.tokens.filter((p) => !inside(p.color, p.space)) }
  }, [b, c, idx, r, v])
  function add() {
    const doc = overlay(d.doc, x.tab.selected, c)
    const before = new Set(x.items.map(key))
    const targets = inspect(doc).filter(
      (p) => !before.has(key(p)) && p.path.startsWith('colorOverlay'),
    )
    set(bind(doc, b, targets, v), doc)
    x.choose(targets.map(key))
  }
  return (
    <>
      <div className="ts-row">
        <Ink c={c} />
        {v.name} · {hex(c, true)}
      </div>
      <small>
        {t('Layer / property / gradient', '레이어 / 속성 / 그라디언트')} · {aff.layers.size} /{' '}
        {aff.refs.size} / {b.gradients.filter((g) => aff.nodes.has(g.g.id)).length}
      </small>
      <small>
        {t('Direct / indirect', '직접 / 간접')} · {idx.refs.get(v.id)?.length ?? 0} /{' '}
        {used.length - (idx.refs.get(v.id)?.length ?? 0)} ·{' '}
        {[...aff.nodes]
          .slice(1, 9)
          .map((id) => r.tokens.get(id)?.name ?? r.globals.get(id)?.g.name)
          .join(' · ')}
      </small>
      <button
        onClick={() => x.guard(() => set(bind(d.doc, b, checked, v)))}
        disabled={!checked.some((p) => !p.gradient)}
      >
        {t('Link color', '색상 연결')} · {keys.size}
      </button>
      <button onClick={() => x.guard(add)}>
        ＋ {t('Linked color overlay on selected layers', '선택 레이어에 연결된 색상 오버레이 추가')}
      </button>
      <div className="ts-row">
        <button
          disabled={!used.length}
          onClick={() => {
            x.select([...aff.layers])
            x.choose(used.map(key))
          }}
        >
          {t('Select linked objects', '연결 객체 선택')}
        </button>
        <button
          disabled={!refs.length}
          onClick={() => {
            const a = detach(d.doc, b, keys)
            set(a.book, a.doc)
          }}
        >
          {t('Unlink color', '색상 연결 해제')}
        </button>
      </div>
      {checked[0] && (
        <button onClick={() => createFrom(x, checked[0]!.color, checked[0]!.name)}>
          {t('Convert to global', '글로벌 색상으로 변환')}
        </button>
      )}
      {refs.slice(0, 32).map((p) => (
        <div key={p.id}>
          <strong>
            {x.items.find((o) => key(o) === key(p))?.name} · {p.path.split(':')[0]}
          </strong>
          {p.type === 'color' && (
            <>
              <div className="ts-row">
                {t('Fallback', '대체 색상')} <Ink c={p.fallback} /> →{' '}
                <Ink
                  c={p.local ?? r.reference(p).color}
                  title={t('Local override', '개별 재정의')}
                  on={(color) => x.pick(color, (local) => set(link(b, [{ ...p, local }])))}
                />
                <button
                  disabled={!p.local}
                  onClick={() => set(link(b, [{ ...p, local: undefined }]))}
                >
                  {t('Reset', '초기화')}
                </button>
              </div>
              <Range
                name={t('Opacity', '불투명도')}
                value={p.opacity}
                on={(opacity) => set(link(b, [{ ...p, opacity }]))}
              />
            </>
          )}
        </div>
      ))}
      <strong>{t('Validate & clean up', '검사 및 정리')}</strong>
      <small>
        {t('Missing / gamut / similar', '누락 / 색역 초과 / 유사')} · {orphan.length} /{' '}
        {stats.bad.length} / {stats.similar.length}
      </small>
      <small>
        {stats.similar
          .slice(0, 10)
          .map((p) => (same(c, r.resolve(p.id).color) ? '= ' : '≈ ') + p.name)
          .join(', ')}
      </small>
      <button
        disabled={!orphan.length}
        onClick={() => set({ ...b, refs: b.refs.filter((p) => !orphan.includes(p)) })}
      >
        {t('Detach missing references', '누락된 연결 해제')}
      </button>
      <details>
        <summary>
          {t('Review unused', '미사용 확인')} · {stats.unused.length}
        </summary>
        <p>{stats.unused.map((p) => p.name).join(', ')}</p>
        <button
          disabled={!stats.unused.length || stats.unused.length === b.tokens.length}
          onClick={() => {
            const ids = new Set(stats.unused.map((p) => p.id))
            set({ ...b, tokens: b.tokens.filter((p) => !ids.has(p.id)) })
          }}
        >
          {t('Remove listed tokens', '목록의 토큰 제거')}
        </button>
      </details>
    </>
  )
}
export function Brand({ x }: { x: State }) {
  const t = useT(),
    { v, b, set } = x,
    { p, rows, options, stored } = useBooks(x),
    [k, choose] = useState('0')
  const sw = rows[+k] ?? rows[0],
    link = v.brand,
    source = stored.find((p) => !p.deleted && p.id === link?.palette)
  const next = source && visible(source).find((s) => s.id === link?.swatch)
  const local = link && !same(v.color, link.snapshot),
    updated = link && next && !same(next.color, link.snapshot)
  const status = !link
    ? t('Local copy', '로컬 복사본')
    : !next
      ? t('Missing source', '연결 원본 없음')
      : updated
        ? local
          ? t('Conflict', '충돌')
          : t('Update available', '업데이트 가능')
        : local
          ? t('Locally modified', '로컬 수정됨')
          : t('Linked · Up to date', '연결됨 · 최신')
  const edit = (a: Partial<Token>) => set(put(b, { ...v, ...a }))
  function brand() {
    const item = theme(uniqueName(p.name, b.themes), 'Brand')
    item.description = p.description
    for (const [i, role] of [
      'Primary',
      'Secondary',
      'Accent',
      'Background',
      'Text Primary',
      'Surface',
    ].entries()) {
      const s = rows.find((s) => s.role.toLowerCase() === role.toLowerCase()) ?? rows[i]
      if (s)
        for (const t of b.tokens)
          if (t.role === role && !t.locked && !t.derive)
            item.values.push({ token: t.id, color: s.color })
    }
    set({ ...putTheme(b, item), active: item.id })
  }
  return (
    <>
      {options}
      <button disabled={!rows.length} onClick={brand}>
        {t('Create brand theme', '브랜드 테마 생성')}
      </button>
      <strong>
        {v.name} · {status}
      </strong>
      <small>
        {t('Base definition · affected objects', '기본 정의 · 영향 객체')}{' '}
        {x.idx.affected([v.id]).layers.size}
      </small>
      <fieldset disabled={v.locked}>
        <List
          name={t('Swatch', '견본')}
          value={k}
          items={rows.map((_, i) => String(i))}
          labels={rows.map((s) => s.name)}
          on={choose}
        />
        {sw && (
          <div className="ts-row">
            <Ink c={sw.color} />
            <button onClick={() => edit({ color: sw.color, derive: undefined, brand: undefined })}>
              {t('Copy', '복사')}
            </button>
            <button
              disabled={!stored.includes(p)}
              onClick={() =>
                edit({
                  color: sw.color,
                  derive: undefined,
                  brand: { palette: p.id, swatch: sw.id, snapshot: sw.color, previous: v.color },
                })
              }
            >
              {t('Link user library', '사용자 라이브러리 연결')}
            </button>
          </div>
        )}
        {link && (
          <>
            <div className="ts-row">
              <Ink c={link.snapshot} /> → <Ink c={v.color} /> / {next && <Ink c={next.color} />}
            </div>
            <small>{t('Snapshot → project / library', '스냅숏 → 프로젝트 / 라이브러리')}</small>
            {next && (
              <div className="ts-row">
                <button
                  onClick={() =>
                    edit({
                      color: next.color,
                      derive: undefined,
                      brand: { ...link, snapshot: next.color, previous: v.color },
                    })
                  }
                >
                  {t('Accept update', '업데이트 수락')}
                </button>
                <button onClick={() => edit({ brand: { ...link, snapshot: next.color } })}>
                  {t('Keep local', '로컬 유지')}
                </button>
              </div>
            )}
            <button onClick={() => edit({ brand: undefined })}>
              {t('Disconnect', '연결 해제')}
            </button>
            {link.previous && (
              <button
                onClick={() =>
                  edit({ color: link.previous!, brand: { ...link, previous: v.color } })
                }
              >
                {t('Restore previous', '이전 값 복원')}
              </button>
            )}
          </>
        )}
      </fieldset>
      <small>
        {t(
          'Only user swatches can be linked. Theme overrides take precedence. Sample brands are examples.',
          '사용자 견본에만 연결됩니다. 테마 재정의가 우선합니다. 샘플 브랜드는 예시입니다.',
        )}
      </small>
    </>
  )
}
export function GradientPanel({ x }: { x: State }) {
  const t = useT(),
    { b, g: active, r, v, set, d, theme } = x
  const [keep, preserve] = useState(true),
    [scope, local] = useState(false),
    [selected, select] = useState<string[]>([])
  const id = active?.g.id ?? '',
    over = scope && theme
  const item = over ? active : r.globals.get(id)
  function update(fn: (p: NonNullable<typeof item>) => void) {
    if (!item) return
    const p = structuredClone(item)
    fn(p)
    if (over)
      set(
        putTheme(b, { ...over, gradients: over.gradients.filter((v) => v.g.id !== id).concat(p) }),
      )
    else set({ ...b, gradients: b.gradients.map((v) => (v.g.id === id ? p : v)) })
  }
  function add() {
    const source = x.checked.find((p) => p.gradient)?.gradient
    const g = { ...structuredClone(source ?? create()), id: uid() }
    set({ ...b, gradients: [...b.gradients, { g, stops: [] }] })
    x.gradient(g.id)
    select([])
  }
  const g = item?.g,
    actual = item && globalValue(item, r.active(), r)
  const slots = actual ? gradientSlots(actual) : []
  return (
    <>
      <button onClick={add}>
        ＋ {t('From checked gradient or new', '선택한 그라디언트 또는 새로 만들기')}
      </button>
      {item && g && (
        <>
          <List
            name={t('Shared', '공유')}
            value={id}
            items={b.gradients.map((v) => v.g.id)}
            labels={b.gradients.map((v) => v.g.name)}
            on={(id) => {
              x.gradient(id)
              select([])
            }}
          />
          <Check name={t('Keep object placement', '객체별 배치 유지')} value={keep} on={preserve} />
          <button
            disabled={!x.checked.some((p) => p.gradient)}
            onClick={() => x.guard(() => set(bind(d.doc, b, x.checked, item, keep)))}
          >
            {t('Link checked gradients', '선택한 그라디언트 연결')}
          </button>
          <Check name={t('Theme override', '테마 재정의')} value={!!over} on={local} />
          <fieldset disabled={!!over && over.locked}>
            <Field
              name={t('Name', '이름')}
              value={g.name}
              on={(s) => update((p) => (p.g.name = s))}
            />
            <List
              name={t('Type', '종류')}
              items={types}
              value={g.type}
              on={(s) => update((p) => (p.g = kind(p.g, s)))}
            />
            <List
              name={t('Interpolation', '보간')}
              items={methods}
              value={g.space}
              on={(s) => update((p) => (p.g.space = s))}
            />
            <strong>
              {v.name} · {selected.length} / {slots.length}
            </strong>
            <Windowed
              height={170}
              items={slots}
              row={(s) => {
                const l = item.stops.find((p) => p.path === s.path)
                return (
                  <div className="ts-row">
                    <input
                      type="checkbox"
                      aria-label={s.path}
                      checked={selected.includes(s.path)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...selected, s.path]
                            : selected.filter((o) => o !== s.path),
                        )
                      }
                    />
                    <Ink
                      c={s.color}
                      on={() =>
                        x.pick(s.color, (c) =>
                          update((p) => {
                            p.stops = p.stops.filter((o) => o.path !== s.path)
                            stops(p.g, (k, a) => (k === s.path ? c : a))
                          }),
                        )
                      }
                    />
                    {s.path.split(':')[0]} {l ? '↗ ' + (r.tokens.get(l.token)?.name ?? '⚠') : ''}
                  </div>
                )
              }}
            />
            <div className="ts-row">
              <button
                onClick={() =>
                  select(item.stops.filter((p) => p.token === v.id).map((p) => p.path))
                }
              >
                {t('Linked', '연결점')}
              </button>
              <button
                disabled={!selected.length}
                onClick={() =>
                  update(
                    (p) =>
                      (p.stops = p.stops
                        .filter((s) => !selected.includes(s.path))
                        .concat(
                          slots
                            .filter((s) => selected.includes(s.path))
                            .map((s) => ({ token: v.id, path: s.path, fallback: s.color })),
                        )),
                  )
                }
              >
                {t('Link', '연결')}
              </button>
              <button
                disabled={!selected.length}
                onClick={() =>
                  update((p) => {
                    p.g = actual!
                    p.stops = p.stops.filter((s) => !selected.includes(s.path))
                  })
                }
              >
                {t('Unlink', '연결 해제')}
              </button>
            </div>
            <details>
              <summary>{t('Geometry, opacity & noise', '배치, 불투명도 및 노이즈')}</summary>
              <Range
                name={t('Angle', '각도')}
                min={-180}
                max={180}
                value={g.transform.rotation}
                on={(n) => update((p) => (p.g.transform.rotation = n))}
              />
              <List
                name={t('Dither', '디더링')}
                items={dithers}
                value={g.dither.method}
                on={(s) => update((p) => (p.g.dither.method = s))}
              />
              <Range
                name={t('Roughness', '거칠기')}
                value={g.noise.roughness}
                on={(n) => update((p) => (p.g.noise.roughness = n))}
              />
              {g.colorStops.map((s, i) => (
                <Range
                  key={s.id}
                  name={t('Midpoint', '중간점') + ' ' + i}
                  min={0.01}
                  max={0.99}
                  value={s.midpoint}
                  on={(n) => update((p) => (p.g.colorStops[i]!.midpoint = n))}
                />
              ))}
              {g.opacityStops.map((s, i) => (
                <Range
                  key={s.id}
                  name={t('Opacity', '불투명도') + ' ' + i}
                  value={s.opacity}
                  on={(n) => update((p) => (p.g.opacityStops[i]!.opacity = n))}
                />
              ))}
            </details>
            {over && (
              <button
                onClick={() =>
                  set(
                    putTheme(b, {
                      ...over,
                      gradients: over.gradients.filter((g) => g.g.id !== id),
                    }),
                  )
                }
              >
                {t('Reset override', '재정의 초기화')}
              </button>
            )}
          </fieldset>
        </>
      )}
    </>
  )
}
