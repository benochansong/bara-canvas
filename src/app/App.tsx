import { openLut, useLut } from '../services/luts'
import { openScope, useScope } from '../services/scopes'
import { openGrade, useGrade } from '../services/grading'
import { openTheme, useTheme } from '../services/themes'
import { openGradient, useGradient } from '../services/gradients'
import { ui as chroma, useChroma } from '../stores/chroma'
import { LuminosityDialogs, lumaMenu } from '../workspace/luma/Launch'
import { CompositeDialogs, compositeMenu } from '../workspace/composite/Launch'
import { ChannelDialogs } from '../workspace/channels/Editor'
import { menu as channelMenu } from '../workspace/channels/ui'
import { filterMenu } from '../workspace/filters/Layers'
import { FilterGallery } from '../workspace/filters/Gallery'
import { useFilterUI } from '../workspace/filters/state'
import { adjustmentMenu } from '../workspace/adjust/chooser'
import { VectorStage } from '../workspace/vector/Stage'
import { VectorDialogs } from '../workspace/vector/Panel'
import { vectorMenu } from '../workspace/vector/menu'
import { useVector } from '../services/vectorEditor'
import { maskActive, useBrush } from '../stores/brush'
import { TransferDialog } from '../workspace/masks/Transfer'
import { useMasks } from '../services/maskSession'
import { Handles, MaskTools } from '../workspace/masks/Handles'
import { MaskDialog } from '../workspace/masks/Panel'
import { MaskView, MaskDrag } from '../workspace/masks/View'
import { maskMenu } from '../workspace/masks/commands'
import { accessMask } from '../services/masks'
import { isRetouch } from '../engines/retouch/model'
import { brushOverlay } from '../engines/brush/tools'
import { Library as BrushLibrary } from '../workspace/library/Library'
import { openLibrary } from '../stores/library'
import { selectGroup, cycleGroup } from '../workspace/quick/Button'
import { lassoMenu } from '../workspace/lasso/Button'
import { update as lassoUpdate } from '../stores/lasso'
import { selectionMenus } from '../workspace/selection/Menus'
import { SelectionOverlay } from '../workspace/selection/Overlay'
import { useSelection } from '../stores/selection'
import { useAlignment } from '../workspace/alignment/Panel'
import { SmartInk } from '../workspace/alignment/SmartInk'
import { Overlay } from '../workspace/precision/Overlay'
import { usePrecisionMenus } from '../workspace/precision/Menus'
import { useSmart } from '../workspace/panels/smart/Smart'
import { useStyles } from '../workspace/panels/styles/Editor'
import { useBlending } from '../workspace/panels/blending/Blending'
import { useRelations, PreviewExit } from '../workspace/panels/layers/Relations'
import { Isolation, useAdvanced } from '../workspace/panels/layers/Advanced'
import { useClip } from '../workspace/clipboard/Clipboard'
import { Outline } from '../workspace/clipboard/Controls'
import { cursor } from '../services/clipboard'
import { screenToDocument } from '../engines/render/coordinates'
import { direct } from '../services/exportFiles'
import '../workspace/dialogs/files/files.css'
import { ImportDialog } from '../workspace/dialogs/files/Import'
import { accept } from '../engines/file/registry'
import { MoveOverlay } from '../workspace/tools/MoveOverlay'
import { MoveDialog, moveMenus } from '../workspace/tools/Transform'
import { ImageDialogs, imageMenus } from '../workspace/dialogs/Image'
import { CropOverlay } from '../workspace/tools/Crop'
import { useImage, openImage, requestEdit } from '../engines/image/controller'
import { useMove } from '../engines/transform/session'
import { lazy, Suspense, useEffect, useState } from 'react'
import { ImageUp } from 'lucide-react'
import { useLocale, useText } from '../i18n'
import { useLayerMenus } from '../workspace/panels/layers/actions'
import { current, useWorkspace, displayDoc } from '../stores/workspace'
import type { PresetKey } from '../core/document/presets'
import { useProjects } from '../hooks/useProjects'
import {
  useOperation,
  saveCurrent,
  saveAll,
  openSources,
  closeDocuments,
} from '../services/lifecycle'
import { historyMenus, HistoryDialogs } from '../workspace/panels/history/History'
import { historyDialog, useHistoryUI } from '../stores/history'
import { OperationUI } from '../workspace/dialogs/OperationUI'
import { DynamicsPanel } from '../workspace/brush/Panel'
import { panel as tabletPage } from '../stores/dynamics'
import { Preferences, Information, RecoveryCenter, OpenDialog } from '../workspace/dialogs/Library'
import { Picker } from '../workspace/brush/Picker'
import { usePatch } from '../stores/patch'
import { PatchOverlay, PatchGuard } from '../workspace/patch/Overlay'
import { openFill } from '../workspace/patch/Panel'
import { BrushOverlay } from '../workspace/brush/Overlay'
import { useKeys } from '../hooks/useKeys'
import { NewDocument, Rename } from '../workspace/dialogs/DocumentDialogs'
import { MenuBar, type Menus } from '../workspace/menus/MenuBar'
import { Options, Status } from '../workspace/tools/Options'
import { Toolbar } from '../workspace/tools/Toolbar'
import { Canvas } from '../workspace/viewport/Canvas'
import { Tabs } from '../workspace/viewport/Tabs'
import { Studio } from '../workspace/layout/Studio'
import {
  useInterface,
  workspaceMenus,
  WorkspaceNotice,
  checkPanel,
} from '../workspace/layout/menus'
import { dialog, showPanel, screenMode, updateLayout } from '../workspace/layout/store'
import { relocate } from '../workspace/layout/docking'
import { bindMenus } from '../workspace/layout/shortcuts'
import { Monitor } from '../workspace/dialogs/Display'
import { useDisplay, display } from '../stores/display'
import { Start } from '../workspace/viewport/Start'

import type { Topic } from '../workspace/dialogs/Help'
import { useRefine } from '../stores/refine'
import { Context as SelectionContext } from '../workspace/refine/Entry'
import { useModify } from '../stores/modify'
import { useRange } from '../stores/range'
const FillStudio = lazy(() => import('../workspace/patch/Studio'))
const Refine = lazy(() => import('../workspace/refine/Studio'))
const ModifyDialog = lazy(() => import('../workspace/modify/Editor'))
const RangeDialog = lazy(() => import('../workspace/range/Editor'))
const QuickOverlay = lazy(() => import('../workspace/quick/Overlay'))
const WandOverlay = lazy(() => import('../workspace/wand/Overlay'))
const LassoOverlay = lazy(() => import('../workspace/lasso/Overlay'))
const SelectionPanel = lazy(() =>
  import('../workspace/selection/Panel').then((m) => ({ default: m.SelectionPanel })),
)
const ExportDialog = lazy(() =>
  import('../workspace/dialogs/files/Export').then((m) => ({ default: m.ExportDialog })),
)
const FileBatch = lazy(() =>
  import('../workspace/dialogs/files/Batch').then((m) => ({ default: m.FileBatch })),
)
const WorkspaceDialogs = lazy(() =>
  import('../workspace/layout/Dialogs').then((m) => ({ default: m.WorkspaceDialogs })),
)
const Help = lazy(() => import('../workspace/dialogs/Help').then((m) => ({ default: m.Help })))
type Modal =
  | { type: 'help'; topic: Topic }
  | { type: 'newDoc'; preset: PresetKey }
  | {
      type:
        | 'exportAs'
        | 'exportPSD'
        | 'exportSelected'
        | 'batchExport'
        | 'convertFiles'
        | 'gameAssets'
        | 'layersToFiles'
        | 'preferences'
        | 'export'
        | 'open'
        | 'recent'
        | 'info'
        | 'recovery'
    }
  | { type: 'rename'; id: string }
const Palettes = lazy(() => import('../workspace/palette/Studio'))
const Harmony = lazy(() => import('../workspace/harmony/Studio'))
const LutStudio = lazy(() => import('../workspace/lut/Studio'))
const ScopeStudio = lazy(() => import('../workspace/scopes/Studio'))
const ColorStudio = lazy(() => import('../workspace/grade/Studio'))
const ThemeStudio = lazy(() => import('../workspace/theme/Studio'))
const Gradient = lazy(() => import('../workspace/gradient/Studio'))
const Analyzer = lazy(() => import('../workspace/extract/Studio'))
export function App() {
  const lut = useLut((s) => s.open)
  const scopes = useScope((s) => s.open)
  const grading = useGrade((s) => s.open)
  const themes = useTheme((s) => s.open)
  const gradient = useGradient((s) => s.open)
  const analyzer = useChroma((s) => s.analyzer)
  const harmony = useChroma((s) => s.harmony)
  const palettes = useChroma((s) => s.palettes)
  const t = useText()
  const { language } = useLocale()
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  const settings = useDisplay()
  const ui = useInterface(),
    space = ui.data.active,
    layout = workspaceMenus()
  const focus = ui.mode === 'fullCanvas' || ui.mode === 'focusMode'
  const bars = !focus && !ui.hidden
  const state = useWorkspace()
  const { zoom, dock, tabs } = state
  const tab = current(state)
  useFilterUI((s) => s.one)
  useFilterUI((s) => s.stack)
  const doc = tab?.doc
  const masking = useBrush((s) => !!tab && maskActive(tab, s.mask))
  useVector((s) => s.clip)
  useVector((s) => s.slot)
  const maskEdit = useMasks((s) => s.draft)
  useMasks((s) => s.clipboard)
  useMasks((s) => s.properties)
  const maskMove = masking && tab && !accessMask(tab).m?.linked
  const maskBlocked =
    masking &&
    (state.tool === 'healing' ||
      state.tool === 'spotHealing' ||
      state.tool === 'patchTool' ||
      isRetouch(state.tool))
  const movingDialog = useMove((s) => !!s.next || !!s.panel)
  const transform = useMove((s) => !!s.active)
  const imaging = useImage(),
    editing = !!transform || !!imaging.crop
  const alignment = useAlignment(tab, editing || !!tab?.pending)
  const screen = tab && (alignment.screen ?? displayDoc(tab))
  const [modal, show] = useState<Modal>()
  const [drag, setDrag] = useState(false)
  const { input, insert, browse, choose } = useProjects(() => show({ type: 'recovery' }))
  const busy = useOperation((s) => s.busy)
  const prompt = useOperation((s) => s.prompt)
  const dismiss = () => show(undefined)
  const create = (preset: PresetKey = 'fullHD') => show({ type: 'newDoc', preset })
  const open = () => show({ type: 'open' })
  const preferences = () => show({ type: 'preferences' })
  const rename = (id: string) => show({ type: 'rename', id })
  const close = (id: string) => void closeDocuments([id])
  const advanced = useAdvanced(tab)
  const styles = useStyles(tab)
  const precision = usePrecisionMenus(tab, busy || editing)
  const smart = useSmart(tab, busy || editing)
  const clip = useClip(tab, busy, styles.menu)
  const blending = useBlending(tab)
  const relations = useRelations(tab, () => show({ type: 'exportSelected' }))
  const layers = useLayerMenus(tab, rename, () => insert.current?.click(), busy)
  const history = historyMenus(tab),
    historyModal = useHistoryUI((s) => s.request)
  function selectFiles(mode: 'place' | 'layers' | 'preview') {
    const picker = document.createElement('input')
    picker.type = 'file'
    picker.multiple = true
    picker.accept = accept
    picker.onchange = () =>
      void openSources(
        Array.from(picker.files ?? []),
        mode === 'place',
        mode !== 'layers',
        mode === 'layers',
      )
    picker.click()
  }
  const filling = usePatch((s) => s.draft.o.auto && !!s.session)
  const canFill =
    usePatch((s) => (s.session ? s.draft.selection?.count : undefined)) ??
    tab?.doc.marquee?.active?.count
  const refining = useRefine((s) => s.session?.tab)
  const modifying = useModify((s) => s.tab)
  const rangeTab = useRange((s) => s.tab)
  const selectionPanel = useSelection((s) => s.panel)
  const selection = selectionMenus(tab, busy)
  const menus: Menus = {
    file: [
      { key: 'newDoc', run: () => create(), shortcut: 'Ctrl+N' },
      { key: 'openFile', run: open, shortcut: 'Ctrl+O', disabled: busy },
      { key: 'openRecent', run: () => show({ type: 'recent' }), disabled: busy },
      {
        key: 'openLayers',
        run: () => selectFiles('layers'),
        disabled: busy,
      },
      { key: 'placeImage', run: () => selectFiles('place'), disabled: !doc || busy },
      ...smart.file,
      { key: 'importSettings', run: () => selectFiles('preview'), disabled: busy },
      clip.file,
      { key: 'libImport', section: 'libGroup', run: () => openLibrary('import'), disabled: busy },
      {
        key: 'save',
        run: () => void saveCurrent(),
        disabled: !doc || busy,
        shortcut: 'Ctrl+S',
        divider: true,
      },
      {
        key: 'saveAs',
        run: () => void saveCurrent(true),
        disabled: !doc || busy,
        shortcut: 'Ctrl+Shift+S',
      },
      {
        key: 'saveAll',
        run: () => void saveAll(),
        disabled: !tabs.some((t) => t.doc.dirty) || busy,
      },
      {
        key: 'exportAs',
        section: 'exportGroup',
        shortcut: 'Ctrl+Alt+Shift+S',
        run: () => show({ type: 'exportAs' }),
        disabled: !doc || busy,
      },
      {
        key: 'quickExport',
        section: 'exportGroup',
        run: () => void direct('quick'),
        disabled: !doc || busy,
      },
      {
        key: 'exportSelected',
        section: 'exportGroup',
        run: () => show({ type: 'exportSelected' }),
        disabled: !tab?.selected.length || busy,
      },
      {
        key: 'layersToFiles',
        section: 'exportGroup',
        run: () => show({ type: 'layersToFiles' }),
        disabled: !doc || busy,
      },
      {
        key: 'exportPSD',
        section: 'exportGroup',
        run: () => show({ type: 'exportPSD' }),
        disabled: !doc || busy,
      },
      advanced.file,
      {
        key: 'gameAssets',
        section: 'exportGroup',
        run: () => show({ type: 'gameAssets' }),
        disabled: !doc || busy,
      },
      {
        key: 'batchExport',
        section: 'automate',
        run: () => show({ type: 'batchExport' }),
        disabled: busy,
      },
      {
        key: 'convertFiles',
        section: 'automate',
        run: () => show({ type: 'convertFiles' }),
        disabled: busy,
      },
      { key: 'batchResize', run: () => openImage('batchResize'), disabled: busy },
      { key: 'export', run: () => show({ type: 'export' }), disabled: !doc },
      { key: 'duplicate', run: () => state.duplicate(t.copy), disabled: !doc, divider: true },
      { key: 'info', run: () => show({ type: 'info' }), disabled: !doc },
      { key: 'close', run: () => doc && close(doc.id), disabled: !doc || busy, divider: true },
      {
        key: 'closeOthers',
        run: () => void closeDocuments(tabs.filter((t) => t !== tab).map((t) => t.doc.id)),
        disabled: tabs.length < 2 || busy,
      },
      {
        key: 'closeAll',
        run: () => void closeDocuments(tabs.map((t) => t.doc.id)),
        disabled: !doc || busy,
      },
    ],
    edit: [
      ...history.edit,
      ...clip.edit,
      ...selection.edit,
      {
        key: 'ptCommand',
        disabled: busy || masking || !canFill || !!tab?.pending,
        run: openFill,
        divider: true,
      },
      ...moveMenus(tab),
      ...compositeMenu(busy || maskEdit ? undefined : tab, true),
      { key: 'libDefine', divider: true, run: () => openLibrary('create'), disabled: busy },
      { key: 'libPattern', run: () => openLibrary('pattern'), disabled: busy },
      { key: 'shortcutEditor', run: () => dialog('shortcutEditor'), divider: true },
      { key: 'preferences', run: preferences, divider: true },
    ],
    image: [
      {
        key: 'documentProperties',
        run: () => historyDialog('documentProperties'),
        disabled: !tab || !!tab.pending,
      },
      clip.image,
      selection.image,
      {
        key: 'ptCommand',
        section: 'ptRestoration',
        disabled: busy || masking || !canFill || !!tab?.pending,
        run: openFill,
      },
      ...imageMenus(tab),
      ...channelMenu(busy || maskEdit ? undefined : tab),
      ...lumaMenu(busy || maskEdit ? undefined : tab),
      ...compositeMenu(busy || maskEdit ? undefined : tab, false),
    ],
    alObject: alignment.items,
    layer: [
      ...layers.menu
        .slice(0, 6)
        .map((m) => (m.key === 'duplicateLayer' && clip.via ? clip.via : m)),
      ...adjustmentMenu(busy || maskEdit ? undefined : tab),
      ...clip.layer,
      ...blending.menu,
      ...styles.menu,
      ...maskMenu(tab, !!busy || !!maskEdit),
      ...vectorMenu(tab, !!busy || !!maskEdit, t.vxVector),
      ...selection.refine,
      ...selection.matting,
      ...smart.layer,
      ...relations.menu,
      ...layers.menu.slice(6),
      ...advanced.menu,
    ],
    select: [
      ...selection.select,
      {
        key: 'lpPaths',
        disabled: !!busy || !tab || !!tab.pending,
        run: () => {
          state.selectTool('lasso')
          lassoUpdate({ panel: 'paths' })
        },
      },
      ...layers.select,
      ...clip.select.filter((v) => v.key !== 'clipDeselect'),
    ],
    filter: filterMenu(busy || maskEdit ? undefined : tab),
    view: [
      {
        key: 'zoomIn',
        run: () => tab && zoom('in'),
        disabled: !doc,
        shortcut: 'Ctrl++',
      },
      {
        key: 'zoomOut',
        run: () => tab && zoom('out'),
        disabled: !doc,
        shortcut: 'Ctrl+-',
      },
      { key: 'fit', run: () => zoom('fit'), disabled: !doc, shortcut: 'Ctrl+0', divider: true },
      { key: 'actual', run: () => zoom('actual'), disabled: !doc, shortcut: 'Ctrl+1' },
      { key: 'reset', run: () => zoom('reset'), disabled: !doc },
      { key: 'centerView', run: () => zoom('centerView'), disabled: !doc },
      {
        key: 'automatic',
        divider: true,
        checked: settings.quality === 'automatic',
        run: () => display({ quality: 'automatic' }),
      },
      {
        key: 'pixelated',
        checked: settings.quality === 'pixelated',
        run: () => display({ quality: 'pixelated' }),
      },
      {
        key: 'smooth',
        checked: settings.quality === 'smooth',
        run: () => display({ quality: 'smooth' }),
      },
      {
        key: 'grid',
        checked: settings.grid !== 'solid',
        run: () => display({ grid: settings.grid === 'solid' ? 'light' : 'solid' }),
      },
      {
        key: 'navigator',
        checked: checkPanel(space, 'navigator') && dock,
        run: () =>
          checkPanel(space, 'navigator') && dock
            ? updateLayout((l) => relocate(l, 'navigator', { kind: 'close' }))
            : showPanel('navigator'),
      },
      {
        key: 'diagnostics',
        checked: settings.diagnostics,
        run: () => display({ diagnostics: !settings.diagnostics }),
        divider: true,
      },
      ...precision.view,
      ...layout.view,
    ],
    window: [
      { key: 'themeStudio', run: () => openTheme(), disabled: !tab || !!tab.solo || !!tab.pending },
      {
        key: 'gradientEdit',
        run: () => openGradient(),
        disabled: !tab || !!tab.solo || !!tab.pending,
      },
      { key: 'imageAnalyzer', run: () => chroma({ analyzer: true }) },
      { key: 'paletteStudio', run: () => chroma({ palettes: {} }) },
      { key: 'harmonyStudio', run: () => chroma({ harmony: true }) },
      { key: 'chromaStudio', run: () => chroma({ studio: true }) },
      { key: 'lutStudio', run: () => openLut(), disabled: !tab || !!tab.solo || !!tab.pending },
      { key: 'scopeStudio', run: openScope, disabled: !tab || !!tab.solo || !!tab.pending },
      { key: 'gradeStudio', run: () => openGrade(), disabled: !tab || !!tab.solo || !!tab.pending },
      { key: 'chromaInspect', run: () => chroma({ inspector: true }), disabled: !tab },
      { key: 'libWindow', run: () => openLibrary() },
      { key: 'dynWindow', run: () => tabletPage('dynamics') },
      smart.item,
      clip.history,
      selection.window,
      ...layout.windowItems.map((item) =>
        item.key === 'historyDiagnostics' ? history.window[1]! : item,
      ),
      { key: 'panels', checked: dock, run: () => useWorkspace.setState({ dock: !dock }) },
    ],
    help: [
      { key: 'shortcuts', run: () => dialog('shortcutEditor') },
      ...(
        [
          'about',
          'getStarted',
          'formatsHelp',
          'limitsHelp',
          'systemHelp',
          'diagnoseHelp',
          'licensesHelp',
        ] as const
      ).map((key) => ({ key, run: () => show({ type: 'help', topic: key }) })),
    ],
  }
  const registered = {
    ...menus,
    tools: [
      {
        key: 'gradient' as const,
        shortcut: 'G',
        disabled: !!busy || !tab || !!tab.pending || !!tab.solo,
        run: () => openGradient(),
      },
      {
        key: 'wand' as const,
        shortcut: 'W',
        disabled: !!busy || !tab || !!tab.pending,
        run: () => selectGroup(),
      },
      {
        key: 'qsCycle' as const,
        shortcut: 'Shift+W',
        disabled: !!busy || !tab || !!tab.pending,
        run: cycleGroup,
      },
      ...layout.tools,
      ...selection.tools,
      ...lassoMenu(!!busy || !tab || !!tab.pending),
    ],
  }
  if (editing) {
    const allowed = new Set(transform ? moveMenus(tab).map((i) => i.key) : [])
    for (const [id, items] of Object.entries(registered)) {
      if (id === 'view' || id === 'window' || id === 'help') continue
      for (const item of items) {
        const run = item.run
        if (run && !allowed.has(item.key)) item.run = (g) => requestEdit(() => run(g))
      }
    }
  }
  const bound = bindMenus(registered, ui.data.bindings)
  useKeys(
    bound,
    filling ||
      !!refining ||
      !!modal ||
      !!ui.modal ||
      !!prompt ||
      !!alignment.dialog ||
      !!precision.dialog ||
      !!clip.dialog ||
      !!smart.dialog ||
      !!styles.dialog ||
      !!blending.dialog ||
      !!relations.dialog ||
      !!advanced.dialog ||
      !!layers.dialog ||
      !!historyModal ||
      !!tab?.pending ||
      movingDialog ||
      !!imaging.modal ||
      !!imaging.next,
    tabs.some((t) => t.doc.dirty) || editing,
    clip.receive,
  )
  return (
    <>
      {!focus ? (
        <MenuBar menus={bindMenus(menus, ui.data.bindings)} preferences={preferences} />
      ) : (
        <button className="exit-focus" onClick={() => void screenMode('standard')}>
          {t.standard} · Esc
        </button>
      )}
      {(editing || (bars && space.chrome.optionsBar)) && <Options />}
      <DynamicsPanel />
      <BrushLibrary />
      <div
        className="workspace"
        onClickCapture={(e) => {
          if (
            editing &&
            e.target instanceof Element &&
            e.target.closest(
              '.tabs,.layer,.history-panel,.lock-strip,.layer-tools,.selected-props>button',
            ) &&
            !e.target.closest('.transform-props')
          ) {
            e.preventDefault()
            e.stopPropagation()
            const element = e.target.closest('button') ?? e.target
            requestEdit(() =>
              setTimeout(() => {
                if (element instanceof HTMLElement && element.isConnected) element.click()
              }, 0),
            )
          }
        }}
        onDragStartCapture={(e) => {
          if (editing) e.preventDefault()
        }}
      >
        {bars && space.chrome.tools && <Toolbar />}
        <Studio
          tab={tab && editing ? { ...tab, pending: 'transform' } : tab}
          menu={bound.layer!}
          screen={screen}
        >
          <main
            onDragOver={(e) => {
              e.preventDefault()
              if (!busy && e.dataTransfer.types.includes('Files')) setDrag(true)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
            }}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              if (!busy && !editing)
                void openSources(Array.from(e.dataTransfer.files), !!tab && e.shiftKey)
            }}
          >
            {tab ? (
              <>
                {!focus && space.chrome.documentTabs && (
                  <Tabs create={() => create()} close={close} />
                )}
                <div
                  className="stage"
                  onPointerMove={(e) => {
                    const p = screenToDocument(
                      { x: e.clientX, y: e.clientY },
                      e.currentTarget.getBoundingClientRect(),
                      tab.doc,
                      state.area,
                      tab.view,
                    )
                    if (p.x >= 0 && p.y >= 0 && p.x < tab.doc.width && p.y < tab.doc.height)
                      cursor.set(tab.session, p)
                  }}
                  style={{ background: settings.background }}
                >
                  <Canvas
                    key={'stage-' + tab.session}
                    session={tab.session}
                    live={tab}
                    doc={screen!}
                    view={tab.view}
                  />
                  {tab && masking && <MaskView tab={tab} warning={maskBlocked} />}
                  <Overlay key={'precision-' + tab.session} tab={tab} />
                  {!maskEdit &&
                    state.tool === 'move' &&
                    !state.temporaryHand &&
                    !alignment.screen &&
                    (maskMove ? (
                      <MaskDrag tab={tab} />
                    ) : (
                      <MoveOverlay key={'move-' + tab.session} tab={tab} menu={bound.layer!} />
                    ))}
                  {imaging.crop && !state.temporaryHand && (
                    <CropOverlay s={imaging.crop} tab={tab} />
                  )}
                  {!maskEdit &&
                    !maskBlocked &&
                    state.tool === 'patchTool' &&
                    !filling &&
                    !refining &&
                    !modifying &&
                    !rangeTab &&
                    !modal &&
                    !ui.modal &&
                    !busy && <PatchOverlay key={'patch-' + tab.session} tab={tab} />}
                  <SmartInk tab={tab} key={'align' + tab.session} />
                  <Outline tab={tab} />
                  {!maskEdit &&
                    !maskBlocked &&
                    brushOverlay(state.tool) &&
                    !refining &&
                    !modifying &&
                    !rangeTab &&
                    !modal &&
                    !ui.modal &&
                    !busy && <BrushOverlay key={state.tool + tab.session} />}
                  {state.tool === 'quick' && (
                    <Suspense fallback={null}>
                      <QuickOverlay key={tab.session} />
                    </Suspense>
                  )}
                  {state.tool === 'wand' && (
                    <Suspense fallback={null}>
                      <WandOverlay key={tab.session} />
                    </Suspense>
                  )}
                  {state.tool === 'lasso' && (
                    <Suspense fallback={null}>
                      <LassoOverlay key={'lasso-' + tab.session} />
                    </Suspense>
                  )}
                  <SelectionOverlay key={'selection-' + tab.session} tab={tab} />
                  {state.tool === 'pen' && !state.temporaryHand && !maskEdit && !busy && (
                    <VectorStage
                      key={'vector-' + tab.session + '/' + tab.doc.activeLayerId}
                      tab={tab}
                    />
                  )}
                  {masking && !maskEdit && !busy && !state.temporaryHand && <MaskTools tab={tab} />}
                  {maskEdit && !state.temporaryHand && <Handles tab={tab} s={maskEdit} />}
                  <Isolation tab={tab} />
                  <PreviewExit tab={tab} />
                  {settings.diagnostics && <Monitor tab={tab} />}
                </div>
              </>
            ) : (
              <Start
                create={create}
                open={open}
                browse={browse}
                recover={() => show({ type: 'recovery' })}
              />
            )}
            {drag && (
              <div className="overlay">
                <ImageUp />
                {tab ? t.placeDrop : t.drop}
              </div>
            )}
          </main>
        </Studio>
      </div>
      <VectorDialogs />
      <MaskDialog />
      <TransferDialog />
      {!focus && space.chrome.statusBar && <Status />}
      {ui.modal && (
        <Suspense>
          <WorkspaceDialogs menus={registered} />
        </Suspense>
      )}
      <WorkspaceNotice />
      <MoveDialog />
      <ImageDialogs tab={tab} />
      <input
        hidden
        ref={input}
        type="file"
        multiple
        accept={'.bcanvas,' + accept}
        onChange={(e) => {
          choose(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      <input
        type="file"
        hidden
        multiple
        ref={insert}
        accept={accept}
        onChange={(e) => {
          void openSources(Array.from(e.target.files ?? []), true)
          e.target.value = ''
        }}
      />
      <OperationUI />
      <HistoryDialogs />
      {layers.dialog}
      {advanced.dialog}
      {alignment.dialog}
      {precision.dialog}
      {clip.dialog}
      {tab && selectionPanel && (
        <Suspense>
          <SelectionPanel tab={tab} />
        </Suspense>
      )}
      {smart.dialog}
      {styles.dialog}
      {blending.dialog}
      {relations.dialog}
      {(modal?.type === 'open' || modal?.type === 'recent') && (
        <OpenDialog recent={modal.type === 'recent'} dismiss={dismiss} browse={browse} />
      )}
      {modal?.type === 'recovery' && <RecoveryCenter dismiss={dismiss} />}
      {modal?.type === 'info' && tab && <Information tab={tab} dismiss={dismiss} />}
      <Picker />
      {scopes && tab && (
        <Suspense>
          <ScopeStudio key={tab.session} tab={tab} />
        </Suspense>
      )}
      {lut && tab && (
        <Suspense>
          <LutStudio key={tab.session} tab={tab} />
        </Suspense>
      )}
      {grading && tab && (
        <Suspense>
          <ColorStudio key={tab.session} tab={tab} />
        </Suspense>
      )}
      {themes && tab && (
        <Suspense>
          <ThemeStudio key={tab.session} tab={tab} />
        </Suspense>
      )}
      {gradient && tab && (
        <Suspense>
          <Gradient tab={tab} />
        </Suspense>
      )}
      {analyzer && (
        <Suspense>
          <Analyzer />
        </Suspense>
      )}
      {palettes && (
        <Suspense>
          <Palettes request={palettes} />
        </Suspense>
      )}
      {harmony && (
        <Suspense>
          <Harmony />
        </Suspense>
      )}
      {modal?.type === 'newDoc' && <NewDocument preset={modal.preset} dismiss={dismiss} />}
      <PatchGuard />
      {filling && (
        <Suspense fallback={null}>
          <FillStudio />
        </Suspense>
      )}
      {tab && !refining && !filling && <SelectionContext tab={tab} />}
      {refining && (
        <Suspense fallback={null}>
          <Refine tab={refining} />
        </Suspense>
      )}
      {modifying && (
        <Suspense fallback={null}>
          <ModifyDialog tab={modifying} />
        </Suspense>
      )}
      {rangeTab && (
        <Suspense>
          <RangeDialog tab={rangeTab} />
        </Suspense>
      )}
      <ImportDialog />
      <FilterGallery />
      <ChannelDialogs />
      <LuminosityDialogs />
      <CompositeDialogs />
      <Suspense>
        {tab &&
          modal &&
          (modal.type === 'export' ||
            modal.type === 'exportAs' ||
            modal.type === 'exportSelected' ||
            modal.type === 'exportPSD') && (
            <ExportDialog tab={tab} kind={modal.type} dismiss={dismiss} />
          )}
        {modal &&
          (modal.type === 'gameAssets' ||
            modal.type === 'layersToFiles' ||
            modal.type === 'batchExport' ||
            modal.type === 'convertFiles') && (
            <FileBatch kind={modal.type} tab={tab} dismiss={dismiss} />
          )}

        {modal?.type === 'rename' && doc && <Rename id={modal.id} doc={doc} dismiss={dismiss} />}
        {modal?.type === 'preferences' && (
          <Preferences dismiss={dismiss} manage={() => show({ type: 'recovery' })} />
        )}
        {modal?.type === 'help' && (
          <Help topic={modal.topic} dismiss={dismiss} recovery={() => show({ type: 'recovery' })} />
        )}
      </Suspense>
    </>
  )
}
