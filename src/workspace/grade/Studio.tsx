import { useState, useEffect, useMemo, useRef } from 'react'
import { Aperture, X } from 'lucide-react'
import type { Tab } from '../../stores/workspace'
import { useGrade, closeGrade, applyGrade, source, target } from '../../services/grading'
import { useLocale, setLanguage } from '../../i18n'
import { useT } from '../chroma/controls'
import { type Grade, grade, uid, type Curve } from '../../core/chroma/grade/model'
import { PreviewJob, run, resize } from '../../core/chroma/grade/worker'
import { analyze } from '../../core/chroma/grade/matching'
import { empty, persist } from '../../core/chroma/grade/files'
import { type State, type UI, type Reference, Num, Flag, pages, useLabel } from './ui'
import { Primary, Wheels, WheelControls } from './Primary'
import { CurvePanel, Mixer } from './Curves'
import { Qualifiers } from './Secondary'
import { Looks, Film, Files, Stack, MatchPanel } from './Tools'
import { sample, Compare, Monitor } from './Monitor'
import './style.css'
import { Live } from '../scopes/Live'
export default function ColorStudio({ tab: sourceTab }: { tab: Tab }) {
  const t = useT(),
    tr = useLabel(),
    lang = useLocale((s) => s.language)
  const [tab] = useState(sourceTab),
    [{ id, page }] = useState(useGrade.getState),
    [initial] = useState(() => {
      const l = target(tab, id)
      return (
        useGrade.getState().candidate ??
        (l?.type === 'adjustment' && l.adjustment.kind === 'grade' ? l.adjustment : grade())
      )
    })
  const [g, set] = useState(initial),
    [buffer, copy] = useState<Curve>(),
    [refs, gallery] = useState<Reference[]>([]),
    [lib, store] = useState(empty),
    [msg, message] = useState(''),
    [busy, wait] = useState(true)
  const [u, patch] = useState<UI>({
    page,
    index: 0,
    wheel: 0,
    channel: 0,
    sec: 0,
    win: 0,
    tool: 'Sample',
    size: 3,
    mode: 'Graded',
    mask: 'Qualifier',
    cut: 0.5,
    zoom: 1,
    pan: [0, 0],
    reference: 0,
    version: 0,
    clip: false,
    selection: false,
    radius: 0.1,
    focused: false,
    bypass: false,
  })
  const dialog = useRef<HTMLDialogElement>(null)
  const [left, resizeLeft] = useState(0),
    [right, resizeRight] = useState(0)
  const [src] = useState(() => {
    try {
      return source(tab, id, 640)
    } catch {
      return null
    }
  })
  const [fallback] = useState(() => new ImageData(1, 1))
  const image = src?.image ?? fallback,
    mask = src?.mask,
    opacity = src?.opacity ?? 1
  const [job] = useState(() => new PreviewJob())
  useEffect(() => () => job.dispose(), [job])
  const low = useMemo(() => {
    const k = Math.min(1, 144 / Math.max(image.width, image.height))
    return resize(
      image,
      Math.max(1, Math.round(image.width * k)),
      Math.max(1, Math.round(image.height * k)),
    )
  }, [image])
  const [out, display] = useState(image),
    [matte, alpha] = useState<ImageData>()
  const stats = useMemo(() => analyze(image.data), [image]),
    [after, updateStats] = useState(stats)
  const s = g.stack[u.index] ?? g.stack[0]!
  const ui = (p: Partial<UI>) => patch((old) => ({ ...old, ...p }))
  const edit: State['edit'] = (fn) => {
    const next = structuredClone(g)
    fn(next.stack[u.index] ?? next.stack[0]!, next)
    set(next)
  }
  const load = (v: Grade) => {
    set({ ...structuredClone(v), id: g.id, versions: v.versions.length ? v.versions : g.versions })
    ui({ index: 0, sec: 0, win: 0, mode: 'Graded', tool: 'Sample', bypass: false })
  }
  const guard = async (fn: () => unknown) => {
    message('')
    try {
      await fn()
    } catch {
      message(
        t(
          'Cannot apply. Check file version, locks, limits and storage.',
          '적용할 수 없습니다. 파일 버전, 잠금, 한도와 저장소를 확인하세요.',
        ),
      )
    }
  }
  const save = async (items: Grade[]) => {
    store(await persist({ ...lib, items }))
    message(t('Saved in local library', '로컬 라이브러리에 저장했습니다'))
  }
  const x: State = {
    tab,
    g,
    s,
    u,
    image,
    mask: mask ?? new Uint8ClampedArray(1),
    out,
    stats,
    after,
    sample: sample(image, ...(u.point ?? ([0.5, 0.5] as [number, number])), u.size),
    refs,
    reference: refs[u.reference],
    lib,
    ui,
    edit,
    load,
    guard,
    message,
    save,
    gallery,
    buffer,
    copy,
  }
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    persist()
      .then(store)
      .catch(() => message('IndexedDB ⚠'))
    return () => d.close()
  }, [])
  const show = ['Matte', 'Overlay', 'Highlight', 'Selected'].includes(u.mode)
  useEffect(() => {
    const c = new AbortController(),
      { signal } = c
    wait(true)
    const o = {
      data: image.data,
      g,
      width: tab.doc.width,
      height: tab.doc.height,
      w: image.width,
      h: image.height,
    }
    const quick = requestAnimationFrame(() => {
      if (signal.aborted || show) return
      const pixels = run({ ...o, w: low.width, h: low.height, data: low.data })
      const draft = resize(
        new ImageData(Uint8ClampedArray.from(pixels), low.width, low.height),
        image.width,
        image.height,
      )
      if (mask)
        for (let i = 0; i < draft.data.length; i += 4) {
          const f = (opacity * mask[i / 4]!) / 255
          if (f !== 1)
            for (let j = 0; j < 3; j++)
              draft.data[i + j] = image.data[i + j]! * (1 - f) + draft.data[i + j]! * f
        }
      display(draft)
    })
    const timer = setTimeout(async () => {
      try {
        const next = await job.run(o, signal)
        cancelAnimationFrame(quick)
        if (mask)
          for (let i = 0; i < next.length; i += 4) {
            const f = (opacity * mask[i / 4]!) / 255
            if (f !== 1)
              for (let j = 0; j < 3; j++)
                next[i + j] = image.data[i + j]! * (1 - f) + next[i + j]! * f
          }
        if (signal.aborted) return
        updateStats(analyze(next))
        display(new ImageData(Uint8ClampedArray.from(next), image.width, image.height))
        if (show) {
          const a = await job.run(
            { ...o, view: { mode: u.mask, index: u.index, secondary: u.sec } },
            signal,
          )
          if (!signal.aborted)
            alpha(new ImageData(Uint8ClampedArray.from(a), image.width, image.height))
        } else alpha(undefined)
      } catch {
        if (!signal.aborted) message('⚠ ' + (lang === 'en' ? 'Preview failed' : '미리보기 실패'))
      } finally {
        if (!signal.aborted) wait(false)
      }
    }, 68)
    return () => {
      cancelAnimationFrame(quick)
      clearTimeout(timer)
      c.abort()
    }
  }, [
    job,
    low,
    image,
    g,
    tab.doc.width,
    tab.doc.height,
    mask,
    opacity,
    show,
    u.mask,
    u.index,
    u.sec,
    lang,
  ])
  function go(page: number) {
    ui({
      page,
      channel:
        page === 3 ? Math.max(5, u.channel) : page === 2 ? Math.min(4, u.channel) : u.channel,
      tool: 'Sample',
      mode: show ? 'Graded' : u.mode,
      focused: false,
    })
  }
  function apply(duplicate = false) {
    void guard(() => {
      applyGrade(tab, id, duplicate ? { ...g, id: uid() } : g, duplicate)
      closeGrade()
    })
  }
  const panel = [
    Primary,
    WheelControls,
    CurvePanel,
    CurvePanel,
    Mixer,
    Qualifiers,
    MatchPanel,
    Film,
    Looks,
    Film,
    Files,
    Compare,
  ][u.page]!
  const Panel = panel
  return (
    <dialog
      className={'cg' + (u.focused ? ' cg-full' : '')}
      aria-label={t('Color Studio', '색보정 스튜디오')}
      ref={dialog}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        closeGrade()
      }}
    >
      <header>
        <Aperture size={18} />
        <b>BARA CHROMA</b>
        <strong>{t('Color Studio', '색보정 스튜디오')}</strong>
        <span style={{ flex: 1 }} />
        <button aria-pressed={u.bypass} onClick={() => ui({ bypass: !u.bypass })}>
          {t('Bypass', '효과 일시 해제')}
        </button>
        <button onClick={() => ui({ mode: u.mode === 'Graded' ? 'Vertical split' : 'Graded' })}>
          {t('Before and after', '보정 전후')}
        </button>
        <button
          onClick={() => guard(() => save([{ ...g, versions: [], id: uid() }, ...lib.items]))}
        >
          {t('Save look', '룩 저장')}
        </button>
        <button onClick={() => go(10)}>{t('Import / Export', '가져오기 / 내보내기')}</button>
        <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
          {lang === 'en' ? '한국어' : 'English'}
        </button>
        <button aria-label={t('Close', '닫기')} onClick={closeGrade}>
          <X size={15} />
        </button>
      </header>
      <nav>
        {pages.map((p, i) => (
          <button key={p} aria-pressed={u.page === i} onClick={() => go(i)}>
            {tr(p)}
          </button>
        ))}
      </nav>
      <main
        style={{
          gridTemplateColumns:
            (left ? left + 'px' : 'clamp(200px,17vw,282px)') +
            ' minmax(0,1fr) ' +
            (right ? right + 'px' : 'clamp(304px,25vw,394px)'),
        }}
      >
        <aside>
          <input
            type="range"
            min={184}
            max={305}
            value={left || Math.min(282, Math.max(200, window.innerWidth * 0.17))}
            aria-label={t('Layer panel width', '레이어 패널 너비')}
            onChange={(e) => resizeLeft(e.target.valueAsNumber)}
          />
          <strong>
            {t('Layers', '레이어')} · {tab.doc.layers.length}
          </strong>
          <div className="cg-layers">
            {tab.doc.layers
              .slice()
              .reverse()
              .map((l) => (
                <div key={l.id} className={target(tab, id) === l ? 'is-current' : ''}>
                  {l.type === 'adjustment' && l.adjustment.kind === 'grade' ? '◉ ' : '◇ '}
                  {l.name}
                </div>
              ))}
          </div>
          <Stack x={x} />
          <details>
            <summary>
              {t('References', '참고 이미지')} · {refs.length}
            </summary>
            <button onClick={() => go(6)}>{t('Reference gallery', '참고 갤러리')}</button>
          </details>
          <details>
            <summary>
              {t('Looks', '룩')} · {g.name}
            </summary>
            <button onClick={() => go(8)}>{t('Browse looks', '룩 탐색')}</button>
          </details>
        </aside>
        <section className="cg-center">
          <Monitor x={x} busy={busy} matte={matte} />
          <Live image={image} out={u.bypass ? image : out} stage="Grade">
            <Wheels x={x} />
          </Live>
        </section>
        <aside>
          <input
            type="range"
            min={290}
            max={425}
            value={right || Math.min(394, Math.max(304, window.innerWidth * 0.25))}
            aria-label={t('Inspector width', '속성 패널 너비')}
            onChange={(e) => resizeRight(e.target.valueAsNumber)}
          />
          <div className="cg-row">
            <strong>{tr(pages[u.page]!)}</strong>
            <span style={{ flex: 1 }} />
            <small>
              Y′ {stats.luma.toFixed(2)} → {after.luma.toFixed(2)} · C* {stats.chroma.toFixed(1)} →{' '}
              {after.chroma.toFixed(1)}
            </small>
          </div>
          <svg className="cg-hist" viewBox="0 0 256 42" preserveAspectRatio="none">
            {[stats, after].map((s, i) => (
              <polyline
                key={i}
                points={s.hist
                  .map((n, j) => j + ',' + (41 - 40 * Math.sqrt(n / Math.max(0.00001, ...s.hist))))
                  .join(' ')}
                fill="none"
                stroke={i ? '#5de0ec' : '#868d99'}
              />
            ))}
          </svg>
          <Panel x={x} key={u.page + '-' + u.index} />
        </aside>
      </main>
      <footer>
        <span role="status">
          {!src ? t('Preview unavailable', '미리보기 실패') : msg || g.name}
        </span>
        <Flag name="Enabled" v={g.enabled} on={(v) => edit((_, g) => (g.enabled = v))} />
        <Num
          name="Intensity"
          min={0}
          max={100}
          v={g.intensity * 100}
          step={1}
          reset={100}
          on={(v) => edit((_, g) => (g.intensity = v / 100))}
        />
        <button onClick={() => load(grade())}>{t('Reset', '초기화')}</button>
        {src?.edit && <button onClick={() => apply(true)}>{t('New layer', '새 레이어')}</button>}
        <button onClick={closeGrade}>{t('Cancel', '취소')}</button>
        <button className="cg-primary" disabled={!src} onClick={() => apply()}>
          {t('Apply', '적용')}
        </button>
      </footer>
    </dialog>
  )
}
