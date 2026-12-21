import { useText } from '../../i18n'
import { useLasso } from '../../stores/lasso'
import { useMagnetic } from '../../stores/magnetic'
export function MagneticNote() {
  const t = useText(),
    m = useMagnetic(),
    v = useLasso(),
    s = m.stats
  const note = v.error
    ? t[v.error]
    : v.busy
      ? t.selWork
      : m.replace
        ? t.lpDrawHint
        : m.working
          ? t.mgWorking
          : v.path.closed
            ? t.mgAdjust
            : m.weak
              ? t.mgGapHint
              : v.mode
                ? t.mgFollow
                : t.mgChoose
  return (
    <div className="sel-note lp-note" role="status" data-working={m.working} data-weak={m.weak}>
      {note}{' '}
      {v.mode && !v.path.closed && s && (
        <span>
          {' '}
          · {t.mgScore} {Math.round(m.score * 100)}%
        </span>
      )}
      {m.style.diagnostics && s && (
        <div>
          {s.ms.toFixed(1)} ms · {t.mgVisited} {s.visited} · {t.mgCache}{' '}
          {(s.bytes / 1048576).toFixed(1)} MiB · {t.mgHits} {s.hits}/{s.misses} · 1/{s.scale}
        </div>
      )}
    </div>
  )
}
