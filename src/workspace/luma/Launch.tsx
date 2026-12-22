import { lazy, Suspense, useEffect } from 'react'
import { ui, close, type Start } from './state'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { useLang } from '../channels/ui'
import { families, presets, type Settings } from '../../engines/luma/model'
import { layer } from '../../services/channels'
import { masks } from '../../engines/luma/dependencies'
import './style.css'
const Studio = lazy(() => import('./Studio').then((m) => ({ default: m.Studio })))
const Exposure = lazy(() => import('./Exposure').then((m) => ({ default: m.Exposure })))
function open(t: Tab, mode: Start['mode'], preset?: Settings) {
  if (!t.pending && !t.solo) ui.setState({ session: t.session, stateId: t.stateId, mode, preset })
}
export function lumaMenu(t?: Tab) {
  return (['luStudio', 'luExposure'] as const).map((key, i) => ({
    key,
    divider: i === 0,
    disabled: !t || !!t.pending || !!t.solo,
    run: () => t && open(t, key),
  }))
}
export function LuminosityDialogs() {
  const s = ui(),
    t = useWorkspace(current)
  const stale = !!s.mode && (!t || t.session !== s.session || t.stateId !== s.stateId)
  useEffect(() => {
    if (stale && ui.getState() === s) close()
  }, [stale, s])
  if (!t || !s.mode || stale) return null
  return (
    <Suspense>
      {s.mode === 'luStudio' ? <Studio tab={t} initial={s.preset} /> : <Exposure tab={t} />}
    </Suspense>
  )
}
export function LuminosityPanel({ tab: t }: { tab: Tab }) {
  const tr = useText(),
    l = useLang(),
    a = layer(t.doc)
  const m = a && masks(a).find((x) => x?.luminosity)?.luminosity
  return (
    <div className="ch ch-panel lu-panel">
      <button
        className="ch-primary"
        disabled={!!t.pending || !!t.solo}
        onClick={() => open(t, 'luStudio')}
      >
        {tr.luStudio}
      </button>
      {m && (
        <p>
          {l(m.value.type)} ·{' '}
          {m.mode === 'dynamic'
            ? l('Dynamic Mask', '동적 마스크')
            : l('Static Mask', '정적 마스크')}
        </p>
      )}
      {families.map((name, k) => (
        <section key={name}>
          <h4>{l(name)}</h4>
          <div className="lu-six">
            {Array.from({ length: 6 }, (_, i) => (
              <button
                disabled={!!t.pending || !!t.solo}
                key={i}
                onClick={() => open(t, 'luStudio', presets[k * 6 + i]!.value)}
              >
                {name[0]!.toUpperCase()}
                {i + 1}
              </button>
            ))}
          </div>
        </section>
      ))}
      <h4>{tr.luExposure}</h4>
      <button disabled={!!t.pending || !!t.solo} onClick={() => open(t, 'luExposure')}>
        {tr.luExposure}
      </button>
    </div>
  )
}
