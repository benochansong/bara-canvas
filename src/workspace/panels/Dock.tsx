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
import { percent, MAX_ZOOM, MIN_ZOOM } from '../../engines/render/coordinates'

function Navigator({ tab }: { tab?: Tab }) {
  const t = useText()
  const zoom = useWorkspace((s) => s.zoom)
  const z = tab?.view.zoom ?? 1
  const [expanded, toggle] = useState(true)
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
              <Canvas doc={tab.doc} navigatorView={tab.view} />
            ) : (
              <>
                <ImageIcon />
                {t.noDoc}
              </>
            )}
          </div>
          <div className="range">
            <span>{percent(z)}</span>
            <button disabled={!tab} aria-label={t.zoomOut} onClick={() => zoom(z / 1.25)}>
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
            <button disabled={!tab} aria-label={t.zoomIn} onClick={() => zoom(z * 1.25)}>
              <Plus />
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
        <span>{t.normal}</span>
        {t.opacity} {Math.round(active.opacity * 100)}%
      </div>
      <div className="layer-list">
        {doc.layers
          .slice()
          .reverse()
          .map((layer) => (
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
                  <Canvas doc={doc} layer={layer} />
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
