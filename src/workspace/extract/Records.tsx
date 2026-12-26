import { useState, useMemo } from 'react'
import { hex } from '../../core/chroma/text'
import { ui } from '../../stores/chroma'
import { usePalettes, storePalette } from '../../stores/palette'
import { collections } from '../../core/chroma/palette/collections'
import { options } from '../../core/chroma/extract/settings'
import {
  compare,
  masses,
  transport,
  combined,
  toPalette,
} from '../../core/chroma/extract/interpret'
import type { Result } from '../../core/chroma/extract/runner'
import { summary } from '../../core/chroma/extract/report'
import { native } from '../../core/chroma/palette/files'
import { download } from '../harmony/Tools'
import { Options, useT } from '../chroma/controls'
import { Num } from './Controls'
import { type Jobs } from './jobs'
import { setInk } from './Library'
import { Histogram, pc, Strip } from './Charts'
export function Records({ j, pane }: { j: Jobs; pane: string }) {
  const t = useT(),
    { a, b, files, tab, o, run, remember, list, history, results, guard, reference } = j
  const [sort, order] = useState<'Recent' | 'Name' | 'Lightness'>('Recent'),
    [mode, combine] = useState<'Equal' | 'Pixels' | 'Custom'>('Equal')
  const [weights, set] = useState<Record<string, number>>({}),
    [id, library] = useState('')
  const books = [
    ...usePalettes((s) => s.history.now.user),
    ...(tab?.doc.palettes ?? []),
    ...collections,
  ].filter((p) => !p.deleted)
  const book = books.find((p) => p.id === id)
  const items = useMemo(
    () =>
      pane === 'Batch' && list.length && options.safeParse(o).success
        ? combined(
            list.map((v) => v.r),
            mode,
            weights,
            o,
          )
        : [],
    [o, list, weights, mode, pane],
  )
  const base = list[0]?.r
  const visible: Result[] =
    pane === 'History'
      ? history.map(({ r }) => list.find((v) => v.r.id === r.id) ?? { r })
      : [...list].sort((a, b) =>
          sort === 'Recent'
            ? 0
            : sort === 'Name'
              ? a.r.source.name.localeCompare(b.r.source.name)
              : a.r.fingerprint.mean - b.r.fingerprint.mean,
        )
  const batch = () =>
    list
      .filter((v) => v.r.extractedColors.length)
      .map(({ r }, i) => toPalette(r, r.extractedColors, 'Analysis ' + (i + 1)))
  return (
    <>
      {pane === 'Batch' && (
        <>
          <div className="ea-cap">
            {t('Batch Analysis', '일괄 분석')} · {files.length}
          </div>
          {files.map((f, i) => (
            <div key={i} className="ea-row">
              <span>{f.name}</span>
              <button disabled={!!j.busy} onClick={() => j.queue(files.filter((v) => v !== f))}>
                ×
              </button>
            </div>
          ))}
          <div className="ea-actions">
            <button
              disabled={!files.length || !!j.busy}
              onClick={() =>
                run(files.map((file) => ({ type: 'External', file, name: file.name })))
              }
            >
              {t('Analyze queue', '대기열 분석')}
            </button>
            <button
              disabled={!tab || !!j.busy}
              onClick={() =>
                run(
                  tab!.selected.slice(0, 16).map((layer) => ({
                    type: 'Layer',
                    layer,
                    name: tab!.doc.layers.find((l) => l.id === layer)!.name,
                  })),
                )
              }
            >
              {t('Individual layers', '레이어별 분석')}
            </button>
          </div>
          <small>
            {t(
              'Up to 16 per batch. Combined palette uses the result list below.',
              '일괄 처리 최대 16개. 아래 결과 목록을 통합합니다.',
            )}
          </small>
          {base && (
            <>
              <Options
                label="Weight"
                items={['Equal', 'Pixels', 'Custom']}
                value={mode}
                on={combine}
              />
              <Strip list={items} pick={(g) => setInk(g.color)} />
              <div className="ea-actions">
                <button
                  disabled={!items.length}
                  onClick={() => guard(() => storePalette(toPalette(base, items, 'Combined')))}
                >
                  {t('Save combined', '통합 저장')}
                </button>
                <button onClick={() => ui({ palettes: { items: batch() }, analyzer: false })}>
                  {t('Save all palettes', '일괄 팔레트 저장')}
                </button>
                <button
                  onClick={() =>
                    guard(() =>
                      download('analysis.json', JSON.stringify(list.map((v) => summary(v.r)))),
                    )
                  }
                >
                  JSON
                </button>
                <button
                  onClick={() => guard(() => download('analysis.bcolorlib', native(batch())))}
                >
                  BColorLib
                </button>
              </div>
            </>
          )}
        </>
      )}
      {pane === 'History' && (
        <div className="ea-row">
          {t('Analysis History', '분석 기록')}
          <button onClick={() => remember([])}>{t('Clear history', '기록 초기화')}</button>
        </div>
      )}
      {pane === 'Compare' && (
        <>
          <div className="ea-cap">{t('Compare Images', '이미지 비교')}</div>
          {a && b && (
            <>
              {[a, b].map((v, i) => (
                <div key={i}>
                  <strong>
                    {i ? 'B' : 'A'} · {v.r.source.name}
                  </strong>
                  <Strip list={v.r.extractedColors} pick={(g) => setInk(g.color)} />
                  <Histogram label="Hue" data={v.r.fingerprint.hue} color="hue" />
                </div>
              ))}
              {Object.entries(compare(a.r, b.r)).map(([k, v]) => (
                <div className="ea-row" key={k}>
                  {k === 'score' ? t('Color similarity', '색상 유사도') : 'Δ ' + k}
                  <b>{k === 'score' ? v.toFixed(2) + '%' : v.toFixed(4)}</b>
                </div>
              ))}
              <div className="ea-actions">
                <button onClick={() => guard(() => storePalette(toPalette(b.r)))}>
                  {t('Save B', 'B 저장')}
                </button>
                <button
                  onClick={() =>
                    guard(() =>
                      navigator.clipboard.writeText(
                        b.r.extractedColors.map((g) => hex(g.color)).join(' '),
                      ),
                    )
                  }
                >
                  {t('Copy B', 'B 복사')}
                </button>
                <button onClick={() => reference(undefined)}>{t('Remove B', 'B 제거')}</button>
              </div>
            </>
          )}
          <select aria-label="Compare palette" value={id} onChange={(e) => library(e.target.value)}>
            <option value="">{t('Compare palette…', '팔레트 비교…')}</option>
            {books.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {book && a && (
            <strong>ΔOK · {pc(1 - transport(a.r.fingerprint.palette, masses(book)))}</strong>
          )}
          <small>
            {t(
              'Analyze each source, then choose A and B. Click a swatch to set foreground.',
              '대상을 각각 분석한 뒤 A와 B를 고르세요. 견본 클릭으로 전경색을 설정합니다.',
            )}
          </small>
        </>
      )}
      {pane !== 'History' && (
        <Options label="Sort" items={['Recent', 'Name', 'Lightness']} value={sort} on={order} />
      )}
      {visible.map((v) => {
        const r = v.r,
          item = history.find((x) => x.r.id === r.id)
        return (
          <section key={r.id}>
            <strong>{r.source.name}</strong>
            <small>
              {new Date(r.createdAt).toLocaleString()} · {r.analysisMethod} · {r.analysisQuality} ·{' '}
              {r.extractedColors.length}
            </small>
            <Strip list={r.extractedColors} pick={(g) => setInk(g.color)} />
            {mode === 'Custom' && (
              <Num
                label="Weight"
                value={weights[r.id] ?? 1}
                max={10000}
                on={(value) => set({ ...weights, [r.id]: Math.max(0, value) })}
              />
            )}
            <div className="ea-actions">
              <button aria-pressed={a?.r.id === r.id} onClick={() => j.show(v)}>
                A
              </button>
              <button aria-pressed={b?.r.id === r.id} onClick={() => reference(v)}>
                B
              </button>
              <button onClick={() => j.edit(r.settings)}>{t('Reuse', '설정 사용')}</button>
              {item && (
                <button
                  onClick={() =>
                    remember(history.map((x) => (x === item ? { ...x, star: !x.star } : x)))
                  }
                >
                  {item.star ? '★' : '☆'}
                </button>
              )}
              <button onClick={() => download('analysis.json', JSON.stringify(summary(r)))}>
                JSON
              </button>
              <button
                aria-label="Remove result"
                onClick={() => {
                  if (pane === 'History') remember(history.filter((x) => x !== item))
                  else results(list.filter((x) => x.r.id !== r.id))
                  if (b?.r.id === r.id) reference(undefined)
                }}
              >
                ×
              </button>
            </div>
          </section>
        )
      })}
    </>
  )
}
