import { useEffect, useState } from 'react'
import { statistics, type Stats } from '../../core/chroma/batch'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import type { Tab } from '../../stores/workspace'
import { getTab } from '../../services/selection'
import { useT } from './controls'
export function fresh(a: Tab, b?: Tab) {
  return (
    a.session === b?.session &&
    a.stateId === b.stateId &&
    a.doc.id === b.doc.id &&
    a.doc.revision === b.doc.revision
  )
}
export async function analyze(tab: Tab, signal: AbortSignal, progress: (p: number) => void) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('../../workers/chroma.worker.ts', import.meta.url), {
    type: 'module',
  })
  const result = statistics(new Uint8Array()),
    { doc } = tab
  const check = () => {
    signal.throwIfAborted()
    if (!fresh(tab, getTab())) throw Error('smartStale')
  }
  try {
    for (let y = 0; y < doc.height; y += 128) {
      check()
      const box = { x: 0, y, width: doc.width, height: Math.min(doc.height - y, 128) }
      const pixels = sample(doc, { ...initial, source: 'mgAll', effects: true }, box, 1).data
      const item = await new Promise<Stats>((resolve, reject) => {
        const cancel = () => reject(signal.reason)
        signal.addEventListener('abort', cancel, { once: true })
        worker.onmessage = (e) => {
          signal.removeEventListener('abort', cancel)
          resolve(e.data)
        }
        worker.onerror = worker.onmessageerror = () => {
          signal.removeEventListener('abort', cancel)
          reject(Error('workerError'))
        }
        worker.postMessage({ pixels, raw: doc.chroma?.interpretation === 'data' }, [pixels.buffer])
      })
      check()
      result.count += item.count
      result.sum += item.sum
      item.bins.forEach((n, i) => (result.bins[i] = result.bins[i]! + n))
      progress((y + box.height) / doc.height)
    }
    return result
  } finally {
    worker.terminate()
  }
}
export function Analysis({ tab }: { tab: Tab }) {
  const t = useT(),
    [job, start] = useState<AbortController>(),
    [value, set] = useState<Stats>(),
    [failed, fail] = useState(false),
    [progress, report] = useState(0)
  useEffect(() => {
    if (!job) return
    const controller = new AbortController(),
      signal = controller.signal
    const cancel = () => controller.abort()
    job.signal.addEventListener('abort', cancel)
    analyze(tab, signal, report)
      .then((result) => {
        if (!signal.aborted && fresh(tab, getTab())) set(result)
      })
      .catch(() => {
        if (!signal.aborted) fail(true)
      })
      .finally(() => {
        if (!signal.aborted) start(undefined)
      })
    return () => {
      job.signal.removeEventListener('abort', cancel)
      controller.abort()
    }
  }, [tab, job])
  const max = value ? Math.max(1, ...value.bins) : 1
  return (
    <>
      <button
        onClick={() => {
          job?.abort()
          start(job ? undefined : new AbortController())
          fail(false)
          report(0)
        }}
      >
        {job
          ? t('Cancel', '취소') + ' ' + Math.round(progress * 100) + '%'
          : t('Analyze histogram', '히스토그램 분석')}
      </button>
      {failed && <small role="alert">{t('Analysis interrupted', '분석 중단')}</small>}
      {value && (
        <>
          <svg className="bc-hist" height="55" viewBox="0 0 256 50" preserveAspectRatio="none">
            <path
              fill="none"
              stroke="var(--bc)"
              d={Array.from(value.bins, (n, i) => 'M' + i + ' 50v-' + (n * 50) / max).join(' ')}
            />
          </svg>
          <small>
            {tab.doc.chroma?.interpretation === 'data' ? 'R' : 'Y'} ·{' '}
            {value.count ? (value.sum / value.count).toFixed(5) : '—'} · {value.count} px
          </small>
        </>
      )}
    </>
  )
}
