import { LayerTree } from '../../core/layer/tree'
import { useState, useEffect } from 'react'
import { categories, presets, convert, conversions, install } from '../../core/chroma/theme/catalog'
import {
  theme,
  uid,
  uniqueName,
  putTheme,
  modes,
  type Theme,
  type Book,
  ensure,
} from '../../core/chroma/theme/model'
import {
  merge,
  decode,
  output,
  types,
  formats,
  type Type,
  portable,
} from '../../core/chroma/theme/files'
import { persist, empty, type Library } from '../../core/chroma/theme/library'
import { useT } from '../chroma/controls'
import { download } from '../harmony/Tools'
import { Field, Ink, List, Check, type State } from './ui'
export function Shelf({ x }: { x: State }) {
  const t = useT(),
    { b, r, set } = x,
    [group, filter] = useState(categories[0]!),
    [sort, order] = useState('All')
  const titles = b.themes
    .slice()
    .sort((a, b) => (sort === 'Recent' ? b.updatedAt - a.updatedAt : 0))
    .filter((v) => sort !== '★' || v.favorite)
  return (
    <>
      <strong>
        {t('Theme collections', '테마 컬렉션')} · {b.themes.length}
      </strong>
      <List
        name={t('Show', '보기')}
        value={sort}
        items={['All', 'Recent', '★']}
        labels={[t('All', '전체'), t('Recent themes', '최근 테마'), '★']}
        on={order}
      />
      <div className="ts-themes">
        {titles.map((v) => (
          <button
            key={v.id}
            title={v.description || v.name}
            aria-pressed={b.active === v.id}
            onClick={() => set({ ...b, active: v.id })}
          >
            <span>
              {v.id === b.defaultTheme ? '◆ ' : ''}
              {v.favorite ? '★ ' : ''}
              {v.name}
            </span>
            <div>
              {b.tokens.slice(0, 7).map((p) => (
                <Ink key={p.id} c={r.resolve(p.id, [v.id]).color} />
              ))}
            </div>
          </button>
        ))}
      </div>
      <List name={'BARA · ' + presets.length} value={group} items={categories} on={filter} />
      {presets
        .filter((p) => p.category === group)
        .map((p) => (
          <button key={p.name} className="ts-line" onClick={() => set(install(b, p))}>
            <span>{p.name}</span>
            <div>
              {p.colors.map((v, i) => (
                <Ink key={i} c={v} />
              ))}
            </div>
          </button>
        ))}
    </>
  )
}
export function Manager({ x }: { x: State }) {
  const t = useT(),
    { b, set, theme: v, tab } = x,
    [mode, choose] = useState<(typeof conversions)[number]>('Dark'),
    [keep, protect] = useState(true)
  function update(p: Partial<Theme>) {
    if (v) set(putTheme(b, { ...v, ...p }))
  }
  function scope(clear = false) {
    const tree = new LayerTree(tab.doc.layers),
      ids = tab.selected.filter(
        (id) => tree.allowed(tree.get(id)) && !x.items.some((p) => p.layer === id && p.locked),
      )
    const scopes = b.scopes.filter((s) => !ids.includes(s.layer))
    if (!clear && v)
      for (const layer of ids)
        scopes.push({
          layer,
          theme: v.id,
          kind: tab.doc.layers.find((l) => l.id === layer)?.type === 'group' ? 'Group' : 'Layer',
        })
    set({ ...b, scopes, active: clear ? b.active : (tab.doc.themeBook?.active ?? b.defaultTheme) })
  }
  const others = b.themes.filter((o) => o.id !== b.active)
  return (
    <>
      <div className="ts-row">
        <button
          onClick={() => {
            const next = theme(uniqueName('Theme', b.themes))
            set({ ...putTheme(b, next), active: next.id })
          }}
        >
          {t('New theme', '새 테마')}
        </button>
        <button
          disabled={!v}
          onClick={() => {
            if (v) {
              const next = {
                ...structuredClone(v),
                id: uid(),
                name: uniqueName(v.name, b.themes),
                locked: false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              }
              set({ ...putTheme(b, next), active: next.id })
            }
          }}
        >
          {t('Duplicate', '복제')}
        </button>
        <button disabled={!b.defaultTheme} onClick={() => set({ ...b, active: b.defaultTheme })}>
          {t('Default', '기본값')}
        </button>
      </div>
      {v && (
        <>
          <div className="ts-row">
            <Check name={t('Lock', '잠금')} value={v.locked} on={(locked) => update({ locked })} />
            <Check name="★" value={v.favorite} on={(favorite) => update({ favorite })} />
            <button onClick={() => set({ ...b, defaultTheme: v.id })}>
              {t('Set default', '기본 테마 지정')}
            </button>
          </div>
          <fieldset disabled={v.locked}>
            <Field name={t('Name', '이름')} value={v.name} on={(name) => update({ name })} />
            <Field
              name={t('Guide', '사용 가이드')}
              value={v.description}
              on={(description) => update({ description })}
              max={2048}
            />
            <Field
              name={t('Notes', '메모')}
              value={v.notes}
              on={(notes) => update({ notes })}
              max={2048}
            />
            <List
              name={t('Mode', '모드')}
              items={modes}
              value={v.mode}
              on={(mode) => update({ mode })}
            />
            <List
              name={t('Inheritance', '테마 상속')}
              items={['', ...others.map((t) => t.id)]}
              labels={['—', ...others.map((t) => t.name)]}
              value={v.parent ?? ''}
              on={(id) => update({ parent: id || undefined })}
            />
            <div className="ts-row">
              <button onClick={() => update({ values: [], gradients: [], parent: undefined })}>
                {t('Reset overrides', '재정의 초기화')} · {v.values.length}
              </button>
              <button
                disabled={others.some((o) => o.parent === v.id && o.locked)}
                onClick={() =>
                  set({
                    ...b,
                    themes: others.map((o) => (o.parent === v.id ? { ...o, parent: v.parent } : o)),
                    active: v.parent ?? others[0]?.id,
                    defaultTheme: v.id === b.defaultTheme ? others[0]?.id : b.defaultTheme,
                    scopes: b.scopes.filter((s) => s.theme !== v.id),
                  })
                }
              >
                {t('Delete', '삭제')}
              </button>
            </div>
          </fieldset>
          <strong>
            {t('Scope', '범위')} · {tab.selected.length}
          </strong>
          <div className="ts-row">
            <button onClick={() => scope()}>
              {t('Only selected layers / groups', '선택 레이어 및 그룹만')}
            </button>
            <button onClick={() => scope(true)}>{t('Inherit document', '문서 상속')}</button>
          </div>
          {b.scopes.map((s) => (
            <small key={s.layer}>
              {tab.doc.layers.find((l) => l.id === s.layer)?.name} → {x.r.themes.get(s.theme)?.name}
            </small>
          ))}
        </>
      )}
      <strong>{t('Automatic conversion', '자동 테마 변환')}</strong>
      <List name={t('Target', '대상')} value={mode} items={conversions} on={choose} />
      <Check name={t('Keep brand colors', '브랜드 색상 유지')} value={keep} on={protect} />
      <button onClick={() => set(convert(b, mode, keep))}>
        {t('Create variation', '변형 테마 만들기')}
      </button>
      <small>
        {t(
          'Use Global Colors to override individual roles. Document appearance only.',
          '글로벌 색상에서 개별 역할을 재정의합니다. 문서에만 적용됩니다.',
        )}
      </small>
    </>
  )
}
export function Vault({ x }: { x: State }) {
  const t = useT(),
    [lib, show] = useState<Library>(empty),
    [back, history] = useState<Book[][]>([]),
    [ready, enable] = useState(false)
  useEffect(() => {
    let ok = true
    persist()
      .then((v) => {
        if (ok) {
          show(v)
          enable(true)
        }
      })
      .catch(() => enable(false))
    return () => {
      ok = false
    }
  }, [])
  async function save(items: Book[], undo = false) {
    const next = await persist({ ...lib, items })
    history(undo ? back.slice(1) : [lib.items, ...back.slice(0, 8)])
    show(next)
  }
  return (
    <details>
      <summary>
        {t('User library', '사용자 라이브러리')} · {lib.items.length}
      </summary>
      <small>
        {t(
          'Independent of document undo and cancellation',
          '문서 실행 취소 및 취소와 독립적으로 저장됩니다',
        )}
      </small>
      <div className="ts-row">
        <button
          disabled={!ready}
          onClick={() =>
            x.guard(() =>
              save([
                { ...portable(x.b), name: x.theme?.name ?? x.b.name, id: uid() },
                ...lib.items,
              ]),
            )
          }
        >
          {t('Save collection', '컬렉션 저장')}
        </button>
        <button disabled={!back.length} onClick={() => x.guard(() => save(back[0]!, true))}>
          {t('Undo library', '라이브러리 실행 취소')}
        </button>
      </div>
      {lib.items.map((o) => (
        <div key={o.id} className="ts-row">
          <button onClick={() => x.guard(() => x.set(merge(x.b, o)))}>{o.name} +</button>
          <button onClick={() => x.guard(() => save(lib.items.filter((v) => v !== o)))}>
            {t('Remove', '삭제')}
          </button>
        </div>
      ))}
    </details>
  )
}
export function Transfer({ x }: { x: State }) {
  const t = useT(),
    { b } = x,
    [type, choose] = useState<Type>('btheme'),
    [f, format] = useState<(typeof formats)[number]>('HEX'),
    [all, many] = useState(false),
    [flat, bake] = useState(false),
    [group, groupBy] = useState('*'),
    [id, select] = useState(b.active ?? '')
  const groups = [...new Set(b.tokens.map((t) => t.category))]
  const native = type.startsWith('b')
  return (
    <>
      <List name={t('Format', '형식')} items={types} value={type} on={choose} />
      {type !== 'bthemepack' && (
        <List
          name={t('Theme', '테마')}
          items={['', ...b.themes.map((s) => s.id)]}
          labels={['—', ...b.themes.map((s) => s.name)]}
          value={id}
          on={select}
        />
      )}
      {native ? (
        <Check name={t('Flatten references', '참조를 최종 색상으로 변환')} value={flat} on={bake} />
      ) : (
        <>
          {types.indexOf(type) < 10 && type !== 'DTCG' && (
            <List name={t('Color', '색상')} value={f} items={formats} on={format} />
          )}
          <Check name={t('All themes', '모든 테마')} value={all} on={many} />
          <List
            name={t('Group', '그룹')}
            items={['*', ...groups]}
            value={group}
            labels={[t('All', '전체'), ...groups.map((v) => v || '—')]}
            on={groupBy}
          />
          <small>
            {t(
              'Flattened values. HEX rounds to 8 bits. CSS approximates supported gradients. Three.js omits alpha.',
              '최종 색상으로 변환됩니다. HEX는 8비트이며 CSS는 지원되는 그라디언트를 근사합니다. Three.js는 알파를 제외합니다.',
            )}
          </small>
        </>
      )}
      <button
        onClick={() =>
          x.guard(() => {
            ensure(type !== 'btheme' || id)
            const file = output(b, type, f, id, all, group === '*' ? undefined : group, flat)
            download('BARA-Colors.' + file.ext, file.data)
          })
        }
      >
        {t('Export tokens', '토큰 내보내기')}
      </button>
      <strong>{t('Import', '가져오기')}</strong>
      <input
        aria-label={t('Import', '가져오기')}
        type="file"
        accept=".btheme,.bthemepack,.btokens,.json,.js,.ts,.css,.scss"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file)
            void x.guard(async () => {
              ensure(file.size <= 32 * 1024 ** 2)
              const next = merge(b, decode(await file.text()))
              x.set(next)
              x.focus(next.tokens[b.tokens.length]?.id ?? '')
            })
        }}
      />
      <small>
        {t(
          'Native files preserve IDs internally. Static color values only for external imports. No script execution.',
          '전용 파일은 내부 참조를 보존합니다. 외부 파일에서 정적 색상값만 읽으며 스크립트는 실행하지 않습니다.',
        )}
      </small>
    </>
  )
}
