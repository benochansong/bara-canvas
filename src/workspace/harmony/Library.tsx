import { useState } from 'react'
import {
  builtins,
  deserialize,
  serialize,
  storePreset,
  type Shelf,
} from '../../core/chroma/harmony/presets'
import { createHarmony, protect } from '../../core/chroma/harmony/rules'
import { active, update, type Harmony } from '../../core/chroma/harmony/model'
import { Options, useT } from '../chroma/controls'
import { Strip, useNames, toggle, type Edit, Field } from './controls'
import { download } from './Tools'
export type Save = (d: Shelf) => boolean
function merge(s: Harmony, x: Harmony) {
  if (!s.colors.some((c) => c.locks.length)) return { ...x, scene: s.scene }
  const n = { ...x, mode: s.mode, space: s.space, scene: s.scene, modified: true }
  const colors = x.colors.map((c, i) => {
    const old = s.colors[i]
    if (!old?.locks.length) return c
    return { ...protect(s, old, c.color), id: c.id }
  })
  if (s.colors.slice(colors.length).some((c) => c.locks.length)) return
  return update(n, { colors })
}
export function Library({
  s,
  send,
  notice,
  data,
  save,
  recent,
}: Edit & { data: Shelf; save: Save; recent: boolean }) {
  const t = useT(),
    name = useNames(),
    [q, search] = useState(''),
    [filter, set] = useState('all')
  const all = recent ? data.recent : [...data.user, ...builtins]
  const items = ['all', 'favorites', ...new Set(all.map((x) => x.category))]
  const load = (x: Harmony) => {
    const next = merge(s, x)
    if (next) send(next)
    else notice(t('Too few slots for locked colors', '잠긴 색상 수보다 슬롯이 적습니다'))
  }
  async function read(f: File) {
    try {
      if (f.size > 2_000_000) throw Error()
      const list = deserialize(await f.text())
      let d = data
      for (const x of list) d = storePreset(d, x).data
      if (save(d)) load(d.user[0]!)
    } catch {
      notice(t('Invalid preset or size', '프리셋 또는 크기 오류'))
    }
  }
  return (
    <>
      <Field
        label={t('Harmony name', '배색 이름')}
        value={s.name}
        on={(name) => send(update(s, { name }))}
      />
      <Field
        label={t('Category', '분류')}
        value={s.category}
        on={(category) => send(update(s, { category }))}
      />
      <button onClick={() => load(createHarmony(active(s, s.base).color))}>
        {t('New', '새로 만들기')}
      </button>
      <button
        onClick={() => {
          const next = storePreset(data, s)
          if (save(next.data)) send(next.entry)
        }}
      >
        {t('Save As', '다른 이름으로 저장')}
      </button>
      <button onClick={() => download(s.name + '.bharmony', serialize(s))}>
        {t('Export preset', '프리셋 출력')}
      </button>
      <input
        type="search"
        aria-label={t('Search', '검색')}
        placeholder={t('Search harmonies', '배색 검색')}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <Options label={t('Filter', '필터')} items={items} value={filter} on={set} display={name} />
      <div className="hm-catalog">
        {all
          .filter(
            (x) =>
              (filter === 'all' ||
                filter === x.category ||
                (filter === 'favorites' && data.favorite.includes(x.id))) &&
              x.name.toLowerCase().includes(q.toLowerCase()),
          )
          .map((x, i) => (
            <div key={x.id + i}>
              <div className="hm-row">
                <button className="hm-card" onClick={() => load(x)} aria-label={x.name}>
                  {x.name}
                  <Strip s={x} equal />
                </button>
                <button
                  title={t('Favorite', '즐겨찾기')}
                  aria-pressed={data.favorite.includes(x.id)}
                  onClick={() => save({ ...data, favorite: toggle(data.favorite, x.id) })}
                >
                  ★
                </button>
              </div>
              {s.preset === x.id && (
                <>
                  <button
                    onClick={() => {
                      const next = storePreset(data, { ...x, name: x.name.slice(0, 55) + ' Copy' })
                      if (save(next.data)) load(next.entry)
                    }}
                  >
                    {t('Duplicate', '복제')}
                  </button>
                  {data.user.includes(x) && (
                    <button
                      onClick={() =>
                        save({
                          ...data,
                          user: data.user.filter((y) => y !== x),
                          favorite: data.favorite.filter((y) => y !== x.id),
                        })
                      }
                    >
                      {t('Delete', '삭제')}
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
      </div>
      <label>
        {t('Import', '가져오기')}
        <input
          type="file"
          accept=".bharmony,.bharmonypack"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void read(f)
            e.target.value = ''
          }}
        />
      </label>
      <button
        disabled={!data.user.length}
        onClick={() => download('Chroma.bharmonypack', serialize(data.user))}
      >
        {t('Export user pack', '사용자 팩 출력')}
      </button>
      <button
        onClick={() => {
          set('all')
          search('')
          save({
            ...data,
            favorite: data.favorite.filter((id) => !builtins.some((x) => x.id === id)),
          })
        }}
      >
        {t('Restore default view', '기본 목록 복원')}
      </button>
    </>
  )
}
