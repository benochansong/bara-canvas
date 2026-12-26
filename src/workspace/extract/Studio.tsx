import { useEffect, useRef, useState, useMemo } from 'react'
import { ui } from '../../stores/chroma'
import { initialize } from '../../stores/palette'
import { useLocale, setLanguage, useText } from '../../i18n'
import { useT } from '../chroma/controls'
import { emptyFilters } from '../../core/chroma/extract/settings'
import { generate } from '../../core/chroma/extract/interpret'
import { mapping, type Mapping } from '../../core/chroma/extract/map'
import { Controls } from './Controls'
import { Chart, Preview, Strip, type PickColor } from './Charts'
import { Library } from './Library'
import { Records } from './Records'
import { Insights } from './Insights'
import { Export } from './Export'
import { useJobs, isLive } from './jobs'
import './extract.css'
const panes = ['Palette', 'Statistics', 'Compare', 'Batch', 'History', 'Export']
export default function Studio() {
  const dialog = useRef<HTMLDialogElement>(null),
    t = useT(),
    txt = useText(),
    lang = useLocale((s) => s.language)
  const j = useJobs(),
    { a, tab, o } = j,
    r = a?.r
  const [pane, select] = useState('Palette'),
    [fold, collapse] = useState(false),
    [hide, toggle] = useState(false)
  const [ids, choose] = useState<string[]>([]),
    [m, set] = useState(mapping),
    [filters, filter] = useState(emptyFilters)
  const close = () => ui({ analyzer: false })
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    void initialize()
    return () => d.close()
  }, [])
  useEffect(() => {
    choose([])
    set(mapping)
  }, [r?.id])
  const { items, other } = useMemo(
    () => (r ? generate(r, filters) : { items: [], other: 0 }),
    [r, filters],
  )
  const selected = useMemo(() => {
    const rows = ids.flatMap((id) => items.filter((g) => g.id === id))
    return rows.length ? rows : items.slice(0, 1)
  }, [ids, items])
  const target = useMemo(
    () => ({
      selected: selected.map((g) => g.color),
      all: r?.extractedColors.map((g) => g.color) ?? [],
      map: m,
    }),
    [selected, r, m],
  )
  const update = (p: Partial<Mapping>) => set((v) => ({ ...v, ...p }))
  const pick: PickColor = (g, more) => {
    if (!items.some((p) => g.id === p.id)) filter(emptyFilters)
    const previous = selected.map((v) => v.id)
    choose(
      !more
        ? [g.id]
        : previous.includes(g.id)
          ? previous.filter((id) => id !== g.id)
          : [...previous, g.id],
    )
    update({ view: 'Highlight' })
  }
  const stale = r && r.sourceType !== 'External' && !isLive(tab, r)
  const run = () => {
    select('Palette')
    toggle(false)
    void j.start()
  }
  const ready = j.type === 'External' ? !!j.files.length : !!tab
  return (
    <dialog
      className="ea"
      aria-label={txt.imageAnalyzer}
      ref={dialog}
      onCancel={close}
      onKeyDown={(e) => e.stopPropagation()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        j.add([...e.dataTransfer.files])
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault()
          j.add([...e.clipboardData.files])
        }
      }}
    >
      <div className="ea-top">
        <button title={t('Source panel', '소스 패널')} onClick={() => collapse(!fold)}>
          ☰
        </button>
        <b>
          BARA <em>CHROMA</em>
        </b>
        <strong>{txt.imageAnalyzer}</strong>
        <div className="ea-actions">
          {panes.map((p, i) => (
            <button
              key={p}
              disabled={!r && ['Statistics', 'Export'].includes(p)}
              aria-pressed={p === pane && !hide}
              onClick={() => {
                select(p)
                toggle(false)
              }}
            >
              {t(p, ['팔레트', '통계', '비교', '일괄 분석', '기록', '내보내기'][i]!)}
            </button>
          ))}
        </div>
        <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
          {lang === 'en' ? '한국어' : 'EN'}
        </button>
        <button title={t('Results panel', '결과 패널')} onClick={() => toggle(!hide)}>
          ◧
        </button>
        <button aria-label={t('Close analyzer', '분석기 닫기')} onClick={close}>
          ×
        </button>
      </div>
      <div
        className="ea-main"
        style={{
          gridTemplateColumns:
            (fold ? '' : 'clamp(222px,19%,288px) ') +
            'minmax(0,1fr)' +
            (hide ? '' : ' clamp(310px,27%,398px)'),
        }}
      >
        {!fold && (
          <div className="ea-side">
            <Controls j={j} filters={filters} filter={(p) => filter({ ...filters, ...p })} />
          </div>
        )}
        <div className="ea-stage">
          {a && r ? (
            <>
              <div className="ea-row">
                <strong>{r.source.name}</strong>
                <small>
                  {r.sourceType} · {r.source.profile} → sRGB8
                </small>
              </div>
              <Preview a={a} b={j.b} target={target} update={update} />
              <Chart list={r.extractedColors} pick={pick} />
            </>
          ) : (
            <div className="ea-empty">
              <div className="ea-icon">◉</div>
              <h2>{txt.imageAnalyzer}</h2>
              <p>
                {t(
                  'Analyze the current document, paste or drop an image.',
                  '현재 문서를 분석하거나 이미지를 붙여넣고 끌어 놓으세요.',
                )}
              </p>
              <button disabled={!ready || !!j.busy} onClick={run}>
                {t('Analyze source', '분석 시작')}
              </button>
            </div>
          )}
        </div>
        {!hide && (
          <div className="ea-side ea-right" key={pane}>
            {['Compare', 'History', 'Batch'].includes(pane) ? (
              <Records j={j} pane={pane} />
            ) : !r ? (
              <p>
                {t(
                  'Extract colors to see the palette and distribution.',
                  '색상 추출 후 팔레트와 분포를 볼 수 있습니다.',
                )}
              </p>
            ) : pane === 'Statistics' ? (
              <Insights r={r} pick={pick} />
            ) : pane === 'Export' ? (
              <Export j={j} />
            ) : (
              <Library
                key={r.id}
                j={j}
                r={r}
                selected={selected}
                list={items}
                target={target}
                other={other}
                pick={pick}
                update={update}
              />
            )}
            {r && (
              <section>
                <small>
                  {r.settings.method} → {r.analysisMethod} · {r.methodReason} ·{' '}
                  {r.unique ?? '>262144'} RGB · {r.analysisQuality} · {r.settings.sampling}
                  {r.analysisMethod === 'K-Means' && !r.converged && (
                    <p>
                      {t(
                        'Iteration limit reached. Increase iterations for a closer fit.',
                        '반복 한도에 도달했습니다. 더 정밀한 분석에는 반복 횟수를 늘리세요.',
                      )}
                    </p>
                  )}
                  <br />
                  {r.settings.preset} · {t('Valid samples', '유효 샘플')}{' '}
                  {r.validPixelCount.toLocaleString()} · w {r.effectiveWeight.toFixed(2)}
                  <br />
                  {t(
                    'User-defined regions. Lighting changes material colors.',
                    '직접 지정한 영역입니다. 조명에 따라 소재 색상이 달라집니다.',
                  )}
                </small>
              </section>
            )}
          </div>
        )}
      </div>
      {r && <Strip list={items} pick={pick} />}
      {j.errors.length > 0 && (
        <div className="ea-errors" role="alert">
          {j.errors.join(' / ')}
        </div>
      )}
      <div className="ea-foot">
        <button className="ea-primary" disabled={!ready} onClick={run}>
          {t('Extract Colors', '색상 추출')}
        </button>
        <span role="status">
          {j.storage
            ? t('Storage full', '저장 공간 부족')
            : j.busy ||
              (stale
                ? t('Source changed · reanalyze', '원본 변경됨 · 다시 분석하세요')
                : j.status || t('Ready', '준비'))}
        </span>
        {r && (
          <small>
            {r.width} × {r.height} ·{' '}
            {r.full ? t('Full pixels', '전체 픽셀') : t('Estimate', '추정')} ·{' '}
            {r.sampleCount.toLocaleString()} {t('samples', '샘플')} · {r.elapsedTime.toFixed(0)} ms
            {JSON.stringify(o) !== JSON.stringify(r.settings)
              ? t(' · Settings changed', ' · 설정 변경됨')
              : ''}
          </small>
        )}
        {j.busy && (
          <>
            <progress value={j.progress} max={1} />
            <button onClick={j.skip}>{t('Skip', '건너뛰기')}</button>
            <button onClick={j.cancel}>{t('Cancel all', '전체 취소')}</button>
          </>
        )}
      </div>
    </dialog>
  )
}
