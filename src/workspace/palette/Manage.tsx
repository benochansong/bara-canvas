import { useState } from 'react'
import { spaces } from '../../core/chroma/math'
import {
  check,
  copyPalette,
  folder,
  palette,
  protectedItem,
  revise,
  strings,
  type Palette,
  type Scope,
} from '../../core/chroma/palette/model'
import {
  groupEdit,
  cloneGroup,
  deleteGroup,
  mergePalettes,
  modify,
  reorder,
  split,
  subtree,
} from '../../core/chroma/palette/commands'
import { Options, useT } from '../chroma/controls'
import { Line, Check, useLabel, target, type Props } from './common'
export function NewPalette({
  close,
  commit,
  run,
  scope,
}: Pick<Props, 'commit' | 'run'> & { scope: Scope; close: () => void }) {
  const [p, set] = useState(() => palette('', scope)),
    t = useT(),
    label = useLabel()
  return (
    <div className="pl-popup">
      <h3>{t('New Palette', '새 팔레트')}</h3>
      <input
        autoFocus
        aria-label={t('Palette name', '팔레트 이름')}
        placeholder={t('Palette name', '팔레트 이름')}
        maxLength={128}
        value={p.name}
        onChange={(e) => set({ ...p, name: e.target.value })}
      />
      <Line
        label={t('Description', '설명')}
        value={p.description}
        on={(description) => set({ ...p, description })}
      />
      <Line
        label={t('Category', '분류')}
        value={p.category}
        on={(category) => set({ ...p, category })}
      />
      <Line
        label={t('Tags', '태그')}
        value={p.tags.join(', ')}
        on={(x) => set({ ...p, tags: strings(x) })}
      />
      <Options
        label={t('Scope', '저장 범위')}
        items={['user', 'project'] as const}
        display={label}
        value={p.scope as Scope}
        on={(scope) => set({ ...p, scope })}
      />
      <Options
        label={label('Space')}
        items={spaces}
        value={p.space}
        on={(space) => set({ ...p, space })}
      />
      <Check value={p.brand} on={(brand) => set({ ...p, brand })}>
        {t('Brand library', '브랜드 색상')}
      </Check>
      <button onClick={close}>{t('Cancel', '취소')}</button>
      <button
        className="pl-primary"
        disabled={!p.name.trim()}
        onClick={() =>
          run(() => {
            commit([{ ...p, name: p.name.trim() }], p.scope as Scope)
            close()
          })
        }
      >
        {t('Create', '만들기')}
      </button>
    </div>
  )
}
export function Manage({ p, commit, write, all, selected, run }: Props) {
  const t = useT(),
    label = useLabel(),
    [other, set] = useState('')
  const builtin = p.scope === 'builtin',
    scope = builtin ? 'user' : (p.scope as Scope)
  const change = (part: Partial<Palette>) =>
    run(() => write(revise(p, part, part.locked === false)))
  return (
    <>
      <h3>{p.name}</h3>
      <small>
        {p.description} · {label(p.scope)}
      </small>
      <button
        onClick={() => commit([copyPalette(p, 'user', (p.name + ' Copy').slice(0, 128))], 'user')}
      >
        {t('Duplicate Palette', '팔레트 복제')}
      </button>
      <button onClick={() => commit([copyPalette(p, 'project')], 'project')}>
        {t('Copy to project', '프로젝트로 복사')}
      </button>
      {builtin ? (
        <p>
          {t(
            'Built-in palettes are read only. Duplicate to edit.',
            '기본 팔레트는 복제 후 편집하세요.',
          )}
        </p>
      ) : (
        <>
          <Check value={p.locked} on={(locked) => change({ locked })}>
            {t('Lock palette', '팔레트 잠금')}
          </Check>
          <Check value={p.favorite} on={(favorite) => change({ favorite })}>
            {t('Favorite palette', '팔레트 즐겨찾기')}
          </Check>
          <Line
            label={t('Palette name', '팔레트 이름')}
            value={p.name}
            on={(name) => change({ name })}
          />
          <Line
            label={t('Category', '분류')}
            value={p.category}
            on={(category) => change({ category })}
          />
          <Line
            label={t('Description', '설명')}
            value={p.description}
            long
            on={(description) => change({ description })}
          />
          <Line
            label={t('Tags', '태그')}
            value={p.tags.join(', ')}
            on={(x) => change({ tags: strings(x) })}
          />
          <Check value={p.brand} on={(brand) => change({ brand })}>
            {t('Brand library', '브랜드 색상')}
          </Check>
          {p.brand && (
            <>
              <Line
                label={t('Usage guide', '사용 가이드')}
                long
                value={p.guide}
                on={(guide) => change({ guide })}
              />
              <Line
                label={t('Application example', '적용 예시')}
                long
                value={p.example}
                on={(example) => change({ example })}
              />
            </>
          )}
          <select
            aria-label={t('Merge source', '병합 원본')}
            value={other}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">{t('Choose palette', '팔레트 선택')}</option>
            {all
              .filter((a) => a !== p && !a.deleted)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          <button
            disabled={!other}
            onClick={() =>
              run(() =>
                write(
                  mergePalettes(
                    p,
                    all.find((x) => x.id === other)!,
                  ),
                ),
              )
            }
          >
            {t('Merge Palettes', '팔레트 병합')}
          </button>
          <button
            disabled={!selected.length}
            onClick={() =>
              run(() => {
                const [a, b] = split(
                  p,
                  selected.map((c) => c.id),
                  (p.name + ' II').slice(0, 128),
                  scope,
                )
                commit([b, a], scope)
              })
            }
          >
            {t('Split selection', '선택 분리')}
          </button>
          <button onClick={() => change({ deleted: Date.now() })}>
            {t('Delete Palette', '팔레트 삭제')}
          </button>
        </>
      )}
      {p.guide && <p>{p.guide}</p>}
      {p.example && <p>{p.example}</p>}
    </>
  )
}
export function Groups({ p, group, setGroup, write, run, select, drop, selected }: Props) {
  const t = useT(),
    label = useLabel(),
    [to, set] = useState(''),
    [name, rename] = useState('')
  const g = p.groups.find((x) => x.id === group && !x.deleted),
    id = to || null
  const change = (fn: () => Palette) => run(() => write(fn()))
  const children = (parent: string | null, depth = 0): React.ReactNode =>
    p.groups
      .filter((x) => !x.deleted && x.parent === parent)
      .map((x) => (
        <div key={x.id} style={{ marginLeft: depth < 6 ? 10 : 0 }}>
          <div className="pl-row">
            <button onClick={() => change(() => groupEdit(p, x.id, { folded: !x.folded }))}>
              {x.folded ? '▸' : '▾'}
            </button>
            <button
              aria-pressed={group === x.id}
              onDragOver={(e) => target(e, !protectedItem(p, x), true)}
              onDrop={(e) => drop(e, p, x.id)}
              onClick={() => setGroup(x.id)}
            >
              {x.favorite ? '★ ' : ''}
              {x.name}
              {x.locked ? ' ▣' : ''}
            </button>
          </div>
          {!x.folded && children(x.id, depth + 1)}
        </div>
      ))
  return (
    <>
      <h3>{label('Groups')}</h3>
      <button onClick={() => setGroup(null)}>{label('Root')}</button>
      {children(null)}
      <div className="pl-row">
        <input
          aria-label={t('New group name', '새 그룹 이름')}
          placeholder={t('New group name', '새 그룹 이름')}
          value={name}
          maxLength={128}
          onChange={(e) => rename(e.target.value)}
        />
        <button
          onClick={() =>
            change(() => {
              check(name.trim() && (!g || !protectedItem(p, g)), 'locked')
              const next = folder(name, group)
              rename('')
              return revise(p, { groups: [...p.groups, next] })
            })
          }
        >
          {t('New Group', '새 그룹')}
        </button>
      </div>
      <select
        aria-label={t('Destination group', '대상 그룹')}
        value={to}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">{label('Root')}</option>
        {p.groups
          .filter((x) => !x.deleted && x !== g)
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
      </select>
      <button
        disabled={!selected.length}
        onClick={() =>
          change(() =>
            modify(
              p,
              selected.map((c) => c.id),
              { groupId: id },
            ),
          )
        }
      >
        {t('Move swatches', '견본 이동')}
      </button>
      {g && (
        <>
          <Line
            label={t('Group name', '그룹 이름')}
            value={g.name}
            on={(name) => change(() => groupEdit(p, g.id, { name }))}
          />
          <Check value={g.locked} on={(locked) => change(() => groupEdit(p, g.id, { locked }))}>
            {label('Lock')}
          </Check>
          <Check
            value={g.favorite}
            on={(favorite) => change(() => groupEdit(p, g.id, { favorite }))}
          >
            {label('Favorite')}
          </Check>
          <button
            onClick={() =>
              select(
                subtree(p, g.id)
                  .swatches.filter((c) => !c.deleted)
                  .map((c) => c.id),
              )
            }
          >
            {t('Select group', '그룹 선택')}
          </button>
          <button onClick={() => change(() => groupEdit(p, g.id, { parent: id }))}>
            {t('Move group', '그룹 이동')}
          </button>
          <button onClick={() => change(() => cloneGroup(p, g.id))}>
            {t('Duplicate group', '그룹 복제')}
          </button>
          {[-1, 1].map((n) => (
            <button
              key={n}
              disabled={protectedItem(p, g)}
              onClick={() =>
                change(() => revise(p, { groups: reorder(p.groups, p.groups.indexOf(g), n) }))
              }
            >
              {n < 0 ? '↑' : '↓'}
            </button>
          ))}
          <h3>{t('Delete group', '그룹 삭제')}</h3>
          <button onClick={() => change(() => deleteGroup(p, g.id, g.parent))}>
            {t('Keep children', '내용 유지')}
          </button>
          <button onClick={() => change(() => deleteGroup(p, g.id, id))}>
            {t('Merge into destination', '대상으로 병합')}
          </button>
          <button onClick={() => change(() => deleteGroup(p, g.id))}>
            {t('Trash subtree', '내용도 삭제')}
          </button>
        </>
      )}
    </>
  )
}
