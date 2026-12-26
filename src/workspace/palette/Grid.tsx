import { useEffect, useRef, useState } from 'react'
import { format } from '../../core/chroma/text'
import type { Preferences } from '../../core/chroma/palette/storage'
import { describeColor, type Row } from '../../core/chroma/palette/search'
import { code, type Props, target } from './common'
import { useT } from '../chroma/controls'
export function Grid({
  rows,
  prefs,
  ids,
  onClick,
  drag,
  edit,
  drop,
  context,
  scores,
}: Pick<Props, 'drop' | 'edit'> & {
  rows: Row[]
  prefs: Preferences
  ids: string[]
  onClick: (r: Row, e: React.MouseEvent | React.KeyboardEvent) => void
  drag: (r: Row) => void
  context: (e: React.MouseEvent, r: Row) => void
  scores?: Map<string, number>
}) {
  const ref = useRef<HTMLDivElement>(null),
    [box, measure] = useState({ width: 600, height: 500 }),
    [top, scroll] = useState(0),
    t = useT()
  const { view, size, fields } = prefs,
    detail = view === 'List',
    small = view === 'Compact' || view === 'Strip'
  const cols = detail ? 1 : Math.max(1, Math.floor((box.width - 12) / (size + 8)))
  const height = detail
    ? 64
    : small
      ? view === 'Strip'
        ? 155
        : size
      : Math.max(48, size * 0.58) +
        15 +
        fields.filter((x) => !['Favorite', 'Lock'].includes(x)).length * 17 +
        (scores ? 18 : 0)
  const max = Math.ceil(rows.length / cols) * height
  const start = Math.max(0, Math.floor(Math.min(top, max) / height) - 2) * cols
  const end = start + (Math.ceil(box.height / height) + 5) * cols
  useEffect(() => {
    const el = ref.current!
    const obs = new ResizeObserver(() =>
      measure({ width: el.clientWidth, height: el.clientHeight }),
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  const chosen = new Set(ids)
  return (
    <div
      className={'pl-grid ' + view}
      ref={ref}
      onScroll={(e) => scroll(e.currentTarget.scrollTop)}
      role="listbox"
      aria-multiselectable="true"
      aria-label={t('Swatches', '색상 견본')}
    >
      {!rows.length && <p>{t('No matching colors', '일치하는 색상 없음')}</p>}
      <div style={{ height: max, position: 'relative' }}>
        {rows.slice(start, end).map((r, j) => {
          const i = start + j,
            { p, c } = r,
            v = describeColor(c).v,
            score = scores?.get(c.id)
          const info = fields.flatMap((k) =>
            k === 'HEX'
              ? [code(c.color)]
              : k === 'Name'
                ? [c.name]
                : k === 'Role'
                  ? [c.role]
                  : k === 'Alpha'
                    ? [Math.round(v.a * 100) + '%']
                    : k === 'RGB'
                      ? [format(v, 'rgb')]
                      : k === 'HSL'
                        ? [format(v, 'hsl')]
                        : k === 'OKLCH'
                          ? [format(v, 'oklch')]
                          : [],
          )
          const label = c.name + ' · ' + code(c.color) + ' · ' + p.name
          return (
            <button
              key={c.id}
              aria-label={label}
              role="option"
              aria-selected={chosen.has(c.id)}
              data-at={i}
              title={[label, ...info].join('\n')}
              draggable
              style={{
                left: ((i % cols) * 100) / cols + '%',
                top: Math.floor(i / cols) * height,
                height: height - (view === 'Strip' ? 0 : 7),
                width: 'calc(' + 100 / cols + '% - ' + (view === 'Strip' ? 0 : 6) + 'px)',
              }}
              onClick={(e) => onClick(r, e)}
              onDoubleClick={() => edit(c)}
              onContextMenu={(e) => context(e, r)}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'copyMove'
                e.dataTransfer.setData('text/plain', code(c.color))
                drag(r)
              }}
              onDragOver={(e) => target(e, !r.locked, e.ctrlKey)}
              onDrop={(e) => drop(e, p, c.groupId, c.id)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                const to = (
                  {
                    ArrowRight: i + 1,
                    ArrowLeft: i - 1,
                    ArrowUp: i - cols,
                    ArrowDown: i + cols,
                    Home: 0,
                    End: rows.length - 1,
                  } as Record<string, number>
                )[e.key]
                if (to === undefined || !rows[to]) return
                e.preventDefault()
                const el = ref.current!,
                  pos = Math.floor(to / cols) * height
                if (pos < el.scrollTop || pos + height > el.scrollTop + el.clientHeight) {
                  el.scrollTop = pos
                  scroll(el.scrollTop)
                }
                requestAnimationFrame(() =>
                  el.querySelector<HTMLButtonElement>('[data-at="' + to + '"]')?.focus(),
                )
              }}
            >
              <div className="pl-chip">
                <div style={{ background: code(c.color) }} />
                {fields.includes('Favorite') && r.favorite && <b>★</b>}
                {fields.includes('Lock') && c.locked && <b>▣</b>}
              </div>
              {!small && (
                <div className="pl-data">
                  {info.map((x, k) => (
                    <span key={k}>{x}</span>
                  ))}
                  {score !== undefined && <span>Δ {score.toFixed(4)}</span>}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
