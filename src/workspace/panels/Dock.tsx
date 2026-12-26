import { ThemeDock } from '../theme/Dock'
import { ui as chroma } from '../../stores/chroma'
import { LuminosityPanel } from '../luma/Launch'
import { ChannelPanel } from '../channels/Panel'
import { useCh } from '../channels/ui'
import { FilterProperties } from '../filters/Layers'
import { useFilterUI } from '../filters/state'
import { AdjustmentProperties } from '../adjust/Properties'
import { Adjustments } from '../adjust/chooser'
import { PenTool } from 'lucide-react'
import { VectorPanel } from '../vector/Panel'
import { useVector, active as vectorActive } from '../../services/vectorEditor'
import { FilterPanel } from '../local/Panel'
import { Droplet } from 'lucide-react'
import { RetouchPanel } from '../retouch/Panel'
import { SunMedium } from 'lucide-react'
import { ClonePanel } from '../clone/Panel'
import { PatchPanel, FillEntry } from '../patch/Panel'
import { HealingPanel } from '../healing/Panel'
import { Bandage, Stamp } from 'lucide-react'
import { QuickProperties } from '../quick/Properties'
import { SelectionStats } from '../selection/Overlay'
import { AlignHorizontalJustifyCenter } from 'lucide-react'
import { Panel as AlignPanel, KeyPicker } from '../alignment/Panel'
import { Ruler, Info as InfoIcon } from 'lucide-react'
import { Info, GuideManager } from '../precision/Panels'
import { Overlay } from '../precision/Overlay'
import { usePrecision, configure } from '../../stores/precision'
import { Details } from './smart/Details'
import { smartLayer } from '../../engines/smart/model'
import { Relations } from './layers/Relations'
import { LayerTree } from '../../core/layer/tree'
import { Comps } from './layers/Comps'
import { Effects, LayerInfo, LayerDiagnostics } from './layers/Effects'
import { Controls } from './layers/Panel'
import { GalleryVerticalEnd, ChartNoAxesColumn } from 'lucide-react'
import { useImage } from '../../engines/image/controller'
import { CropFields } from '../tools/Crop'
import { singleMB } from '../../engines/image/units'
import { TransformProperties } from '../tools/Transform'
import {
  Image as ImageIcon,
  Minus,
  Plus,
  Scan,
  History,
  Layers,
  SlidersHorizontal,
  Palette,
  SwatchBook,
  Activity,
  Database,
  ArrowLeftRight,
} from 'lucide-react'
import { MaskProperties } from '../masks/Panel'
import { useInk, choose, swap, useBrush, maskActive } from '../../stores/brush'
import { BrushPanel } from '../brush/Controls'
import { useWorkspace, type Tab } from '../../stores/workspace'
import { useText } from '../../i18n'
import { Canvas } from '../viewport/Canvas'
import { HistoryPanel } from './history/History'
import { Diagnostics } from './history/Settings'
import { Monitor } from '../dialogs/Display'
import { LayerList } from './layers/Panel'
import { perform } from './layers/actions'
import type { MenuItem } from '../menus/MenuBar'
import type { RasterDocument } from '../../core/document/model'
import type { PanelId } from '../layout/model'
import { stats } from '../layout/store'
import './layers/layers.css'
import { INTERACTIVE_MAX as MAX_ZOOM } from '../../engines/render/viewport'
import { percent, MIN_ZOOM } from '../../engines/render/coordinates'

function Navigator({ tab }: { tab?: Tab }) {
  const t = useText()
  const zoom = useWorkspace((s) => s.zoom)
  const prefs = usePrecision((s) => s.prefs)
  const z = tab?.view.zoom ?? 1
  return (
    <div className="navigator">
      <div className="preview">
        {tab ? (
          <>
            <Canvas session={tab.session} doc={tab.doc} live={tab} navigatorView={tab.view} />
            {(prefs.navGrid || prefs.navGuides) && <Overlay tab={tab} preview />}
          </>
        ) : (
          <>
            <ImageIcon />
            {t.noDoc}
          </>
        )}
      </div>
      <div className="range">
        <input
          className="nav-zoom"
          key={z}
          aria-label={t.precZoom}
          defaultValue={percent(z)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
          onBlur={(e) => {
            const n = Number(e.target.value.replace('%', ''))
            if (n > 0) zoom(n / 100)
            e.target.value = percent(z)
          }}
        />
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
      <div className="nav-extra">
        <button disabled={!tab} onClick={() => zoom('actual')}>
          100%
        </button>
        <button disabled={!tab} onClick={() => zoom('centerView')}>
          {t.precReset}
        </button>
        <button
          aria-pressed={prefs.navGuides}
          onClick={() => configure({ navGuides: !prefs.navGuides })}
        >
          {t.guideManager}
        </button>
        <button aria-pressed={prefs.navGrid} onClick={() => configure({ navGrid: !prefs.navGrid })}>
          {t.gridMenu}
        </button>
      </div>
    </div>
  )
}
import { useRange } from '../../stores/range'
export { useInk }
export function Colors({ swatches = false }: { swatches?: boolean }) {
  const t = useText(),
    palette = useRange((s) => s.palette),
    colors = useInk()
  const set = (key: 'foreground' | 'background', v: string) => choose(key, { hex: v, alpha: 100 })
  return (
    <div className="ink">
      <button className="bc-link" onClick={() => chroma({ studio: true })}>
        BARA CHROMA · {t.chromaStudio}
      </button>
      <button className="bc-link" onClick={() => chroma({ harmony: true })}>
        {t.harmonyStudio}
      </button>
      <button className="bc-link" onClick={() => chroma({ analyzer: true })}>
        {t.imageAnalyzer}
      </button>
      <button className="bc-link" onClick={() => chroma({ palettes: {} })}>
        {t.paletteStudio}
      </button>
      <div>
        {(['foreground', 'background'] as const).map((k) => (
          <label key={k}>
            {t[k]}
            <input
              aria-label={t[k]}
              type="color"
              value={colors[k]}
              onChange={(e) => set(k, e.target.value)}
            />
          </label>
        ))}
        <button title={t.swapColors} aria-label={t.swapColors} onClick={swap}>
          <ArrowLeftRight />
        </button>
      </div>
      {swatches ? (
        <div className="ink-grid">
          {[
            ...palette,
            '#f6f8fc',
            '#bbc6d3',
            '#727e95',
            '#414757',
            '#1f2331',
            '#0c1017',
            '#ef5740',
            '#ff9754',
            '#ffd85c',
            '#9de176',
            '#4ad8c5',
            '#50aeff',
            '#436ce7',
            '#835deb',
            '#b564e5',
            '#ea6ac8',
            '#fca486',
            '#9f584f',
          ]
            .filter((c, i, list) => list.indexOf(c) === i)
            .map((c) => (
              <button
                key={c}
                aria-label={c}
                title={c}
                style={{ background: c }}
                onClick={(e) => set(e.shiftKey ? 'background' : 'foreground', c)}
              />
            ))}
        </div>
      ) : (
        <div className="ink-pair">
          {Object.values(colors).map((c, i) => (
            <span
              key={i}
              style={{
                background: c,
                color:
                  parseInt(c.slice(1, 3), 16) * 0.3 +
                    parseInt(c.slice(3, 5), 16) * 0.59 +
                    parseInt(c.slice(5), 16) * 0.11 >
                  145
                    ? '#111'
                    : 'white',
              }}
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
export type PanelProps = { tab?: Tab; screen?: RasterDocument; menu: MenuItem[] }
function Properties({ tab, menu }: PanelProps) {
  const channel = useCh((s) => s.session === tab?.session && s.properties)
  const filterId = useFilterUI((s) => s.selected)
  const vector = useVector((s) => tab && vectorActive(tab, s))
  const mask = useBrush((s) => tab && maskActive(tab, s.mask))
  const painting = useWorkspace(
    (s) =>
      s.tool === 'brush' || s.tool === 'stamp' || s.tool === 'healing' || s.tool === 'spotHealing',
  )
  const brush = useWorkspace((s) => s.tool === 'quick')
  const crop = useImage((s) => s.crop)
  const t = useText()
  if (!tab) return <div className="empty">{t.noDoc}</div>
  if (channel && !mask && !vector) return <ChannelPanel tab={tab} properties />
  if (vector && !mask) return <VectorPanel tab={tab} properties />
  if (mask) return <MaskProperties tab={tab} />
  const { doc } = tab,
    l = doc.layers.find((l) => l.id === doc.activeLayerId)!
  if (l.filterStack?.filters.some((f) => f.id === filterId))
    return <FilterProperties tab={tab} l={l} key={filterId} />
  if (l.type === 'adjustment')
    return <AdjustmentProperties key={l.id} l={l} tab={tab} menu={menu} />
  return (
    <div className="selected-props">
      {painting && <BrushPanel />}
      <SelectionStats tab={tab} />
      {tab.doc.marquee?.active?.count ? <FillEntry /> : null}
      {brush && <QuickProperties />}
      {tab.selected.length > 1 && <KeyPicker tab={tab} />}
      <span>
        {doc.width} × {doc.height} · {+doc.resolution.toFixed(3)} PPI ·{' '}
        {(doc.width / doc.resolution).toFixed(2)} × {(doc.height / doc.resolution).toFixed(2)} in ·
        RGB/8 · ≈{singleMB(doc).toFixed(2)} MiB
      </span>
      {crop ? (
        <div className="transform-props">
          <CropFields s={crop} />
        </div>
      ) : (
        <TransformProperties tab={tab} />
      )}
      <strong>{l.name}</strong>
      {smartLayer(l) && <Details tab={tab} l={l} menu={menu} />}
      <button
        disabled={menu.find((m) => m.key === 'blendingOptions')?.disabled}
        onClick={() => menu.find((m) => m.key === 'blendingOptions')?.run?.()}
      >
        {t.advancedBlend}…
      </button>
      <Relations tab={tab} menu={menu} />
      <Controls tab={tab} targets={new LayerTree(doc.layers).roots(tab.selected)} props />
      {tab.selected.length === 1 && (
        <>
          <Effects key={l.id} tab={tab} l={l} />
          <LayerInfo tab={tab} l={l} />
        </>
      )}
      <div>
        {t[l.type]} · {l.width} × {l.height} px
      </div>
      <div>
        X {l.x} · Y {l.y} · {t[l.blendMode]} · {Math.round(l.opacity * 100)}%
      </div>
      <label>
        <input
          type="checkbox"
          checked={l.visible}
          onChange={() => perform({ kind: 'attributes', values: { visible: !l.visible } }, [l.id])}
        />
        {t.visible}
      </label>
      <button
        onClick={() => menu.find((m) => m.key === 'rename')?.run?.()}
        disabled={tab.selected.length !== 1}
      >
        {t.rename}
      </button>
      <button
        onClick={() => menu.find((m) => m.key === 'properties')?.run?.()}
        disabled={!tab.selected.length}
      >
        {t.properties}…
      </button>
    </div>
  )
}
const panels = {
  luPanel: [SunMedium, ({ tab }: PanelProps) => (tab ? <LuminosityPanel tab={tab} /> : null)],
  channels: [
    SlidersHorizontal,
    ({ tab }: PanelProps) => (tab ? <ChannelPanel key={tab.session} tab={tab} /> : null),
  ],
  ajPanel: [SlidersHorizontal, ({ tab }: PanelProps) => <Adjustments tab={tab} />],
  fbPanel: [Droplet, ({ tab }: PanelProps) => <FilterPanel tab={tab} />],
  rtPanel: [SunMedium, ({ tab }: PanelProps) => <RetouchPanel tab={tab} />],
  ptPanel: [Bandage, () => <PatchPanel />],
  hlPanel: [Bandage, () => <HealingPanel />],
  clPanel: [Stamp, () => <ClonePanel />],
  alPanel: [
    AlignHorizontalJustifyCenter,
    ({ tab }: PanelProps) => (tab ? <AlignPanel key={tab.session} tab={tab} /> : null),
  ],
  precInfo: [
    InfoIcon,
    ({ tab }: PanelProps) => (tab ? <Info key={tab.session} tab={tab} /> : null),
  ],
  guideManager: [
    Ruler,
    ({ tab }: PanelProps) => (tab ? <GuideManager key={tab.session} tab={tab} /> : null),
  ],
  layerComps: [
    GalleryVerticalEnd,
    ({ tab }: PanelProps) => (tab ? <Comps key={tab.session} tab={tab} /> : null),
  ],
  layerDiagnostics: [
    ChartNoAxesColumn,
    ({ tab }: PanelProps) => (tab ? <LayerDiagnostics tab={tab} /> : null),
  ],
  navigator: [
    Scan,
    ({ tab, screen }: PanelProps) => (
      <Navigator tab={tab && screen ? { ...tab, doc: screen } : tab} />
    ),
  ],
  color: [
    Palette,
    () => (
      <>
        <ThemeDock />
        <Colors />
      </>
    ),
  ],
  swatches: [SwatchBook, () => <Colors swatches />],
  layers: [
    Layers,
    ({ tab, screen, menu }: PanelProps) =>
      tab && screen ? <LayerList key={tab.session} tab={tab} menu={menu} screen={screen} /> : null,
  ],
  vxPaths: [PenTool, ({ tab }: PanelProps) => (tab ? <VectorPanel tab={tab} /> : null)],
  properties: [SlidersHorizontal, Properties],
  history: [
    History,
    ({ tab }: PanelProps) => (tab ? <HistoryPanel key={tab.historyId} tab={tab} /> : null),
  ],
  diagnostics: [Activity, ({ tab }: PanelProps) => (tab ? <Monitor tab={tab} embedded /> : null)],
  historyDiagnostics: [Database, ({ tab }: PanelProps) => (tab ? <Diagnostics tab={tab} /> : null)],
} as const
export function registry(id: PanelId) {
  const [Icon, Content] = panels[id]
  return {
    id,
    Icon,
    Content,
    title: id,
    minWidth: 252,
    minHeight: 100,
    maxWidth: 1200,
    maxHeight: 1600,
    width: 288,
    height: id === 'navigator' ? 210 : 360,
    side: 'right',
    regions: ['left', 'right', 'top', 'bottom'],
    dockable: true,
    floatable: true,
    closable: true,
    collapsible: true,
    available: true,
  }
}
export function PanelContent({ id, ...props }: PanelProps & { id: PanelId }) {
  const { Content, Icon } = registry(id),
    t = useText()
  stats.renders++
  if (!props.tab && !['navigator', 'color', 'swatches'].includes(id))
    return (
      <div className="empty">
        <Icon />
        {id === 'layers' ? t.noLayers : t.noDoc}
      </div>
    )
  return <Content {...props} />
}
