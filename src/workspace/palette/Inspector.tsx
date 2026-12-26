import { useState } from 'react'
import { Options, useT } from '../chroma/controls'
import { families, duplicates, describeColor } from '../../core/chroma/palette/search'
import { format, parse } from '../../core/chroma/text'
import { protectedItem, strings, visible, type Swatch } from '../../core/chroma/palette/model'
import { modify, mergeSwatches } from '../../core/chroma/palette/commands'
import { code, Line, Check, useLabel, type Props } from './common'
export function Inspector({
  p,
  selected,
  row,
  write,
  edit,
  run,
  similar,
  favorite,
  use,
  duplicate,
  remove,
  move,
}: Props & {
  similar: () => void
  favorite: () => void
  use: (v: Swatch) => void
  duplicate: () => void
  remove: () => void
  move: (n: number) => void
}) {
  const t = useT(),
    label = useLabel(),
    c = row?.c
  if (!c) return <small>{t('Choose a color or add one.', '색상을 선택하거나 추가하세요.')}</small>
  const locked = protectedItem(p, c),
    list = selected.length ? selected : [c]
  const update = (part: Partial<Swatch>) =>
    run(() =>
      write(
        modify(
          p,
          list.map((c) => c.id),
          part,
          part.locked === false,
        ),
      ),
    )
  const info = describeColor(c)
  return (
    <>
      <div className="pl-chip pl-hero">
        <div style={{ background: code(c.color) }} />
      </div>
      <h3>{c.name}</h3>
      <small>
        {p.name} · {c.colorSpace} · {list.length}
      </small>
      <div className="pl-row">
        <button onClick={() => use(c)}>{t('Use color', '색상 사용')}</button>
        <button onClick={favorite}>
          {row.favorite ? '★' : '☆'} {label('Favorite')}
        </button>
        <button disabled={locked} onClick={() => edit(c)}>
          {t('Edit', '편집')}
        </button>
      </div>
      <Line label="HEX" value={code(c.color)} on={(x) => run(() => update({ color: parse(x) }))} />
      <small>
        {format(info.v, 'rgb')}
        <br />
        {format(c.color, 'oklch')}
      </small>
      <button onClick={similar}>{t('Similar Colors', '유사 색상')}</button>
      <button onClick={() => void navigator.clipboard.writeText(code(c.color))}>
        {t('Copy HEX', 'HEX 복사')}
      </button>
      {p.scope !== 'builtin' && (
        <>
          <Line label={label('Name')} value={c.name} on={(name) => update({ name })} />
          <Line label={label('Role')} value={c.role} on={(role) => update({ role })} />
          <Line
            label={t('Tags', '태그')}
            value={c.tags.join(', ')}
            on={(x) => update({ tags: strings(x) })}
          />
          <Line
            long
            label={t('Notes', '메모')}
            value={c.description}
            on={(description) => update({ description })}
          />
          <label>
            {t('Family', '색상 분류')}
            <Options
              label={t('Family', '색상 분류')}
              items={['Auto', ...families]}
              value={c.family ?? 'Auto'}
              display={(x) => (x === 'Auto' ? label(x) + ' · ' + label(info.family) : label(x))}
              on={(x) => update({ family: x === 'Auto' ? undefined : x })}
            />
          </label>
          <Options
            label={t('Theme', '테마')}
            items={['light', 'dark', 'both'] as const}
            display={label}
            value={c.theme}
            on={(theme) => update({ theme })}
          />
          <Check value={c.locked} on={(locked) => update({ locked })}>
            {label('Lock')}
          </Check>
          <button onClick={duplicate}>{t('Duplicate', '복제')}</button>
          <button onClick={remove}>{t('Delete', '삭제')}</button>
          <button onClick={() => move(-1)}>←</button>
          <button onClick={() => move(1)}>→</button>
        </>
      )}
      <p>
        {label(info.family)} · {info.tags.filter(Boolean).join(' · ')}
      </p>
      <small>
        {c.role} · {c.description} · {c.tags.join(', ')}
      </small>
      {p.harmony && (
        <p>
          {p.harmony.rule} · {p.harmony.mode} · {c.weight}
        </p>
      )}
    </>
  )
}
export function Duplicates({ p, row, write, select, run }: Props) {
  const [ignored, ignore] = useState<string[]>([]),
    label = useLabel(),
    t = useT()
  if (!row) return null
  const d = duplicates(visible(p), row.c).filter((x) => !ignored.includes(x.c.id))
  return (
    <>
      <h3>
        {t('Matches', '중복 후보')} · {d.length}
      </h3>
      {d.slice(0, 100).map(({ c, matches }) => (
        <div className="pl-match" key={c.id}>
          <div>
            <i style={{ background: code(c.color) }} />
            {c.name}
          </div>
          <small>{matches.map(label).join(' · ')}</small>
          <button onClick={() => select([c.id])}>{t('Inspect', '확인')}</button>
          <button onClick={() => ignore([...ignored, c.id])}>{t('Ignore', '무시')}</button>
          <button onClick={() => run(() => write(mergeSwatches(p, [row.c.id, c.id])))}>
            {t('Merge', '병합')}
          </button>
        </div>
      ))}
    </>
  )
}
