import { purgeCaches } from '../../services/resources'
import { useState } from 'react'
import { Wordmark } from '../../assets/brand/Wordmark'
import { VERSION, SUBTITLE, SLOGAN } from '../../app/identity'
import { Dialog } from '../../components/Dialog'
import { useText } from '../../i18n'
import { registry } from '../../engines/file/registry'
import { cache } from '../../engines/render/cache'
import { fileStats } from '../../engines/file/pipeline'
import { processStats } from '../../engines/image/processing'
import { resources } from '../../services/resources'
import { recentFaults } from '../../services/faults'

declare const __BUILD_DATE__: string
export type Topic =
  | 'about'
  | 'getStarted'
  | 'formatsHelp'
  | 'limitsHelp'
  | 'systemHelp'
  | 'diagnoseHelp'
  | 'licensesHelp'
const steps = [
  'guideNew',
  'guideOpen',
  'guidePlace',
  'guideMove',
  'guideOrder',
  'guideCrop',
  'guideUndo',
  'guideSave',
  'guideExport',
  'guideRecover',
  'guideLayout',
  'guideLocale',
] as const
export function Help({
  topic,
  dismiss,
  recovery,
}: {
  topic: Topic
  dismiss: () => void
  recovery: () => void
}) {
  const t = useText()
  const [events] = useState(recentFaults)
  const licenses = (
    <a href={import.meta.env.BASE_URL + 'THIRD_PARTY_NOTICES.txt'} target="_blank" rel="noreferrer">
      {t.licensesHelp} ↗
    </a>
  )
  return (
    <Dialog title={t[topic]} dismiss={dismiss}>
      <section className="help-content">
        {topic === 'about' && (
          <>
            <Wordmark compact />
            <p>
              {SUBTITLE} · {SLOGAN}
            </p>
            <h3>v{VERSION} · Alpha</h3>
            <p>
              {t.buildInfo} · {import.meta.env.MODE} · {__BUILD_DATE__}
            </p>
            <p>{t.platformInfo}</p>
            <p>{t.noSave}</p>
            <p>{t.licenseInfo}</p>
            {licenses}
          </>
        )}
        {topic === 'getStarted' && (
          <ol>
            {steps.map((key) => (
              <li key={key}>{t[key]}</li>
            ))}
          </ol>
        )}
        {topic === 'formatsHelp' && (
          <>
            <p>{t.formatsDetail}</p>
            <dl>
              {Object.values(registry).map((row) => (
                <div key={row.name}>
                  <dt>{row.name}</dt>
                  <dd>
                    {t[row.status]} · .{row.extensions.join(' .')}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {topic === 'limitsHelp' && (
          <>
            <p>{t.limitsDetail}</p>
            <p>{t.guideRecover}</p>
            <button className="secondary" onClick={recovery}>
              {t.recoveryCenter}
            </button>
          </>
        )}
        {topic === 'licensesHelp' && (
          <>
            <p>{t.licenseInfo}</p>
            {licenses}
          </>
        )}
        {topic === 'systemHelp' && (
          <>
            <p>{t.platformInfo}</p>
            <p>{navigator.userAgent}</p>
            <p>
              {t.deviceDisplay} · {innerWidth} × {innerHeight} · DPR {devicePixelRatio}
            </p>
            <p>
              {['Worker', 'OffscreenCanvas', 'showSaveFilePicker', 'indexedDB', 'WebAssembly']
                .filter((k) => k in window)
                .join(' · ')}
            </p>
          </>
        )}
        {topic === 'diagnoseHelp' && (
          <>
            <p>
              {t.resourceCount} · {resources.count}
            </p>
            <p>
              {t.cacheMemory} · {(cache.bytes / 1048576).toFixed(2)} MiB
            </p>
            <p>
              {t.activeWorkers} · {fileStats.workers + processStats.workers}
            </p>
            <button
              className="secondary"
              onClick={() => {
                purgeCaches()
                window.dispatchEvent(new Event('resize'))
                dismiss()
              }}
            >
              {t.rebuildCache}
            </button>
            <button className="secondary" onClick={recovery}>
              {t.recoveryCenter}
            </button>
            {!events.length && <p>{t.diagnoseEmpty}</p>}
            {events.map((e, i) => (
              <article key={i}>
                <small>
                  {new Date(e.time).toLocaleTimeString()} · {e.code} · {e.category} · {e.module} ·{' '}
                  {e.details}
                </small>
                <p>
                  {t[e.key]} {e.recoverable && t[e.action]}
                </p>
              </article>
            ))}
          </>
        )}
      </section>
    </Dialog>
  )
}
