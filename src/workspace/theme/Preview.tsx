import { useState, useMemo, useRef, useEffect } from 'react'
import { useT } from '../chroma/controls'
import { Scene } from '../harmony/Scenes'
import { type Draft, preview } from '../../services/themes'
import { type State, Ink, Range, List, Check } from './ui'
import { type Book, overrideValue } from '../../core/chroma/theme/model'
import { project, globalValue } from '../../core/chroma/theme/properties'
import { Resolver } from '../../core/chroma/theme/graph'
import { readable, web, game, material } from '../../core/chroma/theme/catalog'
import { shader } from '../../core/chroma/gradient/render'
import { type Color, bytes } from '../../core/chroma/math'
import { type Harmony, make, init, visions } from '../../core/chroma/harmony/model'
import { ratio, simulate, type Vision } from '../../core/chroma/harmony/analysis'
import { hex, fromHex } from '../../core/chroma/text'
import { replace } from '../../core/chroma/theme/replace'
const templates = [
  'Project',
  'Website',
  'Mobile UI',
  'Dashboard',
  'Business Card',
  'Game HUD',
  'Game Inventory',
  'Skill Tree',
  'Quest Window',
  'Character Status',
  'Dialogue Box',
  'Main Menu',
  'Settings',
  'Boss Health Bar',
  'Poster',
  'Branding',
  'Product Packaging',
  'Architecture',
  'Interior',
  'Jewelry',
  'Presentation',
  'Social Media',
  'Shopping Mall',
  'Portfolio',
  'Admin Panel',
  'Productivity',
]
const scenes: Record<string, Harmony['scene']> = {
  'Business Card': 'brand',
  Branding: 'logo',
  Website: 'website',
  'Mobile UI': 'mobile',
  Architecture: 'exterior',
  Interior: 'interior',
  'Product Packaging': 'package',
  Poster: 'poster',
  'Game HUD': 'hud',
  Jewelry: 'armor',
  'Social Media': 'poster',
  Presentation: 'brand',
}
export function roles(b: Book) {
  const r = new Resolver(b),
    m = new Map<string, Color>()
  for (const p of b.tokens) if (!m.has(p.role)) m.set(p.role, r.resolve(p.id).color)
  return (role: string) => m.get(role) ?? m.get('Primary') ?? fromHex('#888')
}
function Example({ b, name, vision }: { b: Book; name: string; vision: Vision }) {
  const get = roles(b),
    color = (k: string) => hex(simulate(get(k), vision), true)
  const isGame = templates.indexOf(name) >= 5 && templates.indexOf(name) <= 13,
    isMat = templates.indexOf(name) >= 16 && templates.indexOf(name) <= 19
  const elements = isGame ? game : isMat ? material : web,
    scene = scenes[name] ?? (isGame ? 'hud' : 'website')
  const primary = name === 'Jewelry' ? 'Gemstone' : isMat ? 'Body' : isGame ? 'Shield' : 'Primary'
  const s: Harmony = {
    ...init(),
    scene,
    colors: [
      primary,
      isMat ? 'Base Metal' : 'Secondary',
      'Accent',
      'Background',
      'Surface',
      'Text Primary',
      'Border',
      'Highlight',
      'Shadow',
      'Success',
      'Warning',
      'Error',
      'Primary',
      'Health',
      'Mana',
      'Detail',
    ].map((k, i) => make(get(k), i)),
  }
  return (
    <div
      className="ts-scene"
      style={{ background: color('Background'), color: color('Text Primary') }}
    >
      <div className="ts-row">
        <b>◈ {name.toUpperCase()}</b>
        <span className="ts-grow" />● ▰ ≡
      </div>
      <Scene s={s} m={vision} />
      <div className="ts-elements">
        {elements.map((k, i) => (
          <div key={k} style={{ background: color('Surface'), borderColor: color('Border') }}>
            <b style={{ color: color(k) }}>{isGame ? ['♥', '✦', '◆', '✚'][i % 4] : '■'}</b> {k}
            {isGame && (
              <div style={{ width: 45 + ((i * 37) % 55) + '%', height: 3, background: color(k) }} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
function Project({
  x,
  doc,
  highlight,
  vision,
  mask,
}: {
  x: State
  doc: Draft['doc']
  highlight: boolean
  vision: Vision
  mask: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    [busy, wait] = useState(true),
    [bad, error] = useState(false),
    t = useT()
  const layers = highlight ? x.idx.affected([x.v.id]).layers : undefined
  useEffect(() => {
    const controller = new AbortController(),
      { signal } = controller
    const timer = setTimeout(async () => {
      wait(true)
      try {
        const layer = doc.layers.find((l) => l.id === doc.activeLayerId)
        const adjustment =
          mask && layer?.type === 'adjustment' && layer.adjustment.kind === 'colorReplace'
            ? layer.adjustment
            : undefined
        const data = await preview(
          x.tab,
          adjustment
            ? {
                ...doc,
                layers: doc.layers.map((l) => (l === layer ? { ...l, visible: false } : l)),
              }
            : doc,
          signal,
        )
        if (signal.aborted) return
        const c = ref.current!,
          g = c.getContext('2d')!
        c.width = data.width
        c.height = data.height
        if (vision !== 'normal' || adjustment) {
          const p = data.data
          for (let i = 0; i < p.length; i += 4) {
            const v: Color = {
              v: [p[i]! / 255, p[i + 1]! / 255, p[i + 2]! / 255],
              a: p[i + 3]! / 255,
            }
            p.set(bytes(adjustment ? replace(v, adjustment, true) : simulate(v, vision)), i)
          }
        }
        g.putImageData(data, 0, 0)
        if (highlight) {
          const scale = data.width / doc.width
          g.strokeStyle = '#38f3ff'
          g.lineWidth = 3
          g.setLineDash([5, 3])
          for (const l of doc.layers)
            if (x.idx.affected([x.v.id]).layers.has(l.id))
              g.strokeRect(l.x * scale, l.y * scale, l.width * scale, l.height * scale)
        }
        error(false)
      } catch {
        if (!signal.aborted) error(true)
      } finally {
        if (!signal.aborted) wait(false)
      }
    }, 42)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [doc, x.tab, x.idx, x.v.id, highlight, vision, mask])
  return (
    <>
      {bad && <small>{t('Preview unavailable', '미리보기 실패')}</small>}
      <canvas aria-busy={busy} aria-label={t('Project preview', '문서 미리보기')} ref={ref} />
      {layers && <small>{layers.size} ↗</small>}
    </>
  )
}
function Frame({
  x,
  b,
  doc,
  name,
  vision,
  mask,
  highlight,
}: {
  x: State
  b: Book
  doc?: Draft['doc']
  name: string
  vision: Vision
  mask: boolean
  highlight: boolean
}) {
  const d = useMemo(() => {
    try {
      return doc ?? (name === 'Project' ? project(x.d.doc, b).doc : x.d.doc)
    } catch {
      return undefined
    }
  }, [doc, name, x.d.doc, b])
  if (!d) return <span>⚠</span>
  return name === 'Project' ? (
    <Project x={x} doc={d} highlight={highlight} vision={vision} mask={mask} />
  ) : (
    <Example b={b} vision={vision} name={name} />
  )
}
export function Preview({ x, doc, original }: { x: State; doc: Draft['doc']; original: Draft }) {
  const t = useT(),
    { b, v, c, theme, r } = x,
    [view, choose] = useState('Single'),
    [split, move] = useState(0.5),
    [name, template] = useState(x.page === 9 || x.page === 5 ? 'Website' : 'Project')
  const [vision, simulateAs] = useState<Vision>('normal'),
    [highlight, mark] = useState(false),
    [mask, show] = useState(false)
  const [target, compare] = useState<string>(''),
    [background, setBg] = useState('Background')
  const get = useMemo(() => roles(b), [b]),
    bg = get(background),
    score = ratio(c, bg),
    rec = readable(c, bg)
  const g = x.g && globalValue(x.g, r.active(), r)
  const grid = g && shader(g, { width: 7, height: 7 })
  const minimum =
    grid &&
    Math.min(...Array.from({ length: 49 }, (_, i) => ratio(c, grid(i % 7, Math.floor(i / 7)), bg)))
  const list = useMemo(() => {
    const current = { b, doc },
      previous = { b: original.book, doc: original.doc }
    const pick = (active: string) => ({ b: { ...b, active }, doc: undefined })
    if (view === 'Before / after' || view === 'Split') return [previous, current]
    if (view === 'Side by side')
      return [current, pick(target || b.themes.find((t) => t.id !== b.active)?.id || b.active!)]
    if (view === 'Grid')
      return [
        current,
        ...b.themes
          .filter((t) => t.id !== b.active)
          .slice(0, 3)
          .map((t) => pick(t.id)),
      ]
    if (view === 'Light + Dark')
      return b.themes
        .filter((v) => v.mode === 'Light' || v.mode === 'Dark')
        .slice(0, 2)
        .map((t) => pick(t.id))
    return [current]
  }, [b, doc, original, view, target])
  const states = ['Single', 'Side by side', 'Before / after', 'Split', 'Grid', 'Light + Dark']
  const checks = [
    'Text Primary',
    'Text Secondary',
    'Text Disabled',
    'Primary',
    'Secondary',
    'Link',
    'Border',
  ].map((role) => ({ role, score: ratio(get(role), bg) }))
  return (
    <>
      <div className="ts-tools">
        <List name={t('Source', '소스')} value={name} items={templates} on={template} />
        <List
          name={t('View', '보기')}
          value={view}
          items={states}
          labels={
            t('a', 'b') === 'b'
              ? ['단일', '나란히', '전후', '분할', '격자', '밝게 + 어둡게']
              : states
          }
          on={choose}
        />
        <List name={t('Vision', '색각')} value={vision} items={visions} on={simulateAs} />
      </div>
      <div className="ts-tools">
        <List
          name={t('Theme', '테마')}
          items={['', ...b.themes.map((t) => t.id)]}
          labels={['Base', ...b.themes.map((t) => t.name)]}
          value={b.active ?? ''}
          on={(id) => x.set({ ...x.d.book, active: id || undefined })}
        />
        {view === 'Side by side' && (
          <List
            name={t('Compare', '비교')}
            items={['', ...b.themes.map((t) => t.id)]}
            labels={['—', ...b.themes.map((t) => t.name)]}
            value={target}
            on={compare}
          />
        )}
        {name === 'Project' && (
          <Check name={t('Highlight links', '연결 강조')} value={highlight} on={mark} />
        )}
        {x.page === 8 && <Check name={t('Range mask', '범위 마스크')} value={mask} on={show} />}
        {view === 'Split' && <Range name={t('Split', '분할')} value={split} on={move} />}
      </div>
      <div
        className={'ts-frames ' + (view === 'Split' ? 'split' : list.length > 1 ? 'compare' : '')}
      >
        {list.map((p, i) => (
          <figure
            key={i}
            style={view === 'Split' && i ? { clipPath: 'inset(0 0 0 ' + split * 100 + '%)' } : {}}
          >
            <Frame {...p} x={x} name={name} vision={vision} mask={mask} highlight={highlight} />
            <figcaption>
              {p.doc === original.doc
                ? t('Original', '원본')
                : (r.themes.get(p.b.active ?? '')?.name ?? 'Base')}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="ts-access">
        <div className="ts-row">
          <Ink c={c} />
          <b>{v.name}</b> / <Ink c={bg} />
          <List
            name=""
            value={background}
            items={['Background', 'Surface', 'Primary', 'Accent', 'Text Primary']}
            on={setBg}
          />
          <strong>{score.toFixed(2)} ∶ 1</strong>{' '}
          {score >= 7
            ? 'AAA'
            : score >= 4.5
              ? 'AA'
              : score >= 3
                ? t('Large AA · UI', '큰 글자 AA · UI')
                : '⚠'}
          {score < 4.5 && (
            <button
              disabled={v.locked || theme?.locked || !theme}
              onClick={() => x.set(overrideValue(b, theme!.id, v.id, { color: rec }))}
            >
              {t('Improve', '개선')} <Ink c={rec} />
            </button>
          )}
        </div>
        <details>
          <summary>
            {t('Contrast check', '대비 검사')} ·{' '}
            {minimum !== undefined ? '7 × 7 min ' + minimum.toFixed(2) + ' · ' : ''}
            {t(
              'Samples only. Not a compliance test.',
              '표본 검사이며 전체 접근성 인증이 아닙니다.',
            )}
          </summary>
          <small>AA 4.5 / AAA 7 · {t('Large', '큰 글자')} AA 3 / AAA 4.5 · UI 3</small>
          {checks.map((p) => (
            <span key={p.role}>
              {p.role} {p.score.toFixed(2)}{' '}
              {p.score < (p.role.includes('Text') ? 4.5 : 3) ? '⚠' : '✓'}{' '}
            </span>
          ))}
        </details>
      </div>
    </>
  )
}
