import { useState } from 'react'
import { useT, Options } from '../chroma/controls'
import { check, copyItems, type Palette, type Scope } from '../../core/chroma/palette/model'
import { insert, modify, purge, groupEdit } from '../../core/chroma/palette/commands'
import { type Props, useLabel } from './common'
export function Trash({ all, commit, run }: Pick<Props, 'all' | 'commit' | 'run'>) {
  const [scope, set] = useState<Scope>('user'),
    [to, move] = useState(''),
    [confirm, ask] = useState<{ text: string; next: Palette[] }>(),
    t = useT(),
    label = useLabel()
  const data = all.filter((p) => p.scope === scope),
    dest = data.find((p) => p.id === to && !p.deleted)
  const restore = (items: Palette[]) => commit(items, scope)
  const drop = (p: Palette, id?: string) =>
    data.flatMap((x) => (x !== p ? [x] : id ? [purge(x, [id])] : []))
  const buttons = (p: Palette, title: string, fn: () => void, id?: string) => (
    <div className="pl-row" key={id ?? p.id}>
      <span>{title}</span>
      <button onClick={() => run(fn)}>{t('Restore', '복원')}</button>
      <button onClick={() => run(() => ask({ text: title, next: drop(p, id) }))}>
        {t('Purge', '영구 삭제')}
      </button>
    </div>
  )
  return (
    <div className="pl-trash">
      <h3>{label('Trash')}</h3>
      <Options
        label={t('Scope', '저장 범위')}
        items={['user', 'project'] as const}
        value={scope}
        display={label}
        on={(v) => {
          set(v)
          ask(undefined)
          move('')
        }}
      />
      <select
        value={to}
        onChange={(e) => move(e.target.value)}
        aria-label={t('Restore swatches to', '견본 복원 위치')}
      >
        <option value="">{t('Original location', '원래 위치')}</option>
        {data
          .filter((p) => !p.deleted && !p.locked)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
      {data.map((p) =>
        p.deleted ? (
          buttons(p, p.name, () =>
            restore([
              {
                ...p,
                deleted: undefined,
                name: data.some((x) => !x.deleted && x.name === p.name)
                  ? p.name.slice(0, 117) + ' (restored)'
                  : p.name,
              },
            ]),
          )
        ) : (
          <div key={p.id}>
            {p.groups
              .filter((g) => g.deleted)
              .map((g) =>
                buttons(
                  p,
                  p.name + ' / ' + g.name,
                  () => restore([groupEdit(p, g.id, { deleted: undefined })]),
                  g.id,
                ),
              )}
            {p.swatches
              .filter((s) => s.deleted)
              .map((c) =>
                buttons(
                  p,
                  p.name + ' / ' + c.name,
                  () => {
                    if (!dest || dest === p)
                      restore([
                        modify(p, [c.id], {
                          deleted: undefined,
                          ...(dest ? { groupId: null } : {}),
                        }),
                      ])
                    else restore([insert(dest, copyItems([c])), purge(p, [c.id])])
                  },
                  c.id,
                ),
              )}
          </div>
        ),
      )}
      <button
        onClick={() =>
          run(() =>
            ask({
              text: label(scope) + ' · ' + label('All'),
              next: data.filter((p) => !p.deleted).map((p) => (p.locked ? p : purge(p))),
            }),
          )
        }
      >
        {t('Empty Trash', '휴지통 비우기')}
      </button>
      {confirm && (
        <div className="pl-popup">
          <h3>{confirm.text}</h3>
          <p>
            {t(
              'Permanently delete these items and clear user library undo history?',
              '해당 항목을 영구 삭제하고 사용자 라이브러리 실행 취소 이력을 비울까요?',
            )}
          </p>
          <button onClick={() => ask(undefined)}>{t('Cancel', '취소')}</button>
          <button
            onClick={() =>
              run(() => {
                check(confirm)
                commit(confirm.next, scope, true)
                ask(undefined)
              })
            }
          >
            {t('Confirm deletion', '삭제 확정')}
          </button>
        </div>
      )}
    </div>
  )
}
