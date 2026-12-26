import { useState, useRef, useEffect, useMemo } from 'react'
import { type X, type Choice, Select } from './ui'
import { useT } from '../chroma/controls'
import { resize } from '../../core/chroma/grade/worker'
import { render } from '../../core/chroma/lut/sample'
import { uuid } from '../../core/chroma/lut/model'
import { Num } from '../grade/ui'
const thumbs = new WeakMap<ImageData, Map<string, ImageData>>()
function Tile({ item, image }: { item: Choice; image: ImageData }) {
  const c = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = c.current!
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      const cache = thumbs.get(image) ?? new Map<string, ImageData>()
      let pic = item.user ? undefined : cache.get(item.id)
      if (!pic) {
        pic = new ImageData(render(image.data, item.value()), image.width, image.height)
        if (cache.size >= 180) cache.delete(cache.keys().next().value!)
        cache.set(item.id, pic)
        thumbs.set(image, cache)
      }
      el.getContext('2d')!.putImageData(pic, 0, 0)
    })
    io.observe(el)
    return () => io.disconnect()
  }, [image, item])
  return <canvas width={image.width} height={image.height} ref={c} />
}
export function Browser({
  x,
  hover,
  folder,
  setFolder,
}: {
  x: X
  hover: (i?: Choice) => void
  folder: string
  setFolder: (f: string) => void
}) {
  const tr = useT(),
    [q, find] = useState(''),
    [filter, group] = useState('All'),
    [width, size] = useState(91),
    [sort, order] = useState(false),
    [title, name] = useState('')
  const { lib, guard, list } = x,
    thumb = useMemo(() => resize(x.image, 128, 80), [x.image])
  const user = x.checks.filter((i) => i.user),
    ids = x.checks.map((i) => i.id),
    rows = list.filter((item) => {
      if (
        ![item.name, item.category, item.keywords].join(' ').toLowerCase().includes(q.toLowerCase())
      )
        return false
      if (filter === 'Trash') return item.deleted
      if (item.deleted) return false
      switch (filter) {
        case 'All':
          return true
        case 'Library':
          return item.user
        case 'Recent':
          return lib.recent.includes(item.id)
        case 'Favorites':
          return lib.stars.includes(item.id)
        case 'Project':
          return item.id.startsWith('project/')
        case 'Creative':
          return item.id.startsWith('preset/')
        case 'Imported':
          return item.user && item.id.startsWith('import/')
        default:
          return item.category === filter || '▸ ' + item.folder === filter
      }
    })
  if (sort) rows.sort((a, b) => a.name.localeCompare(b.name))
  else if (filter === 'Recent')
    rows.sort((a, b) => lib.recent.indexOf(a.id) - lib.recent.indexOf(b.id))
  const picked = (item: Choice) =>
    guard(async () => {
      if (item.deleted) return
      hover()
      if (item.user || item.id.startsWith('project/')) x.load(item.value())
      else x.replace(item.value().stack[0]!.table)
      await x.save({ recent: [item.id, ...lib.recent.filter((k) => k !== item.id)].slice(0, 32) })
    })
  const update = (del: boolean) =>
    guard(() =>
      x.save({ items: lib.items.map((k) => (ids.includes(k.id) ? { ...k, deleted: del } : k)) }),
    )
  return (
    <aside className="lt-browser">
      <div className="cg-row">
        <strong>
          {tr('LUT Browser', 'LUT 탐색기')} · {rows.length}
        </strong>
        <button onClick={() => order(!sort)} aria-pressed={sort}>
          A–Z
        </button>
      </div>
      <Select
        label={tr('Collection', '컬렉션')}
        list={[
          ...new Set([
            'All',
            'Favorites',
            'Recent',
            'Library',
            'Project',
            'Creative',
            'Technical',
            'Imported',
            'Trash',
            ...lib.folders.map((f) => '▸ ' + f),
            ...list.filter((i) => !i.user).map((i) => i.category),
          ]),
        ]}
        v={filter}
        on={group}
      />
      <input
        aria-label={tr('Search LUTs', 'LUT 검색')}
        placeholder={tr('Search by name or tag', '이름 또는 태그 검색')}
        value={q}
        onChange={(e) => find(e.target.value)}
      />
      <details>
        <summary>
          {tr('Manage library', '라이브러리 관리')} · {ids.length}
        </summary>
        <Num
          name={tr('Thumbnail', '썸네일')}
          v={width}
          min={75}
          max={170}
          step={1}
          on={size}
          reset={91}
        />
        <div className="cg-row">
          <input
            placeholder={tr('Folder', '폴더')}
            aria-label={tr('Folder', '폴더')}
            value={title}
            maxLength={80}
            onChange={(e) => name(e.target.value)}
          />
          <button
            disabled={!title.trim()}
            onClick={() =>
              guard(async () => {
                await x.save({ folders: [...new Set([...lib.folders, title.trim()])] })
                setFolder(title.trim())
                name('')
              })
            }
          >
            ＋
          </button>
        </div>
        <div className="cg-row">
          <Select
            list={['', ...lib.folders]}
            label={tr('Save folder', '저장 폴더')}
            v={folder}
            on={setFolder}
          />
          <button
            disabled={!user.length}
            onClick={() =>
              guard(() =>
                x.save({
                  items: lib.items.map((k) => (ids.includes(k.id) ? { ...k, folder } : k)),
                }),
              )
            }
          >
            {tr('Move', '이동')}
          </button>
          <button
            disabled={user.length !== 1 || !!user[0]?.deleted}
            onClick={() =>
              guard(() =>
                x.save({
                  items: lib.items.map((k) =>
                    k.id === user[0]?.id ? { ...k, value: x.value } : k,
                  ),
                }),
              )
            }
          >
            {tr('Update selected', '선택 항목 갱신')}
          </button>
          <button disabled={!user.length} onClick={() => update(filter !== 'Trash')}>
            {filter === 'Trash' ? tr('Restore', '복구') : tr('Trash', '휴지통')}
          </button>
          <button
            disabled={!ids.length}
            onClick={() =>
              guard(() =>
                x.save({
                  items: [
                    ...lib.items,
                    ...x.checks.map((k) => ({
                      id: uuid(),
                      value: k.value(),
                      folder,
                      deleted: false,
                    })),
                  ],
                }),
              )
            }
          >
            {tr('Duplicate', '복제')}
          </button>
          <button onClick={() => x.choose([])}>{tr('Clear', '선택 해제')}</button>
        </div>
      </details>
      <div
        className="lt-tiles"
        style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(' + width + 'px,1fr))' }}
        onMouseLeave={() => hover()}
      >
        {rows.map((item) => (
          <div
            className="lt-tile"
            key={item.id}
            draggable
            onDragStart={(e) => e.dataTransfer.setData('application/x-bara-lut', item.id)}
            onMouseEnter={() => !item.deleted && hover(item)}
            onMouseLeave={() => hover()}
          >
            <button
              className="lt-pick"
              aria-label={item.name}
              aria-pressed={x.t.name === item.name}
              title={item.name + ' · ' + (item.keywords ?? item.category)}
              disabled={item.deleted}
              onClick={() => picked(item)}
            >
              <Tile item={item} image={thumb} />
              <span>{item.name}</span>
            </button>
            <input
              type="checkbox"
              aria-label={tr('Select ', '선택 ') + item.name}
              checked={ids.includes(item.id)}
              onChange={(e) =>
                x.choose(e.target.checked ? [...ids, item.id] : ids.filter((id) => id !== item.id))
              }
            />
            <button
              className="lt-star"
              aria-label={tr('Favorite ', '즐겨찾기 ') + item.name}
              onClick={() =>
                guard(() =>
                  x.save({
                    stars: lib.stars.includes(item.id)
                      ? lib.stars.filter((id) => id !== item.id)
                      : [...lib.stars, item.id],
                  }),
                )
              }
            >
              {lib.stars.includes(item.id) ? '★' : '☆'}
            </button>
          </div>
        ))}
      </div>
    </aside>
  )
}
export function Strip({ x }: { x: X }) {
  const tr = useT(),
    a = x.value.stack,
    i = x.idx
  function move(j: number) {
    const list = a.slice()
    list.splice(j, 0, ...list.splice(i, 1))
    x.set({ ...x.value, stack: list })
    x.pick(j)
  }
  return (
    <div
      className="lt-strip"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const k = e.dataTransfer.getData('application/x-bara-lut')
        const row = x.list.find((v) => v.id === k)
        if (!row || row.deleted || a.length >= 16) return
        e.preventDefault()
        x.set({ ...x.value, stack: [...a, { ...row.value().stack[0]!, id: uuid() }] })
        x.pick(a.length)
      }}
    >
      <div className="cg-row">
        <strong>{tr('LUT Stack', 'LUT 순차 적용')}</strong>
        <button
          disabled={a.length >= 16}
          onClick={() => {
            x.set({ ...x.value, stack: [...a, { ...x.step, id: uuid() }] })
            x.pick(a.length)
          }}
        >
          {tr('＋ Duplicate', '＋ 복제')}
        </button>
        <button disabled={!i} onClick={() => move(i - 1)}>
          ←
        </button>
        <button disabled={i === a.length - 1} onClick={() => move(i + 1)}>
          →
        </button>
        <button
          disabled={a.length === 1}
          onClick={() => {
            x.pick(0)
            x.set({ ...x.value, stack: a.filter((_, j) => j !== i) })
          }}
        >
          {tr('Remove', '삭제')}
        </button>
        <label>
          <input
            type="checkbox"
            checked={x.step.enabled}
            onChange={(e) => x.update({ enabled: e.target.checked })}
          />
          {tr('Enabled', '활성화')}
        </label>
      </div>
      <div>
        {a.map((s, j) => (
          <button key={s.id} aria-pressed={j === i} onClick={() => x.pick(j)}>
            {s.enabled ? '◆' : '◇'} {j + 1} · {s.table.name} · {Math.round(s.intensity * 100)}%
          </button>
        ))}
      </div>
    </div>
  )
}
