import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { create } from 'zustand'
import { useText } from '../../../i18n'
import type { Layer } from '../../../core/layer/model'
import type { Tab } from '../../../stores/workspace'
import {
  patternNames,
  makeStyle,
  makeFx,
  patternSchema,
  styleSchema,
  gradientSchema,
  copyStyle,
  type Style,
  type Pattern,
  type Light,
  sunlight,
} from '../../../engines/styles/model'
import { enqueue } from '../../../engines/styles/queue'
import { professional } from '../../../engines/styles/professional'
import { defaultStyles, packStyle, readStyle } from '../../../engines/styles/library'
import { composite } from '../../../engines/render/compositor'
import { layerRegions } from '../../../engines/render/regions'
const name = z.string().trim().min(1).max(80)
const library = z.strictObject({
  styles: z
    .array(z.strictObject({ name, value: styleSchema, category: z.string().max(40) }))
    .max(200),
  ramps: z.array(z.strictObject({ name, value: gradientSchema })).max(200),
  tiles: z.array(patternSchema).max(128),
  favorites: z.array(z.string()).max(600),
})
type Shelf = z.infer<typeof library>
const key = 'bara.style.library.1'
function read(): Shelf {
  try {
    return library.parse(JSON.parse(localStorage.getItem(key) ?? ''))
  } catch {
    return { styles: [], ramps: [], tiles: [], favorites: [] }
  }
}
export const useShelf = create<
  Shelf & { error: boolean; write: (patch: Partial<Shelf>) => boolean }
>((set, get) => ({
  ...read(),
  error: false,
  write: (patch) => {
    const { styles, tiles, ramps, favorites } = get()
    try {
      const value = library.parse({ styles, tiles, ramps, favorites, ...patch })
      localStorage.setItem(key, JSON.stringify(value))
      set({ ...value, error: false })
      return true
    } catch {
      set({ error: true })
      return false
    }
  },
}))
export function Swatch({
  style,
  shape = 'stRect',
  zoom = 1,
  current,
  light = sunlight,
  w = 60,
  h = 40,
  fill = 1,
  opacity = 1,
}: {
  style: Style
  shape?: string
  zoom?: number
  current?: { tab: Tab; l: Layer }
  light?: Light
  w?: number
  h?: number
  fill?: number
  opacity?: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d', { willReadFrequently: true })!
    g.save()
    g.clearRect(0, 0, w, h)
    g.translate(w / 2, h / 2)
    g.scale(zoom, zoom)
    g.translate(-w / 2, -h / 2)
    g.beginPath()
    if (shape === 'stCurrent' && current) {
      const { tab, l } = current,
        b = layerRegions(tab.doc, l).transform
      const k = Math.min((0.78 * w) / Math.max(1, b.width), (0.78 * h) / Math.max(1, b.height))
      g.translate(w / 2, h / 2)
      g.scale(k, k)
      g.translate(-b.x - b.width / 2, -b.y - b.height / 2)
      composite(g, tab.doc, { ...l, style: undefined, visible: true, fillOpacity: 1, opacity: 1 })
    } else {
      if (shape === 'stStar') {
        for (let i = 0; i < 10; i++) {
          const angle = (i * Math.PI) / 5 - Math.PI / 2,
            r = (i % 2 ? 0.16 : 0.39) * h
          g.lineTo(w / 2 + r * Math.cos(angle), h / 2 + r * Math.sin(angle))
        }
        g.closePath()
      } else if (shape === 'stRing' || shape === 'stRound') {
        g.arc(w / 2, h / 2, h * 0.35, 0, Math.PI * 2)
        if (shape === 'stRing') g.arc(w / 2, h / 2, h * 0.2, 0, Math.PI * 2, true)
      } else g.roundRect(0.15 * w, 0.18 * h, 0.7 * w, 0.64 * h, 0.14 * h)
      g.fillStyle = '#8495af'
      g.fill('evenodd')
    }
    g.restore()
    const im = g.getImageData(0, 0, w, h),
      box = { x: w * 0.15, y: h * 0.18, width: w * 0.7, height: h * 0.64 }
    return enqueue(
      {
        data: im.data,
        width: w,
        height: h,
        space: { box, page: { x: 0, y: 0, width: w, height: h }, scale: style.scale / 100 },
        inverse: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
        zoom: 1,
        light,
      },
      style.enabled ? style : makeStyle(),
      fill,
      (a) => {
        im.data.set(a)
        g.putImageData(im, 0, 0)
      },
    )
  }, [style, light, fill, w, h, shape, zoom, current])
  return <canvas width={w} height={h} ref={ref} style={{ opacity }} />
}
export function Library({ apply }: { apply: (s: Style) => void }) {
  const t = useText(),
    s = useShelf(),
    [q, search] = useState(''),
    [category, filter] = useState(''),
    [built] = useState(() => [...defaultStyles(), ...professional()]),
    [err, report] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const items = [...built, ...s.styles]
  const [selected, select] = useState(0),
    v = items[selected] ?? items[0]!,
    index = selected - built.length
  const [title, edit] = useState(v.name)
  const custom = index >= 0 && !!s.styles[index],
    fav = 's:' + ('id' in v ? v.id : v.name)
  return (
    <>
      <div className="st-actions">
        <input
          type="search"
          placeholder={t.styleFind}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label={t.styleCategory}
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{t.styleAll}</option>
          <option value="fav">{t.styleFav}</option>
          {[...new Set(items.map((p) => p.category))].map((c) => (
            <option value={c} key={c}>
              {c === 'Custom'
                ? t.styleUser
                : c === 'colorOverlay' || c === 'gradientOverlay' || c === 'patternOverlay'
                  ? t[c]
                  : c}
            </option>
          ))}
        </select>
      </div>
      <div className="st-grid">
        {items.map(
          (p, i) =>
            p.name.toLowerCase().includes(q.toLowerCase()) &&
            (!category ||
              (category === 'fav'
                ? s.favorites.includes('s:' + ('id' in p ? p.id : p.name))
                : category === p.category)) && (
              <button
                key={i}
                aria-pressed={i === selected}
                onClick={() => {
                  select(i)
                  edit(p.name)
                  apply(copyStyle(p.value))
                }}
              >
                <Swatch style={p.value} />
                <span>{p.name}</span>
              </button>
            ),
        )}
      </div>
      <div className="st-actions">
        <input
          value={title}
          aria-label={t.styleName}
          maxLength={80}
          onChange={(e) => edit(e.target.value)}
        />
        <button
          disabled={!custom || !title.trim()}
          onClick={() =>
            s.write({
              styles: s.styles.map((a, j) => (j === index ? { ...a, name: title.trim() } : a)),
            })
          }
        >
          {t.styleRename}
        </button>
        <button
          disabled={!title.trim()}
          onClick={() =>
            s.write({
              styles: [
                ...s.styles,
                { name: title.trim() + ' 2', category: 'Custom', value: copyStyle(v.value) },
              ],
            })
          }
        >
          {t.styleCopy}
        </button>
        <button
          disabled={!custom}
          onClick={() => {
            s.write({ styles: s.styles.filter((_, j) => j !== index) })
            select(0)
            edit(items[0]!.name)
          }}
        >
          {t.styleRemove}
        </button>
        <button
          title={t.styleFav}
          aria-pressed={s.favorites.includes(fav)}
          onClick={() => favorite(fav)}
        >
          ★
        </button>
        <input
          type="file"
          hidden
          ref={input}
          accept=".bstyle"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try {
              const { value, name } = await readStyle(file)
              if (s.write({ styles: [...s.styles, { value, name, category: 'Custom' }] })) {
                select(items.length)
                edit(name)
                apply(copyStyle(value))
                filter('')
                search('')
                report(false)
              }
            } catch {
              report(true)
            }
          }}
        />
        <button onClick={() => input.current?.click()}>{t.styleImport} .bstyle</button>
        <button
          onClick={() => {
            try {
              const a = document.createElement('a')
              const url = URL.createObjectURL(new Blob([packStyle(v.name, v.value)]))
              a.href = url
              a.download = v.name + '.bstyle'
              a.click()
              setTimeout(() => URL.revokeObjectURL(url), 5000)
            } catch {
              report(true)
            }
          }}
        >
          {t.styleExport} .bstyle
        </button>
      </div>
      {err && <p role="alert">{t.styleError}</p>}
    </>
  )
}
function favorite(id: string) {
  const { write, favorites } = useShelf.getState()
  write({
    favorites: favorites.includes(id) ? favorites.filter((v) => v !== id) : [...favorites, id],
  })
}
const names = (p: Pattern) => (typeof p === 'string' ? p : p.name)
export function Patterns({
  tab,
  l,
  value,
  set,
}: {
  tab: Tab
  l: Layer
  value: Pattern
  set: (p: Pattern) => void
}) {
  const s = useShelf(),
    t = useText(),
    input = useRef<HTMLInputElement>(null)
  const [title, rename] = useState(''),
    [err, report] = useState(false),
    [busy, wait] = useState(false)
  const all = [...patternNames, ...s.tiles],
    index = s.tiles.findIndex((v) => names(v) === names(value))
  const fav = 'p:' + names(value)
  async function add(file?: File) {
    let bitmap: ImageBitmap | undefined
    try {
      report(false)
      wait(true)
      if (file) {
        if (
          !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
          file.size > 16 * 1024 ** 2
        )
          throw Error()
        bitmap = await createImageBitmap(file)
      }
      const b = bitmap
        ? { x: 0, y: 0, width: bitmap.width, height: bitmap.height }
        : layerRegions(tab.doc, l).transform
      const ratio = Math.min(1, 256 / Math.max(b.width, b.height))
      if (!b.width || !b.height || b.width * b.height > 67108864) throw Error()
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(b.width * ratio))
      c.height = Math.max(1, Math.round(b.height * ratio))
      const g = c.getContext('2d')!
      if (bitmap) g.drawImage(bitmap, 0, 0, c.width, c.height)
      else {
        g.scale(c.width / b.width, c.height / b.height)
        g.translate(-b.x, -b.y)
        composite(g, tab.doc, l)
      }
      const data = g.getImageData(0, 0, c.width, c.height).data
      let raw = ''
      for (let i = 0; i < data.length; i += 4096)
        raw += String.fromCharCode(...data.subarray(i, i + 4096))
      const p = {
        name: title.trim() || (file?.name ?? l.name).slice(0, 80),
        pixels: { width: c.width, height: c.height, rgba: btoa(raw) },
      }
      if (s.write({ tiles: [...s.tiles, p] })) set(p)
    } catch {
      report(true)
    } finally {
      bitmap?.close()
      wait(false)
    }
  }
  return (
    <fieldset>
      <legend>{t.stylePat}</legend>
      <div className="st-actions">
        <Swatch style={makeStyle(makeFx('patternOverlay', { pattern: value }))} />
        <select
          aria-label={t.stylePat}
          value={all.findIndex((p) => names(p) === names(value))}
          onChange={(e) => {
            const p = all[+e.target.value]!
            set(p)
            rename('')
          }}
        >
          {!all.some((p) => names(p) === names(value)) && (
            <option value="-1" disabled>
              {names(value)}
            </option>
          )}
          {all.map((p, i) => (
            <option key={i} value={i}>
              {s.favorites.includes('p:' + names(p)) ? '★ ' : ''}
              {names(p)}
            </option>
          ))}
        </select>
        <button
          title={t.styleFav}
          aria-pressed={s.favorites.includes(fav)}
          onClick={() => favorite(fav)}
        >
          ★
        </button>
      </div>
      <div className="st-actions">
        <input
          aria-label={t.styleName}
          placeholder={t.styleName}
          value={title}
          maxLength={80}
          onChange={(e) => rename(e.target.value)}
        />
        <input
          ref={input}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void add(f)
            e.target.value = ''
          }}
        />
        <button disabled={busy} title={t.styleNoPattern} onClick={() => input.current?.click()}>
          {t.styleImport}
        </button>
        <button disabled={busy} onClick={() => void add()}>
          {t.styleFromLayer}
        </button>
        {typeof value !== 'string' && (
          <>
            <button
              disabled={index < 0 || !title.trim()}
              onClick={() => {
                const p = { ...value, name: title.trim() }
                if (s.write({ tiles: s.tiles.map((v, i) => (i === index ? p : v)) })) set(p)
              }}
            >
              {t.styleRename}
            </button>
            <button
              onClick={() => {
                const p = { ...value, name: title.trim() || value.name + ' 2' }
                if (s.write({ tiles: [...s.tiles, p] })) set(p)
              }}
            >
              {t.styleCopy}
            </button>
            <button
              disabled={index < 0}
              onClick={() => s.write({ tiles: s.tiles.filter((_, j) => j !== index) })}
            >
              {t.styleRemove}
            </button>
          </>
        )}
      </div>
      {err && <p role="alert">{t.styleNoPattern}</p>}
    </fieldset>
  )
}
