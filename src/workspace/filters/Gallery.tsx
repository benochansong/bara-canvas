import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Copy, Eye, EyeOff, Star, Trash2 } from 'lucide-react'
import { useText } from '../../i18n'
import { Dialog } from '../../components/Dialog'
import {
  type Stack,
  type Filter,
  type Kind,
  category,
  change,
  create,
  order,
  empty,
  kinds,
} from '../../engines/filters/model'
import { run, frame } from '../../engines/filters/engine'
import { projectedMask } from '../../engines/masks/raster'
import { selection } from '../../engines/vector/raster'
import { world } from '../../engines/vector/model'
import { apply } from '../../services/selection'
import { applyStack, fresh } from '../../services/filters'
import { errorMessage } from '../../services/lifecycle'
import { useWorkspace, current } from '../../stores/workspace'
import { append, set, close, local, store, label, useFilterUI, type Sheet } from './state'
import { MaskPanel, initialMask, Depth, type MaskUI } from './Mask'
import { Preview } from './Preview'
import { Presets } from './Presets'
import { Controls } from './Controls'
import './style.css'
const cache = new Map<Kind, string>()
function thumbnail(kind: Kind) {
  if (cache.has(kind)) return cache.get(kind)!
  const c = document.createElement('canvas')
  c.width = 92
  c.height = 48
  const g = c.getContext('2d')!
  const ramp = g.createLinearGradient(0, 0, 92, 48)
  ramp.addColorStop(0, '#152749')
  ramp.addColorStop(0.55, '#4188a8')
  ramp.addColorStop(1, '#ffb86d')
  g.fillStyle = ramp
  g.fillRect(0, 0, 92, 48)
  g.fillStyle = '#ffe1ad'
  g.beginPath()
  g.arc(59, 20, 13, 0, 7)
  g.fill()
  g.fillStyle = '#223453'
  g.fill(new Path2D('M0 35L22 13L47 39L72 27L92 39V49H0Z'))
  g.fillStyle = '#2de1cf'
  g.fillRect(0, 39, 92, 9)
  g.fillStyle = '#fff4ea'
  for (let i = 0; i < 6; i++) g.fillRect(30 + i * 4, 40 + i, 16 - i, 1)
  const img = g.getImageData(0, 0, 92, 48)
  img.data.set(run(frame(img.data, 92), { ...empty(), filters: [create(kind)] }))
  g.putImageData(img, 0, 0)
  const url = c.toDataURL()
  cache.set(kind, url)
  return url
}
function stored(key: string) {
  const list = local(key)
  return Array.isArray(list) ? kinds.filter((k) => list.includes(k)) : []
}
function Library({ add }: { add: (fs: Filter[]) => void }) {
  const t = useText(),
    [stars, star] = useState(() => stored('stars')),
    [recent, remember] = useState(() => stored('recent'))
  const [query, search] = useState(''),
    [group, choose] = useState('All')
  const [images, update] = useState(() => new Map(cache))
  useEffect(() => {
    let i = 0,
      timer = 0
    function next() {
      const k = kinds[i++]
      if (!k) return
      thumbnail(k)
      update(new Map(cache))
      timer = window.setTimeout(next, 10)
    }
    timer = window.setTimeout(next, 15)
    return () => clearTimeout(timer)
  }, [])
  const filtered = (group === 'Recent' ? recent : kinds).filter(
    (k) =>
      (group === 'Recent' ||
        group === 'All' ||
        (group === 'Stars' && stars.includes(k)) ||
        category[k] === group) &&
      (label(k) + ' ' + k).toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <aside className="sf-library">
      <input
        type="search"
        aria-label={t.sfSearch}
        placeholder={t.sfSearch}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <select aria-label={t.sfAll} value={group} onChange={(e) => choose(e.target.value)}>
        {['All', 'Stars', 'Recent', ...new Set(Object.values(category))].map((k) => (
          <option key={k} value={k}>
            {label(k)}
          </option>
        ))}
      </select>
      <div className="sf-cards">
        {filtered.map((k) => (
          <div key={k}>
            <button
              aria-label={t[`sf${k}`]}
              title={t[`sfTip${k}`]}
              onClick={() => {
                add([create(k)])
                const list = [k, ...recent.filter((x) => x !== k)].slice(0, 8)
                store('recent', list)
                remember(list)
              }}
            >
              <span
                style={{
                  backgroundImage: images.has(k) ? 'url(' + images.get(k) + ')' : undefined,
                }}
              />
              {t[`sf${k}`]}
            </button>
            <button
              title={t.sfStars}
              aria-pressed={stars.includes(k)}
              onClick={() => {
                const next = stars.includes(k) ? stars.filter((x) => x !== k) : [...stars, k]
                store('stars', next)
                star(next)
              }}
            >
              <Star size={12} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  )
}
export function FilterGallery() {
  const sheet = useFilterUI((s) => s.sheet)
  const tab = useWorkspace(current)
  useEffect(() => {
    if (sheet && !fresh(sheet.tab, sheet.l)) close()
  }, [sheet, tab])
  return sheet && <Gallery sheet={sheet} />
}
function Gallery({ sheet }: { sheet: Sheet }) {
  const t = useText(),
    { l, tab } = sheet
  const [s, setStack] = useState(sheet.s),
    [index, pick] = useState(Math.max(0, sheet.index)),
    [ui, setUI] = useState({
      ...initialMask,
      scope: sheet.mask && sheet.index < 0 ? ('stack' as const) : ('one' as const),
    } as MaskUI)
  const [busy, wait] = useState(false),
    [progress, report] = useState(0),
    [error, fail] = useState('')
  const ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  const f = s.filters[index],
    copied = useFilterUI((s) => s.one)
  function update(next: Stack) {
    if (!busy) {
      setStack({ ...next, revision: s.revision + 1 })
      fail('')
    }
  }
  const edit = (filter: Filter) => update(change(s, index, filter))
  const settings = (delta: Partial<MaskUI>) => setUI((p) => ({ ...p, ...delta }))
  const focus = (i: number) => {
    pick(i)
    settings({ tool: 'sfHand' })
  }
  function add(items: Filter[]) {
    const next = append(tab, l, s, items)
    if (next !== s) {
      update(next)
      focus(next.filters.length - 1)
    }
  }
  const end = () => {
    ctrl.current?.abort()
    close()
  }
  const confirm = async (load = false) => {
    if (busy) return
    if (
      s.filters.some(
        (v) =>
          v.parameters.type === 'lensBlur' &&
          ((v.parameters.depth === 'mask' && !v.mask) ||
            (v.parameters.depth === 'depthMap' && !v.depthMap)),
      )
    )
      return fail(t.sfMissing)
    const controller = new AbortController()
    ctrl.current = controller
    wait(true)
    try {
      await applyStack(tab, l, s, controller.signal, report)
      if (load) {
        const target = current(useWorkspace.getState()),
          mask = ui.scope === 'one' ? f?.mask : s.mask
        if (target && target.session === tab.session) {
          if (ui.scope === 'vector' && s.vector)
            apply(target, selection(s.vector, world(l, s.vector), tab.doc, true))
          else if (mask) apply(target, projectedMask(tab.doc, l, mask, true))
        }
      }
      set({ selected: f?.id })
      close()
    } catch (e) {
      if (!controller.signal.aborted) {
        wait(false)
        fail(errorMessage(e, 'sfError'))
      }
    }
  }
  const act = (title: string, icon: React.ReactNode, fn: () => void, disabled = false) => (
    <button disabled={disabled || busy} title={title} aria-label={title} onClick={fn}>
      {icon}
    </button>
  )
  return (
    <Dialog className="sf-gallery sf" title={t.sfGallery + ' · ' + l.name} dismiss={end}>
      <div className="sf-columns" inert={busy}>
        <Library add={add} />
        <Preview
          sheet={sheet}
          s={s}
          f={f}
          update={update}
          edit={edit}
          ui={ui}
          settings={settings}
        />
        <aside className="sf-side">
          {f ? (
            <>
              <Controls key={f.id} filter={f} update={edit} />
              {f.parameters.type === 'lensBlur' && f.parameters.depth === 'depthMap' && (
                <Depth sheet={sheet} f={f} update={edit} />
              )}
              <div className="sf-row">
                <button
                  onClick={() => edit({ ...create(f.parameters.type), id: f.id, mask: f.mask })}
                >
                  {t.sfReset}
                </button>
                {act(t.sfCopy, <Copy size={14} />, () => set({ one: f }))}
                <button
                  disabled={!copied}
                  onClick={() => copied && add([{ ...copied, id: crypto.randomUUID() }])}
                >
                  {t.sfPaste}
                </button>
              </div>
            </>
          ) : (
            <p>{t.sfNoFilters}</p>
          )}
          <Presets filters={s.filters} at={index} add={add} />
          {f && (
            <MaskPanel
              sheet={sheet}
              s={s}
              f={f}
              update={update}
              updateFilter={edit}
              ui={ui}
              settings={settings}
              load={() => void confirm(true)}
            />
          )}
        </aside>
      </div>
      <footer>
        <div className="sf-timeline">
          {act(
            s.enabled ? t.sfDisable : t.sfEnable,
            s.enabled ? <Eye size={16} /> : <EyeOff size={16} />,
            () => update({ ...s, enabled: !s.enabled }),
          )}
          <div className="sf-chain" aria-label={t.sfOrder}>
            {s.filters.map((node, i) => (
              <button key={node.id} aria-pressed={i === index} onClick={() => focus(i)}>
                {i + 1} · {node.enabled ? '' : '○ '}
                {label(node.parameters.type)}
              </button>
            ))}
          </div>
          {act(
            t.sfMove + ' ←',
            <ArrowLeft size={16} />,
            () => {
              update(order(s, index, index - 1))
              focus(index - 1)
            },
            !index,
          )}
          {act(
            t.sfMove + ' →',
            <ArrowRight size={16} />,
            () => {
              update(order(s, index, index + 1))
              focus(index + 1)
            },
            index >= s.filters.length - 1,
          )}
          {act(
            t.sfDuplicate,
            <Copy size={16} />,
            () => {
              update(order(s, index, index + 1, true))
              focus(index + 1)
            },
            !f || s.filters.length >= 64,
          )}
          {act(
            t.sfDelete,
            <Trash2 size={16} />,
            () => {
              update({ ...s, filters: s.filters.filter((a) => a !== f) })
              focus(Math.max(0, index - 1))
            },
            !f,
          )}
        </div>
        <div className="sf-row">
          <button
            disabled={!s.filters.length || busy}
            onClick={() => {
              update(empty())
              focus(0)
            }}
          >
            {t.sfClear}
          </button>
          {error && <span role="alert">{error}</span>}
          {busy && (
            <>
              <span>{t.sfWait}</span>
              <progress value={progress} max={1} />
            </>
          )}
          <span style={{ flex: 1 }} />
          <button onClick={end}>{t.sfCancel}</button>
          <button className="sf-apply" disabled={busy} onClick={() => void confirm()}>
            {t.ajApply}
          </button>
        </div>
      </footer>
    </Dialog>
  )
}
