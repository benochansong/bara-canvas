import { useState, useEffect, useRef } from 'react'
import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  PenLine,
  ChevronDown,
  ChevronRight,
  Scan,
  SlidersHorizontal,
} from 'lucide-react'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Canvas } from '../viewport/Canvas'
import { panelOrder } from '../../engines/render/compositor'
import { display, useDisplay } from '../../stores/display'
import { modes, type BlendMode } from '../../core/layer/blend'
import { INTERACTIVE_MAX as MAX_ZOOM } from '../../engines/render/viewport'
import { percent, MIN_ZOOM } from '../../engines/render/coordinates'

function Navigator({ tab }: { tab?: Tab }) {
  const t = useText()
  const zoom = useWorkspace((s) => s.zoom)
  const z = tab?.view.zoom ?? 1
  const expanded = useDisplay((s) => s.navigator)
  const toggle = (navigator: boolean) => display({ navigator })
  const Chevron = expanded ? ChevronDown : ChevronRight
  return (
    <section>
      <button className="heading" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
        <Scan />
        {t.navigator}
        <div className="spacer" />
        <Chevron />
      </button>
      {expanded && (
        <div className="navigator">
          <div className="preview">
            {tab ? (
              <Canvas session={tab.session} doc={tab.doc} navigatorView={tab.view} />
            ) : (
              <>
                <ImageIcon />
                {t.noDoc}
              </>
            )}
          </div>
          <div className="range">
            <span>{percent(z)}</span>
            <button disabled={!tab} aria-label={t.zoomOut} onClick={() => zoom('out')}>
              <Minus />
            </button>
            <input
              type="range"
              aria-label={t.zoomLevel}
              min={Math.log(MIN_ZOOM)}
              max={Math.log(MAX_ZOOM)}
              step="any"
              value={Math.log(z)}
              disabled={!tab}
              onChange={(e) => zoom(Math.exp(Number(e.target.value)))}
            />
            <button disabled={!tab} aria-label={t.zoomIn} onClick={() => zoom('in')}>
              <Plus />
            </button>
            <button disabled={!tab} title={t.fit} aria-label={t.fit} onClick={() => zoom('fit')}>
              <Scan />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
function Colors() {
  const t = useText()
  const [active, set] = useState<'color' | 'swatches'>('color')
  return (
    <section>
      <div className="panel-tabs">
        {(['color', 'swatches'] as const).map((key) => (
          <button key={key} aria-pressed={active === key} onClick={() => set(key)}>
            {t[key]}
          </button>
        ))}
        <small>{t.planned}</small>
      </div>
      <div className={'palette ' + active} aria-hidden="true">
        <div />
        <div />
      </div>
    </section>
  )
}
export function LayerList({ tab, rename }: { tab: Tab; rename: (id: string) => void }) {
  const t = useText()
  const { edit, selectLayer } = useWorkspace()
  const { doc } = tab
  const active = doc.layers.find((l) => l.id === doc.activeLayerId)!
  return (
    <>
      <div className="layer-mode">
        <select
          aria-label={t.blend}
          disabled={active.locked}
          value={active.blendMode}
          onChange={(e) => edit(active.id, { blendMode: e.target.value as BlendMode })}
        >
          {modes.map((mode) => (
            <option key={mode} value={mode}>
              {t[mode]}
            </option>
          ))}
        </select>
        {t.opacity}
        <input
          aria-label={t.opacity}
          disabled={active.locked}
          type="number"
          min="0"
          max="100"
          key={active.id + active.opacity}
          defaultValue={Math.round(active.opacity * 100)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) => {
            const value = e.currentTarget.valueAsNumber
            if (Number.isFinite(value)) edit(active.id, Math.max(0, Math.min(100, value)) / 100)
            e.target.value = String(Math.round(active.opacity * 100))
          }}
        />{' '}
        %
      </div>
      <div className="layer-list">
        {panelOrder(doc.layers).map((layer) => (
          <div className={'layer ' + (active === layer ? 'chosen' : '')} key={layer.id}>
            <button
              aria-label={layer.visible ? t.hide : t.show}
              title={layer.visible ? t.hide : t.show}
              onClick={() => edit(layer.id, !layer.visible)}
            >
              {layer.visible ? <Eye /> : <EyeOff />}
            </button>
            <button
              className="select-layer"
              onClick={() => selectLayer(layer.id)}
              onDoubleClick={() => rename(layer.id)}
            >
              <span className="thumbnail">
                <Canvas session={tab.session} doc={doc} layer={layer} />
              </span>
              <span>{layer.name}</span>
            </button>
            <button
              title={t.rename}
              aria-label={t.rename}
              onClick={() => {
                selectLayer(layer.id)
                rename(layer.id)
              }}
            >
              <PenLine />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
export function Dock({ rename }: { rename: (id: string) => void }) {
  const tab = useWorkspace(current)
  const t = useText()
  const [active, set] = useState<'layers' | 'channels' | 'history'>('layers')
  const previous = useRef(tab?.doc.id)
  useEffect(() => {
    if (previous.current !== tab?.doc.id) set('layers')
    previous.current = tab?.doc.id
  }, [tab?.doc.id])
  return (
    <aside className="dock">
      <Navigator tab={tab} />
      <Colors />
      <section className="layers">
        <div className="panel-tabs">
          {(['layers', 'channels', 'history'] as const).map((key) => (
            <button key={key} aria-pressed={active === key} onClick={() => set(key)}>
              {t[key]}
            </button>
          ))}
        </div>
        {active === 'layers' && tab ? (
          <LayerList tab={tab} rename={rename} />
        ) : (
          <div className="empty">
            <Layers />
            {active === 'layers' ? t.noLayers : t.planned}
          </div>
        )}
      </section>
      <section className="heading properties">
        <SlidersHorizontal />
        {t.properties}
        <small>{t.planned}</small>
        <ChevronRight />
      </section>
    </aside>
  )
}
