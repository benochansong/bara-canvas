import { Maximize, Minus, Plus, Scan, PanelRight, Undo2, Redo2 } from 'lucide-react'
import { current, useWorkspace } from '../../stores/workspace'
import { percent } from '../../engines/render/coordinates'
import { useText } from '../../i18n'
import { tools } from './Toolbar'
import { status } from '../../services/lifecycle'
import { VERSION } from '../../app/identity'

export function Options() {
  const t = useText()
  const state = useWorkspace()
  const { tool, temporaryHand, zoom, dock, history } = state
  const tab = current(state)
  const active = temporaryHand ? 'hand' : tool
  const Icon = tools[active]
  const value = tab?.view.zoom ?? 1
  return (
    <div className="options">
      <span className="active-tool">
        <Icon />
        {t[active]}
      </span>
      <span className="rule" />
      <button
        disabled={!tab}
        aria-label={t.zoomOut}
        title={t.zoomOut}
        onClick={() => zoom(value / 1.25)}
      >
        <Minus />
      </button>
      <input
        key={percent(value)}
        disabled={!tab}
        className="percent"
        aria-label={t.zoomLevel}
        defaultValue={percent(value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.currentTarget.value = percent(value)
            e.currentTarget.blur()
          }
        }}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const n = Number(e.target.value.replace('%', ''))
          if (n > 0 && Number.isFinite(n) && n !== parseFloat(percent(value))) zoom(n / 100)
          e.target.value = percent(value)
        }}
      />
      <button
        disabled={!tab}
        title={t.zoomIn}
        aria-label={t.zoomIn}
        onClick={() => zoom(value * 1.25)}
      >
        <Plus />
      </button>
      <span className="rule" />
      <button disabled={!tab} onClick={() => zoom('fit')}>
        <Maximize />
        {t.fit}
      </button>
      <button disabled={!tab} onClick={() => zoom('actual')}>
        <Scan />
        {t.actual}
      </button>
      <div className="spacer" />
      <button
        title={t.undo}
        aria-label={t.undo}
        disabled={!tab?.past.length}
        onClick={() => history('undo')}
      >
        <Undo2 />
      </button>
      <button
        title={t.redo}
        aria-label={t.redo}
        disabled={!tab?.future.length}
        onClick={() => history('redo')}
      >
        <Redo2 />
      </button>
      <span className="rule" />
      <button
        title={t.panels}
        aria-label={t.panels}
        aria-pressed={dock}
        onClick={() => useWorkspace.setState({ dock: !dock })}
      >
        <PanelRight />
      </button>
    </div>
  )
}

export function Status() {
  const state = useWorkspace()
  const tab = current(state)
  const t = useText()
  const tool = state.temporaryHand ? 'hand' : state.tool
  const Icon = tools[tool]
  return (
    <footer className="status">
      <span>
        <i />
        {tab ? t[status(tab)] : t.ready}
      </span>
      {tab && (
        <>
          <span>{percent(tab.view.zoom)}</span>
          <span>
            {tab.doc.width} × {tab.doc.height} px
          </span>
          <span>
            {tab.doc.colorMode} / {tab.doc.bitDepth}
          </span>
        </>
      )}
      <span>
        <Icon />
        {t[tool]}
      </span>
      {tab && <small>{tool === 'hand' ? t.handHint : t.zoomHint}</small>}
      <div className="spacer" />
      BARA CANVAS v{VERSION}
    </footer>
  )
}
