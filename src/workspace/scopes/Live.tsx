import { useState, useEffect, useRef, type ReactNode } from 'react'
import { look, defaults, plots, type Plot } from '../../core/chroma/scopes/model'
import { identify, frameInput } from '../../core/chroma/scopes/sampling'
import { run } from '../../core/chroma/scopes/runner'
import { sampleImage } from '../../core/chroma/lut/validation'
import type { Result } from '../../core/chroma/scopes/engine'
import { Chart } from './Plot'
import { Select } from './ui'
import { fmt } from './chart'
import { useT } from '../chroma/controls'
export function Live({
  image,
  out,
  stage,
  children,
}: {
  image: ImageData
  out: ImageData
  stage: 'Grade' | 'LUT'
  children?: ReactNode
}) {
  const t = useT(),
    [visible, show] = useState(false),
    [frozen, hold] = useState(false),
    [p, set] = useState<Plot>('Waveform')
  const [pair, change] = useState<Result[]>(),
    [error, fail] = useState(false)
  const cache = useRef({
    Draft: new WeakMap<ImageData, Result>(),
    Balanced: new WeakMap<ImageData, Result>(),
  })
  useEffect(() => {
    if (!visible || frozen) return
    const controller = new AbortController(),
      s = controller.signal
    const render = async (quality: 'Draft' | 'Balanced') => {
      try {
        const result = await Promise.all(
          [image, out].map(async (frame, i) => {
            const prev = cache.current[quality].get(frame)
            if (prev) return prev
            const tag = sampleImage(frame, i ? stage : 'Input', 1)
            const input = frameInput(frame, tag.stage)
            const result = (
              await run(
                input,
                identify(input, tag.stage),
                { ...defaults, quality, resolution: 128 },
                s,
              )
            ).result
            if (!s.aborted) cache.current[quality].set(frame, result)
            return result
          }),
        )
        if (!s.aborted) {
          change(result)
          fail(false)
        }
      } catch {
        if (!s.aborted) fail(true)
      }
    }
    let settle: number | undefined
    const timer = setTimeout(async () => {
      await render('Draft')
      if (!s.aborted) settle = window.setTimeout(() => void render('Balanced'), 350)
    }, 35)
    return () => {
      clearTimeout(timer)
      clearTimeout(settle)
      controller.abort()
    }
  }, [image, out, stage, visible, frozen])
  return (
    <>
      <div className="cg-row">
        <button aria-pressed={visible} onClick={() => show(!visible)}>
          {t('Scopes', '스코프')}
        </button>
        {visible && (
          <>
            <Select hide label={t('Monitor', '모니터')} list={plots} v={p} on={set} />
            <button aria-pressed={frozen} onClick={() => hold(!frozen)}>
              {frozen ? t('Resume', '재개') : t('Freeze', '고정')}
            </button>
            <small>
              {error
                ? t('Analysis failed', '분석 실패')
                : t('sRGB preview', 'sRGB 미리보기') + ' · ' + (pair?.[0]?.options.quality ?? '…')}
            </small>
          </>
        )}
      </div>
      {visible ? (
        <div style={{ display: 'flex', height: 150, gap: 4, flexShrink: 0 }}>
          {pair?.map((r, i) => (
            <div key={i} style={{ flex: 1, minWidth: 0, height: 125 }}>
              <small>
                {i ? stage : t('Input', '입력')} · Y′ {fmt(r.statistics['Y′'].mean)} · S{' '}
                {fmt(r.statistics.HSV.mean)} · ⚠ {r.flags.Clipping ?? 0} / {r.flags.Gamut ?? 0}
              </small>
              <Chart p={p} r={r} v={look} />
            </div>
          ))}
        </div>
      ) : (
        children
      )}
    </>
  )
}
