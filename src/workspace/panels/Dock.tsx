import { useState } from 'react'
import {
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  ChevronDown,
  ChevronRight,
  Scan,
  SlidersHorizontal,
} from 'lucide-react'
import { current, useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Canvas } from '../viewport/Canvas'
import { HistoryPanel } from './history/History'
import { useHistoryUI } from '../../stores/history'
import { LayerList } from './layers/Panel'
import type { MenuItem } from '../menus/MenuBar'
import type { RasterDocument } from '../../core/document/model'
import './layers/layers.css'
import { display, useDisplay } from '../../stores/display'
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
export function Dock({ menu, screen }: { menu: MenuItem[]; screen?: RasterDocument }) {
  const tab = useWorkspace(current)
  const t = useText()
  const active = useHistoryUI((s) => s.active)
  const set = (active: 'layers' | 'channels' | 'history') => useHistoryUI.setState({ active })
  return (
    <aside className="dock">
      <Navigator tab={tab && screen ? { ...tab, doc: screen } : tab} />
      {!tab && <Colors />}
      <section className="layers">
        <div className="panel-tabs">
          {(['layers', 'channels', 'history'] as const).map((key) => (
            <button key={key} aria-pressed={active === key} onClick={() => set(key)}>
              {t[key]}
            </button>
          ))}
        </div>
        {active === 'history' && tab ? (
          <HistoryPanel key={tab.historyId} tab={tab} />
        ) : active === 'layers' && tab ? (
          <LayerList key={tab.session} tab={tab} menu={menu} screen={screen!} />
        ) : (
          <div className="empty">
            <Layers />
            {active === 'layers' ? t.noLayers : t.planned}
          </div>
        )}
      </section>
      <button
        className="heading properties"
        disabled={!tab?.selected.length}
        onClick={() => menu.find((m) => m.key === 'properties')?.run?.()}
      >
        <SlidersHorizontal />
        {t.properties}
        <div className="spacer" />
        <ChevronRight />
      </button>
    </aside>
  )
}
