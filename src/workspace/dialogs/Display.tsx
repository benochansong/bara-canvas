import { useSyncExternalStore } from 'react'
import { X } from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useDisplay, display, choices } from '../../stores/display'
import { defaults } from '../../engines/render/types'
import { diagnostics } from '../../engines/render/diagnostics'
import { cache, MiB } from '../../engines/render/cache'
import { percent } from '../../engines/render/coordinates'
import { resources } from '../../services/resources'
import type { Tab } from '../../stores/workspace'

export function DisplayPreferences() {
  const t = useText()
  const settings = useDisplay()
  function field(key: keyof typeof choices, label: TextKey) {
    return (
      <div className="setting">
        {t[label]}
        <select
          aria-label={t[label]}
          value={settings[key]}
          onChange={(e) =>
            display({
              [key]: typeof settings[key] === 'number' ? Number(e.target.value) : e.target.value,
            })
          }
        >
          {choices[key].map((value) => (
            <option key={value} value={value}>
              {typeof value === 'string'
                ? t[value]
                : key === 'checker'
                  ? t[value === 4 ? 'small' : value === 8 ? 'medium' : 'large']
                  : value + (key === 'limit' ? ' MiB' : ' px')}
            </option>
          ))}
        </select>
      </div>
    )
  }
  return (
    <details className="display-prefs">
      <summary>{t.display}</summary>
      <div className="setting">
        {t.workspaceColor}
        <input
          aria-label={t.workspaceColor}
          type="color"
          value={settings.background}
          onChange={(e) => display({ background: e.target.value })}
        />
      </div>
      {field('grid', 'grid')}
      {settings.grid === 'solid' ? (
        <div className="setting">
          {t.solid}
          <input
            type="color"
            aria-label={t.solid}
            value={settings.solid}
            onChange={(e) => display({ solid: e.target.value })}
          />
        </div>
      ) : (
        field('checker', 'checker')
      )}
      {field('quality', 'qualityMode')}
      {field('smoothing', 'smoothing')}
      {field('wheel', 'wheel')}
      <h3>{t.performance}</h3>
      <div className="setting">
        {t.renderer}
        <span>Canvas 2D</span>
      </div>
      {field('limit', 'cacheLimit')}
      {field('tiles', 'tiles')}
      {field('tileSize', 'tileSize')}
      <div className="setting">
        {t.diagnostics}
        <input
          type="checkbox"
          aria-label={t.diagnostics}
          checked={settings.diagnostics}
          onChange={(e) => display({ diagnostics: e.target.checked })}
        />
      </div>
      <button onClick={() => display(defaults)}>{t.restore}</button>
    </details>
  )
}
export function Monitor({ tab, embedded }: { tab: Tab; embedded?: boolean }) {
  const t = useText()
  const m = useSyncExternalStore(diagnostics.subscribe, () => diagnostics.get(tab.session))
  const ratio = m && m.hits + m.misses ? percent(m.hits / (m.hits + m.misses)) : '—'
  const bytes = resources.bytes(tab.doc) + cache.bytes
  return (
    <aside className="metrics">
      <header>
        {t.diagnostics}
        {!embedded && (
          <button aria-label={t.close} onClick={() => display({ diagnostics: false })}>
            <X />
          </button>
        )}
      </header>
      <div>
        {m?.backend ?? 'Canvas 2D'} · {tab.doc.width} × {tab.doc.height}
      </div>
      <div>
        DPR {window.devicePixelRatio} · {percent(tab.view.zoom)}
      </div>
      <div>
        {t.exposed}
        <b>
          {[
            typeof WebGL2RenderingContext !== 'undefined' ? 'WebGL2' : '',
            'gpu' in navigator ? 'WebGPU' : '',
          ]
            .filter(Boolean)
            .join(', ') || '—'}
        </b>
      </div>
      {m && (
        <>
          <div>
            {t.renderTime}
            <b>{m.ms.toFixed(2)} ms</b>
          </div>
          <div>
            {t.interval}
            <b>{m.interval === null ? '—' : m.interval.toFixed(1) + ' ms'}</b>
          </div>
          <div>
            {t.frames}
            <b>
              {m.count} · {m.full} / {m.partials}
            </b>
          </div>
          <div>
            {t.compositions}
            <b>{m.composites}</b>
          </div>
          <div>
            {t.visibleTiles}
            <b>
              {m.visibleTiles} / {m.tiles}
            </b>
          </div>
          <div>
            {t.hitRate}
            <b>{ratio}</b>
          </div>
          <div>
            {t.cacheMemory}
            <b>{(cache.bytes / MiB).toFixed(1)} MiB</b>
          </div>
          <div>
            {t.estimated}
            <b>{(bytes / MiB).toFixed(1)} MiB</b>
          </div>
          {m.fallback && <p>{t.fallback}</p>}
        </>
      )}
    </aside>
  )
}
