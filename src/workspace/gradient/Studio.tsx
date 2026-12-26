import { useEffect, useMemo, useRef, useState } from 'react'
import {
  RotateCcw,
  Undo2,
  Redo2,
  SlidersHorizontal,
  Library,
  Blend,
  ArrowLeftRight,
} from 'lucide-react'
import {
  active,
  basic,
  allowed,
  targets,
  commit,
  useGradient,
  closeGradient,
  definition,
  type Setup,
} from '../../services/gradients'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { create } from '../../core/chroma/gradient/model'
import { useLocale, setLanguage } from '../../i18n'
import type { Tab } from '../../stores/workspace'
import { Editor } from '../chroma/Picker'
import { useT } from '../chroma/controls'
import { Canvas, Rail } from './Canvas'
import { useEditor } from './edit'
import { Settings, Inspector, targetNames } from './Options'
import { Shelf, Generate, Transfer } from './Shelf'
import './gradient.css'
function composite(t: Tab) {
  const d = t.doc,
    scale = Math.max(d.width / 640, d.height / 420, 1),
    width = Math.ceil(d.width / scale),
    height = Math.ceil(d.height / scale)
  try {
    const p = sample(
      d,
      { ...initial, source: 'mgAll', effects: true },
      { x: 0, y: 0, width, height },
      scale,
    )
    return new ImageData(Uint8ClampedArray.from(p.data), width, height)
  } catch {
    return undefined
  }
}
function options(value: ReturnType<typeof definition>, l: ReturnType<typeof active>): Setup {
  const fx = value?.e
  return value
    ? {
        ...basic,
        target: value.target,
        blend: fx?.blendMode ?? l.blendMode,
        opacity: fx ? fx.opacity / 100 : l.opacity,
        axis: fx?.gradientAxis ?? basic.axis,
        width: fx?.type === 'stroke' ? fx.size : 8,
      }
    : basic
}
export default function Studio({ tab }: { tab: Tab }) {
  const t = useT(),
    lang = useLocale((s) => s.language),
    l = active(tab),
    dialog = useRef<HTMLDialogElement>(null)
  const [{ id, seed }] = useState(useGradient.getState)
  const [session] = useState(tab.session)
  const [initialValue] = useState(() => (id === l.id ? definition(l) : undefined))
  const [start] = useState(() => initialValue?.g ?? seed ?? create())
  const [setup, change] = useState<Setup>(() => {
    return initialValue
      ? options(initialValue, l)
      : { ...basic, target: allowed(tab, 'Fill') ? 'Fill' : 'Selection' }
  })
  const [message, notice] = useState(''),
    [page, show] = useState(0),
    [picker, pick] = useState(false)
  const [busy, progress] = useState<number>(),
    [control] = useState(() => new AbortController())
  const e = useEditor(start, notice),
    { g } = e,
    source = useMemo(() => composite(tab), [tab])
  const item = e.point ?? e.node ?? e.stop,
    ink = item && 'color' in item ? item.color : undefined
  const open = () => {
    show(0)
    if (ink && !item?.locked) pick(true)
  }
  const cancel = () => {
    control.abort()
    closeGradient()
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (tab.session !== session || (id && l.id !== id)) closeGradient()
  }, [tab.session, session, id, l.id])
  const guard = async (fn: () => unknown) => {
    notice('')
    try {
      await fn()
    } catch (err) {
      notice(
        err instanceof Error && err.message.length < 128
          ? err.message
          : t('Invalid settings or file', '설정이나 파일을 확인하세요'),
      )
    }
  }
  const ready = busy === undefined && allowed(tab, setup.target) && !!g.name.trim()
  const apply = () => {
    if (ready)
      void guard(async () => {
        progress(0)
        try {
          await commit(tab, g, setup, control.signal, progress)
          closeGradient()
        } finally {
          progress(undefined)
        }
      })
  }
  const common = { e, tab, guard, notice, signal: control.signal }
  const pages = [
    t('Edit', '편집'),
    t('Library', '보관함'),
    t('Generate', '생성'),
    t('Files', '파일'),
  ]
  const heading = t('Gradient Editor', '그라디언트 편집기')
  return (
    <>
      <dialog
        className="gd"
        aria-label={heading}
        ref={dialog}
        onCancel={(ev) => {
          ev.preventDefault()
          cancel()
        }}
        onKeyDown={(ev) => {
          ev.stopPropagation()
          if (ev.key === 'Enter' && ev.target instanceof HTMLInputElement) {
            ev.preventDefault()
            apply()
            return
          }
          if (
            busy !== undefined ||
            ev.target instanceof HTMLInputElement ||
            ev.target instanceof HTMLTextAreaElement
          )
            return
          if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
            ev.preventDefault()
            e.travel(ev.shiftKey)
          }
          if (ev.key === 'Delete') e.remove()
          if (ev.key === 'Enter' && !(ev.target instanceof HTMLButtonElement)) {
            ev.preventDefault()
            apply()
          }
        }}
      >
        <header>
          <div>
            <small>BARA CHROMA</small>
            <h2>{heading}</h2>
          </div>
          <input
            aria-label="Gradient name"
            maxLength={128}
            value={g.name}
            onChange={(ev) => e.edit({ name: ev.target.value })}
          />
          <button onClick={() => show(1)}>
            <Library size={14} />
            {t('Presets', '프리셋')}
          </button>
          <button
            title={t('Undo', '실행 취소')}
            disabled={!e.past.length}
            onClick={() => e.travel()}
          >
            <Undo2 size={15} />
          </button>
          <button
            title={t('Redo', '다시 실행')}
            disabled={!e.future.length}
            onClick={() => e.travel(true)}
          >
            <Redo2 size={15} />
          </button>
          <button title={t('Reset', '초기화')} onClick={() => e.load(start)}>
            <RotateCcw size={15} />
          </button>
          <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
            {lang === 'en' ? '한국어' : 'English'}
          </button>
        </header>
        <div className="gd-grid" inert={busy !== undefined}>
          <div className="gd-panel">
            <Settings
              {...common}
              setup={setup}
              set={(p) => {
                const value = p.target && definition(l, p.target)
                if (value) {
                  e.load(value.g)
                  change(options(value, l))
                } else change({ ...setup, ...p })
              }}
            />
          </div>
          <div
            className="gd-center"
            onDrop={(ev) => {
              ev.preventDefault()
              const raw = ev.dataTransfer.getData('application/x-bara-gradient')
              if (raw && raw.length < 2 ** 20) void guard(() => e.load(JSON.parse(raw)))
            }}
            onDragOver={(v) => v.preventDefault()}
          >
            {source ? (
              <Canvas {...common} setup={setup} source={source} open={open} />
            ) : (
              <div role="alert">Preview unavailable</div>
            )}
            <Rail e={e} open={open} />
          </div>
          <div className="gd-panel">
            <div className="gd-tabs">
              {[SlidersHorizontal, Library, Blend, ArrowLeftRight].map((Icon, i) => (
                <button title={pages[i]} key={i} aria-pressed={page === i} onClick={() => show(i)}>
                  <Icon size={15} />
                  {pages[i]}
                </button>
              ))}
            </div>
            {page === 0 && <Inspector {...common} open={open} />}
            {page === 1 && (
              <div className="gd-section">
                <Shelf {...common} />
              </div>
            )}
            {page === 2 && <Generate {...common} source={source} />}
            {page === 3 && <Transfer {...common} />}
          </div>
        </div>
        <footer>
          <span role="status">
            {busy !== undefined
              ? t('Rendering', '렌더링') + ' ' + Math.round(busy * 100) + '%'
              : message ||
                g.origin +
                  '  /  ' +
                  g.type +
                  '  ·  ' +
                  g.colorStops.length +
                  ' + ' +
                  g.opacityStops.length +
                  '  ·  ' +
                  tab.doc.width +
                  ' × ' +
                  tab.doc.height}
          </span>
          <button onClick={cancel}>{t('Cancel', '취소')}</button>
          <button className="primary" disabled={!ready} onClick={apply}>
            {t('Apply', '적용')} · {t(setup.target, targetNames[targets.indexOf(setup.target)]!)}
          </button>
        </footer>
      </dialog>
      {picker && ink && (
        <Editor
          slot="foreground"
          studio
          seed={ink}
          onChoose={(c) => {
            pick(false)
            if (c) e.update({ color: c })
          }}
        />
      )}
    </>
  )
}
