import { useState } from 'react'
import { Star, Pin, Trash2, CopyPlus, Plus, Clipboard } from 'lucide-react'
import { type Color } from '../../core/chroma/math'
import { hex, format, parse, formats } from '../../core/chroma/text'
import { identity, save, swatch, useLibrary, useChroma, configure } from '../../stores/chroma'
import { useT, Options, rgba } from './controls'
export function Transfer({ c, pick }: { c: Color; pick?: (c: Color) => void }) {
  const t = useT(),
    f = useLibrary((s) => s.prefs.format),
    [text, write] = useState<string>(),
    [msg, status] = useState('')
  const source = format(c, f)
  async function copy() {
    try {
      await navigator.clipboard.writeText(source)
      status(t('Copied', '복사됨'))
      write(undefined)
    } catch {
      status(t('Select text and press Ctrl+C', '텍스트 선택 후 Ctrl+C'))
      write(source)
    }
  }
  function insert(s: string) {
    try {
      pick?.(parse(s))
      write(undefined)
      status('')
    } catch {
      status(t('Invalid color', '올바르지 않은 색상'))
    }
  }
  return (
    <div className="bc-transfer">
      <div className="bc-line">
        <Options
          label={t('Copy format', '복사 형식')}
          value={f}
          items={formats}
          on={(format) => {
            configure({ format })
            write(undefined)
            status('')
          }}
        />
        <input
          aria-label={t('Color value', '색상값')}
          value={text ?? source}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            write(e.target.value)
            status('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && pick) insert(e.currentTarget.value)
          }}
        />
        <button title={t('Copy Color', '색상 복사')} onClick={copy}>
          <Clipboard />
        </button>
        {pick && (
          <button
            onClick={async () => {
              if (text !== undefined) return insert(text)
              try {
                insert(await navigator.clipboard.readText())
              } catch {
                status(t('Paste into the text field', '입력란에 붙여넣으세요'))
              }
            }}
          >
            {t('Paste', '붙여넣기')}
          </button>
        )}
      </div>
      {msg && <small role="status">{msg}</small>}
    </div>
  )
}
export function Library({ c, pick }: { c: Color; pick: (c: Color) => void }) {
  const { history, groups, swatches } = useLibrary(),
    t = useT()
  const [tab, setTab] = useState<'recent' | 'pin' | 'star' | 'swatch'>('recent'),
    [group, setGroup] = useState(groups[0]!.id),
    [id, select] = useState('')
  const s = swatches.find((x) => x.id === id && x.group === group),
    item = history.find((h) => identity(h.color) === id)
  const storageError = useChroma((s) => s.storageError)
  const tabs = {
    recent: t('Recent', '최근 사용'),
    pin: t('Pinned', '고정'),
    star: t('Favorites', '즐겨찾기'),
    swatch: t('Swatches', '색상 견본'),
  }
  function add(color: Color, name?: string) {
    const newId = swatch(color, group, name)
    if (newId) {
      select(newId)
      setTab('swatch')
    }
  }
  const recollect = (v: Partial<NonNullable<typeof item>>) =>
    save({ history: history.map((h) => (h === item ? { ...h, ...v } : h)) })
  return (
    <section className="bc-lib">
      <div className="bc-line">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => (
          <button
            key={k}
            aria-pressed={k === tab}
            onClick={() => {
              setTab(k)
              select('')
            }}
          >
            {tabs[k]}
          </button>
        ))}
        <button
          title={t('Add to Swatches', '색상 견본에 추가')}
          onClick={() => add(c)}
          disabled={swatches.length >= 2000}
        >
          <Plus />
        </button>
      </div>
      {tab === 'swatch' ? (
        <>
          <div className="bc-line">
            <select
              aria-label={t('Swatch group', '견본 그룹')}
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <button
              disabled={groups.length >= 100}
              onClick={() => {
                const name = prompt(t('Group name', '그룹 이름'))?.trim().slice(0, 64)
                if (name) {
                  const id = crypto.randomUUID()
                  save({ groups: [...groups, { name, id }] })
                  setGroup(id)
                }
              }}
            >
              {t('New group', '새 그룹')}
            </button>
          </div>
          <div className="bc-grid">
            {swatches
              .filter((w) => w.group === group)
              .map((w) => (
                <button
                  key={w.id}
                  aria-pressed={s === w}
                  style={{ background: rgba(w.color) }}
                  title={w.name}
                  onClick={() => {
                    select(w.id)
                    pick(w.color)
                  }}
                />
              ))}
          </div>
          {s && (
            <div className="bc-line">
              <button
                onClick={() => {
                  const name = prompt(t('Rename', '이름 바꾸기'), s.name)?.trim().slice(0, 64)
                  if (name) save({ swatches: swatches.map((w) => (w === s ? { ...w, name } : w)) })
                }}
                title={t('Rename', '이름 바꾸기')}
              >
                {s.name}
              </button>
              <select
                aria-label={t('Move swatch', '견본 이동')}
                value={group}
                onChange={(e) => {
                  const group = e.target.value
                  save({ swatches: swatches.map((w) => (w === s ? { ...w, group } : w)) })
                  setGroup(group)
                }}
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <button title={t('Duplicate', '복제')} onClick={() => add(s.color, s.name)}>
                <CopyPlus />
              </button>
              <button
                title={t('Delete', '삭제')}
                onClick={() => save({ swatches: swatches.filter((w) => w !== s) })}
              >
                <Trash2 />
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="bc-grid">
            {history
              .filter((h) => tab === 'recent' || (tab === 'pin' ? h.pinned : h.favorite))
              .map((h) => (
                <button
                  key={identity(h.color)}
                  title={hex(h.color, true)}
                  style={{ background: rgba(h.color) }}
                  aria-pressed={item === h}
                  onClick={() => {
                    select(identity(h.color))
                    pick(h.color)
                  }}
                />
              ))}
            {!history.length && (
              <small>{t('Applied colors appear here.', '적용한 색상이 여기에 표시됩니다.')}</small>
            )}
          </div>
          <div className="bc-line">
            {item && (
              <>
                <button
                  aria-pressed={item.pinned}
                  title={t('Pin', '고정')}
                  onClick={() => recollect({ pinned: !item.pinned })}
                >
                  <Pin />
                </button>
                <button
                  aria-pressed={item.favorite}
                  title={t('Favorite', '즐겨찾기')}
                  onClick={() => recollect({ favorite: !item.favorite })}
                >
                  <Star />
                </button>
                <button
                  title={t('Delete', '삭제')}
                  onClick={() => save({ history: history.filter((h) => h !== item) })}
                >
                  <Trash2 />
                </button>
              </>
            )}
            {!!history.length && (
              <button
                onClick={() => {
                  if (
                    confirm(
                      t(
                        'Clear all recent colors, including pins?',
                        '고정 항목을 포함해 최근 색상을 모두 지울까요?',
                      ),
                    )
                  )
                    save({ history: [] })
                }}
              >
                {t('Clear history', '기록 지우기')}
              </button>
            )}
          </div>
        </>
      )}
      {storageError && (
        <small role="alert">
          {t('Preferences kept for this session only', '설정이 이번 세션에만 유지됩니다')}
        </small>
      )}
    </section>
  )
}
