import { useLayoutEffect, useRef } from 'react'
import { X, Eye, RotateCcw, Save, ScanLine } from 'lucide-react'
import { useText, useLocale, setLanguage } from '../../i18n'
import { useModify, update } from '../../stores/modify'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { valid } from '../../services/selection'
import { close, commit, schedule } from '../../services/modify'
import { matteDefaults } from '../../engines/modify/settings'
import { initial } from '../../engines/modify/presets'
import { Preview } from './Preview'
import { Library } from './Library'
import { Stats } from './Stats'
import { Steps, Options, MatteControls } from './Controls'
import { Flag } from '../color/Controls'
import '../range/range.css'
import './modify.css'
export default function Editor({ tab }: { tab: Tab }) {
  const ref = useRef<HTMLDialogElement>(null),
    v = useModify(),
    t = useText(),
    lang = useLocale((s) => s.language)
  const s = v.result?.selection,
    l = v.result?.layer
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    const stop = useWorkspace.subscribe(() => {
      if (!valid(tab)) close()
    })
    if (!valid(tab)) close()
    return () => {
      stop()
      el.close()
    }
  }, [tab])
  const title = t[v.matte ?? 'moTitle']
  const status = v.error
    ? t[v.error]
    : v.busy
      ? t.preview + ' ' + Math.round(v.progress * 100) + '%'
      : s
        ? !s.mask.count
          ? t.moEmpty
          : !s.added && !s.removed
            ? t.moNone
            : s.mask.box.width +
              ' × ' +
              s.mask.box.height +
              ' px   ·   ' +
              (s.mask.sum / 255).toFixed(2) +
              ' px²   ·   +' +
              s.added +
              '   −' +
              s.removed
        : l
          ? (l.changed ? l.changed + ' px' : t.moNone) +
            (l.missing ? ' · ' + t.moMissing + ' ' + l.missing : '') +
            (l.skipped ? ' · ' + t.moSkipped + ' ' + l.skipped : '')
          : ''
  return (
    <dialog
      ref={ref}
      className="cr-dialog mo-dialog"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <ScanLine />
        <h2>{title}</h2>
        <small>{tab.doc.name}</small>
        <button onClick={() => setLanguage(lang === 'en' ? 'ko' : 'en')}>
          {lang === 'en' ? '한국어' : 'English'}
        </button>
        <button aria-label={t.close} onClick={close}>
          <X />
        </button>
      </header>
      <div className="mo-body">
        <div className="mo-left">
          <Preview />
        </div>
        <div className="mo-right">
          {!v.matte && (
            <div className="cr-tabs">
              {(['moSteps', 'moOptions', 'moStats', 'crPresets'] as const).map((panel) => (
                <button
                  key={panel}
                  aria-pressed={panel === v.panel}
                  onClick={() => update({ panel })}
                >
                  {t[panel]}
                </button>
              ))}
            </div>
          )}
          <div key={v.panel} className="mo-controls">
            {v.matte ? (
              <MatteControls />
            ) : v.panel === 'moSteps' ? (
              <Steps />
            ) : v.panel === 'moOptions' ? (
              <Options />
            ) : v.panel === 'moStats' ? (
              <Stats />
            ) : (
              <Library />
            )}
          </div>
        </div>
      </div>
      <div className="mo-status" role="status" data-warning={!!v.error || s?.mask.count === 0}>
        {status}
      </div>
      <footer>
        <button
          aria-pressed={v.original}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            update({ original: true })
          }}
          onLostPointerCapture={() => update({ original: false })}
          onKeyDown={(e) => {
            if (e.key === ' ') update({ original: true })
          }}
          onKeyUp={() => update({ original: false })}
          onBlur={() => update({ original: false })}
        >
          <Eye />
          {t.moOriginal}
        </button>
        <Flag label="moPreview" value={v.preview} on={(preview) => update({ preview })} />
        <button
          onClick={() =>
            schedule({ plan: initial(v.cmd), options: matteDefaults, index: 0, panel: 'moSteps' })
          }
        >
          <RotateCcw />
          {t.crReset}
        </button>
        {!v.matte && (
          <button onClick={() => update({ panel: 'crPresets' })}>
            <Save />
            {t.crSave}
          </button>
        )}
        <button onClick={close}>{t.cancel}</button>
        <button
          className="primary"
          disabled={!v.result || v.busy || v.committing || (!!l && !l.changed)}
          onClick={() => void commit()}
        >
          {t.moApply}
        </button>
      </footer>
    </dialog>
  )
}
