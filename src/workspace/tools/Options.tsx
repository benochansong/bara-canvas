import { VectorBar } from '../vector/Panel'
import { resources } from '../../services/resources'
import { useMasks } from '../../services/maskSession'
import { MaskBar } from '../masks/Controls'
import { useBrush, maskActive } from '../../stores/brush'
import { SquareDashed, ImageIcon } from 'lucide-react'
import { filtering } from '../../engines/local/model'
import { FilterOptions } from '../local/Panel'
import { RetouchOptions } from '../retouch/Panel'
import { isRetouch } from '../../engines/retouch/model'
import { PatchOptions } from '../patch/Panel'
import { HealingOptions } from '../healing/Panel'
import { CloneOptions } from '../clone/Panel'
import { useDrawing } from '../../stores/drawing'
import { icons } from '../brush/Group'
import { DropperOptions, BrushOptions } from '../brush/Controls'
import { lazy, Suspense, useMemo } from 'react'
import { SelectionOptions } from '../selection/Options'
import { SelectionStats } from '../selection/Overlay'
import { MeasureOptions } from '../precision/Menus'
import { CropOptions } from './Crop'
import { useImage } from '../../engines/image/controller'
import { MoveOptions } from './Transform'
import { Maximize, Minus, Plus, Scan, PanelRight, Undo2, Redo2 } from 'lucide-react'
import { current, useWorkspace } from '../../stores/workspace'
import { parseZoom } from '../../engines/render/viewport'
import { percent } from '../../engines/render/coordinates'
import { useText } from '../../i18n'
import { tools } from './Toolbar'
import { status } from '../../services/lifecycle'
import { VERSION } from '../../app/identity'

const QuickOptions = lazy(() => import('../quick/Options'))
const WandOptions = lazy(() => import('../wand/Options'))
const LassoOptions = lazy(() => import('../lasso/Options'))
export function Options() {
  const t = useText()
  const state = useWorkspace()
  const { tool, temporaryHand, zoom, dock, history } = state
  const tab = current(state)
  const active = temporaryHand ? 'hand' : tool
  const crop = useImage((s) => s.crop)
  const session = useMasks((s) => s.draft)
  if (tab && active === 'pen' && !session) return <VectorBar tab={tab} />
  if (session) return <MaskBar s={session} />
  if (active === 'healing' || active === 'spotHealing')
    return <HealingOptions manual={active === 'healing'} />
  if (filtering(active)) return <FilterOptions />
  if (isRetouch(active)) return <RetouchOptions />
  if (active === 'patchTool') return <PatchOptions />
  if (active === 'stamp') return <CloneOptions />
  if (active === 'eyedropper') return <DropperOptions />
  if (active === 'brush') return <BrushOptions tab={tab} />
  if (crop && active === 'crop') return <CropOptions s={crop} />
  if (active === 'measureTool' && tab) return <MeasureOptions tab={tab} />
  if (active === 'quick' && tab)
    return (
      <Suspense fallback={<div className="options" />}>
        <QuickOptions tab={tab} />
      </Suspense>
    )
  if (active === 'wand' && tab)
    return (
      <Suspense fallback={<div className="options" />}>
        <WandOptions tab={tab} />
      </Suspense>
    )
  if (active === 'lasso' && tab)
    return (
      <Suspense fallback={<div className="options" />}>
        <LassoOptions tab={tab} />
      </Suspense>
    )
  if (active === 'marquee' && tab) return <SelectionOptions tab={tab} />
  if (active === 'move') return <MoveOptions tab={tab} />
  const Icon = tools[active]
  const value = tab?.view.zoom ?? 1
  return (
    <div className="options">
      <span className="active-tool">
        <Icon />
        {t[active]}
      </span>
      <span className="rule" />
      <button disabled={!tab} aria-label={t.zoomOut} title={t.zoomOut} onClick={() => zoom('out')}>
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
          const n = parseZoom(e.target.value)
          if (n && percent(n) !== percent(value)) zoom(n)
          e.target.value = percent(value)
        }}
      />
      <button disabled={!tab} title={t.zoomIn} aria-label={t.zoomIn} onClick={() => zoom('in')}>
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
        disabled={!tab?.past.length || !!tab.pending}
        onClick={() => history('undo')}
      >
        <Undo2 />
      </button>
      <button
        title={t.redo}
        aria-label={t.redo}
        disabled={!tab?.future.length || !!tab.pending}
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
  const target = useBrush((s) => s.mask)
  const state = useWorkspace()
  const tab = current(state)
  const doc = tab?.doc
  const footprint = useMemo(() => (doc ? (resources.bytes(doc) / 1048576).toFixed(1) : ''), [doc])
  const t = useText()
  const tool = state.temporaryHand ? 'hand' : state.tool
  const drawing = useDrawing((s) => s.tip ?? s.tool)
  const Icon = tool === 'brush' ? icons[drawing] : tools[tool]
  return (
    <footer className="status">
      <span>
        <i />
        {tab ? t[status(tab)] : t.ready}
      </span>
      {tab && (
        <>
          <span>{percent(tab.view.zoom)}</span>
          {tab.doc.layers.find((l) => l.id === tab.doc.activeLayerId)?.pasteMask && (
            <span className="lm-status">
              {maskActive(tab, target) ? (
                <>
                  <SquareDashed />
                  {t.lmEditing}
                </>
              ) : (
                <>
                  <ImageIcon />
                  {t.lmLayer}
                </>
              )}
            </span>
          )}
          <span>
            {tab.doc.width} × {tab.doc.height} px
          </span>
          <span>
            {tab.doc.colorMode} / {tab.doc.bitDepth} · {+tab.doc.resolution.toFixed(2)} PPI
          </span>
        </>
      )}
      <span>
        <Icon />
        {t[tool === 'brush' ? drawing : tool]}
      </span>
      {tab && (
        <small>
          {tool === 'quick' || tool === 'wand' || tool === 'lasso' || tool === 'marquee' ? (
            <SelectionStats tab={tab} small />
          ) : tool === 'healing' ? (
            t.hlHint
          ) : tool === 'spotHealing' ? (
            t.hlSpotHint
          ) : filtering(tool) ? (
            t.fbHint
          ) : isRetouch(tool) ? (
            t.rtHint
          ) : tool === 'patchTool' ? (
            t.ptHint
          ) : tool === 'stamp' ? (
            t.clHint
          ) : tool === 'eyedropper' ? (
            t.dropperHint
          ) : tool === 'brush' ? (
            t.brAdjust
          ) : tool === 'hand' ? (
            t.handHint
          ) : tool === 'move' ? (
            t.moveHint
          ) : tool === 'crop' ? (
            t.cropHint
          ) : tool === 'pen' ? (
            t.vxMode
          ) : tool === 'measureTool' ? (
            t.precMeasureHint
          ) : (
            t.zoomHint
          )}
        </small>
      )}
      <div className="spacer" />
      {tab && (
        <span title={t.layerFootprint} className="pixel-memory">
          {footprint} MiB
        </span>
      )}
      BARA CANVAS v{VERSION}
    </footer>
  )
}
