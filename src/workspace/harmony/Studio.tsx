import { useEffect, useReducer, useRef, useState, useMemo } from 'react'
import { Undo2, Redo2, LockKeyhole, X } from 'lucide-react'
import { useWorkspace, current } from '../../stores/workspace'
import { library, save, ui, useChroma } from '../../stores/chroma'
import { setLanguage, useLocale, useText } from '../../i18n'
import { publish } from '../../services/smart'
import { active, key, scenes, update, visions } from '../../core/chroma/harmony/model'
import { createHarmony, output, setColor } from '../../core/chroma/harmony/rules'
import { edit, timeline } from '../../core/chroma/harmony/history'
import { recolor, type Links } from '../../core/chroma/harmony/recolor'
import { restore, persist, storePreset, type Shelf } from '../../core/chroma/harmony/presets'
import { type Vision } from '../../core/chroma/harmony/analysis'
import { exportText } from '../../core/chroma/harmony/export'
import { hex } from '../../core/chroma/text'
import { inside } from '../../core/chroma/math'
import { Options, useT } from '../chroma/controls'
import { Field, Strip, Tabs, useNames } from './controls'
import { Wheel } from './Wheel'
import { Scene } from './Scenes'
import { Rules } from './Rules'
import { Properties } from './Properties'
import { Analyze, Generate, Export } from './Tools'
import { Library } from './Library'
import { Recolor } from './Recolor'
import './harmony.css'
const left = ['rules', 'presets', 'recent'] as const,
  right = ['edit', 'analyze', 'generate', 'recolor', 'export'] as const,
  sizes = ['standard', 'expanded', 'floating', 'compact'] as const
const close = () => ui({ harmony: false, harmonySeed: undefined })
export default function Studio() {
  const live = useWorkspace(current),
    [tab] = useState(live),
    [data, libraryState] = useState(() => restore())
  const [initial] = useState(
    () => useChroma.getState().harmonySeed ?? tab?.doc.harmony ?? createHarmony(),
  )
  const [history, send] = useReducer(edit, initial, timeline),
    s = history.now
  const t = useT(),
    name = useNames(),
    txt = useText(),
    language = useLocale((s) => s.language)
  const [panel, pane] = useState<(typeof left)[number]>('rules'),
    [tool, view] = useState<(typeof right)[number]>('edit'),
    [size, layout] = useState<(typeof sizes)[number]>('standard')
  const [vision, simulate] = useState<Vision>('normal'),
    [compare, split] = useState(false),
    [msg, notice] = useState('')
  const [links, set] = useState<Links>({}),
    [selection, mask] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const changing = selection || Object.values(links).some((id) => s.colors.some((c) => c.id === id))
  const stale =
    live?.session !== tab?.session ||
    live?.doc !== tab?.doc ||
    live?.selected.join() !== tab?.selected.join() ||
    live?.pending ||
    live?.solo
  const draft = useMemo(() => {
    if (!tab || stale || (!changing && tool !== 'recolor')) return
    try {
      return recolor(tab.doc, tab.selected, s, links, selection)
    } catch {
      return
    }
  }, [s, tab, links, selection, changing, tool, stale])
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  useEffect(() => {
    if (!msg) return
    const timer = setTimeout(() => notice(''), 3200)
    return () => clearTimeout(timer)
  }, [msg])
  const props = { s, send, notice }
  const remember = (d: Shelf) => {
    try {
      persist(d)
      libraryState(d)
      return true
    } catch {
      notice(t('Storage failed. Check limits.', '저장 실패. 용량을 확인하세요.'))
      return false
    }
  }
  function saveHarmony() {
    const next = storePreset(data, s, false)
    if (
      remember({
        ...next.data,
        recent: [next.entry, ...data.recent.filter((x) => x.id !== next.entry.id)].slice(0, 12),
      })
    ) {
      send(next.entry)
      notice(t('Harmony saved', '배색 저장 완료'))
    }
  }
  function swatches() {
    const d = library(),
      group = key()
    const ok = save({
      groups: [...d.groups, { id: group, name: s.name }],
      swatches: [
        ...d.swatches,
        ...s.colors.map((c) => ({ id: key(), name: c.name, color: c.color, group })),
      ],
    })
    notice(
      ok && !useChroma.getState().storageError
        ? t('Added to swatches', '견본에 추가됨')
        : t('Swatches could not be saved', '견본 저장 실패'),
    )
  }
  function apply() {
    if (!tab || stale || (changing && !draft)) return
    try {
      const doc = draft ?? { ...tab.doc, harmony: s }
      publish(tab, 'harmonyApply', doc, selection ? [doc.activeLayerId] : tab.selected)
      remember({ ...data, recent: [s, ...data.recent.filter((x) => x.id !== s.id)].slice(0, 12) })
      close()
    } catch {
      notice(t('Cannot apply to this document', '이 문서에는 적용할 수 없습니다'))
    }
  }
  const selected = active(s)
  return (
    <dialog
      ref={ref}
      aria-label={txt.harmonyStudio}
      className={'hm ' + size}
      onCancel={(e) => {
        e.preventDefault()
        if (history.start) {
          const el = ref.current?.querySelector('.hm-wheel')
          el?.dispatchEvent(new Event('abort-drag'))
          send('cancel')
        } else close()
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (
          e.nativeEvent.isComposing ||
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
          return
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault()
          send(e.shiftKey ? 'redo' : 'undo')
        }
      }}
    >
      <div className="hm-bar">
        <b>
          BARA <em>CHROMA</em>
        </b>
        <span>{txt.harmonyStudio}</span>
        <Field
          label={t('Project harmony', '문서 배색')}
          value={s.name}
          on={(name) => send(update(s, { name }))}
        />
        <button aria-label={txt.undo} disabled={!history.past.length} onClick={() => send('undo')}>
          <Undo2 size={15} />
        </button>
        <button
          aria-label={txt.redo}
          disabled={!history.future.length}
          onClick={() => send('redo')}
        >
          <Redo2 size={15} />
        </button>
        <button onClick={() => send(initial)}>{t('Reset', '초기화')}</button>
        <Options
          label={t('Layout', '레이아웃')}
          items={sizes}
          value={size}
          on={layout}
          display={name}
        />
        <button onClick={() => setLanguage(language === 'en' ? 'ko' : 'en')}>
          {language === 'en' ? '한국어' : 'EN'}
        </button>
        <button aria-label={txt.close} onClick={close}>
          <X size={15} />
        </button>
      </div>
      <div className="hm-main">
        <div className="hm-side">
          <Tabs items={left} value={panel} on={pane} />
          <div className="hm-scroll">
            {panel === 'rules' ? (
              <Rules {...props} />
            ) : (
              <Library {...props} data={data} save={remember} recent={panel === 'recent'} />
            )}
          </div>
        </div>
        <div className="hm-center">
          <div className="hm-row hm-info">
            <i style={{ background: hex(output(s, selected), true) }} />
            <b>{hex(output(s, selected))}</b> · {+selected.angle.toFixed(2)}° ·{' '}
            {s.mode.toUpperCase()} <span />
            {s.modified ? 'Δ ' + t('Modified', '수정됨') : name(s.rule)}
          </div>
          <div className="hm-space">
            <Wheel {...props} />
          </div>
          <Strip s={s} on={(selected) => send({ ...s, selected })} />
          <div className="hm-row">
            <Options
              label={t('Live Preview', '실시간 미리보기')}
              items={scenes}
              value={s.scene}
              display={name}
              on={(scene) => send(update(s, { scene }))}
            />
            <Options
              label={t('Color Vision Preview', '색각 미리보기')}
              items={visions}
              value={vision}
              display={name}
              on={simulate}
            />
            <button aria-pressed={compare} onClick={() => split(!compare)}>
              {t('Before / After', '전후 비교')}
            </button>
          </div>
          <div className="hm-scenes">
            {(compare || vision !== 'normal') && (
              <Scene s={compare ? { ...initial, scene: s.scene } : s} m="normal" />
            )}
            <Scene s={s} m={vision} />
          </div>
          {vision !== 'normal' && (
            <>
              <Strip s={s} vision={vision} />
              <small>
                {t(
                  'Simulation only. Individual perception varies.',
                  '편집용 모의 표시이며 개인의 시각과 다를 수 있습니다.',
                )}
              </small>
            </>
          )}
        </div>
        <div className="hm-side">
          <Tabs items={right} value={tool} on={view} />
          <div className="hm-scroll" key={tool}>
            <div className="hm-list">
              {s.colors.map((c, i) => (
                <button
                  key={c.id}
                  title={c.name}
                  aria-pressed={s.selected === c.id}
                  onClick={() => send({ ...s, selected: c.id })}
                >
                  <i style={{ background: hex(output(s, c), true) }} />
                  {i + 1}
                  {c.id === s.base ? ' ◆' : ''}
                  <span>{name(c.role)}</span>
                  {!!c.locks.length && <LockKeyhole size={12} />}
                  {!inside(c.color, s.space) && '⚠'} {hex(output(s, c))}
                </button>
              ))}
            </div>
            {tool === 'edit' ? (
              <Properties {...props} key={s.selected} initial={initial} />
            ) : tool === 'analyze' ? (
              <Analyze {...props} m={vision} />
            ) : tool === 'generate' ? (
              <Generate {...props} />
            ) : tool === 'export' ? (
              <Export {...props} />
            ) : (
              <Recolor
                {...props}
                m={vision}
                tab={tab}
                draft={draft}
                links={links}
                set={set}
                selection={selection}
                mask={mask}
              />
            )}
          </div>
        </div>
      </div>
      <div className="hm-bar">
        <button onClick={saveHarmony}>{t('Save Harmony', '배색 저장')}</button>
        <button onClick={swatches}>{t('Add to Swatches', '견본에 추가')}</button>
        <button
          onClick={() =>
            ui({ palettes: { harmony: s, base: (c) => send(setColor(s, s.base, c)) } })
          }
        >
          {txt.paletteStudio}
        </button>
        <button
          onClick={() =>
            void navigator.clipboard.writeText(exportText(s, 'HEX')).then(
              () => notice(t('Copied', '복사됨')),
              () => notice(t('Copy failed', '복사 실패')),
            )
          }
        >
          {t('Copy Colors', '색상 복사')}
        </button>
        <span role="status">
          {msg ||
            (stale
              ? t('Document changed', '문서 변경됨')
              : changing
                ? t('Recolor enabled', '색상 변경 켜짐')
                : tab
                  ? t('Save to project', '문서에 배색 저장')
                  : t('No document', '열린 문서 없음'))}
        </span>
        <button onClick={close}>{txt.cancel}</button>
        <button
          className="hm-apply"
          disabled={!tab || !!stale || (changing && !draft)}
          onClick={apply}
        >
          {t('Apply', '적용')}
        </button>
      </div>
    </dialog>
  )
}
