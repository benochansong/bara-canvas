import { openGradient } from '../../services/gradients'
import { chooseTool } from '../../services/vectorEditor'
import { lazy, Suspense, useState, useEffect } from 'react'
import type { ArtworkKind } from './Artwork'
import { current } from '../../stores/workspace'
const Artwork = lazy(() => import('./Artwork'))
import { getTab } from '../../services/selection'
import { HealingButton } from '../healing/Button'
import { DrawingButton } from '../brush/Group'
import { GroupButton } from '../quick/Button'
import { LassoButton } from '../lasso/Button'
import { MarqueeButton } from '../selection/Menus'
import { requestEdit, selectEditorTool } from '../../engines/image/controller'
import {
  Ruler,
  Triangle,
  Fingerprint,
  Fullscreen,
  Move,
  SquareDashed,
  Lasso,
  WandSparkles,
  Crop,
  Pipette,
  Bandage,
  Paintbrush,
  Stamp,
  Eraser,
  Blend,
  Droplet,
  SunMedium,
  Moon,
  Droplets,
  PenTool,
  Type,
  Square,
  Hand,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useStudio, cycleScreen } from '../layout/store'
import { Swatches } from '../brush/Picker'
import { useWorkspace } from '../../stores/workspace'

export const tools = {
  pen: PenTool,
  marquee: SquareDashed,
  lasso: Lasso,
  wand: WandSparkles,
  quick: Paintbrush,
  brush: Paintbrush,
  stamp: Stamp,
  eyedropper: Pipette,
  fbBlur: Droplet,
  fbSharpen: Triangle,
  fbSmudge: Fingerprint,
  rtDodge: SunMedium,
  rtBurn: Moon,
  rtSponge: Droplets,
  healing: Bandage,
  spotHealing: WandSparkles,
  patchTool: Bandage,
  measureTool: Ruler,
  hand: Hand,
  zoom: ZoomIn,
  move: Move,
  crop: Crop,
}
const groups: [TextKey, LucideIcon][][] = [
  [
    ['move', Move],
    ['marquee', SquareDashed],
    ['lasso', Lasso],
    ['object', WandSparkles],
    ['crop', Crop],
    ['eyedropper', Pipette],
  ],
  [
    ['healing', Bandage],
    ['brush', Paintbrush],
    ['stamp', Stamp],
    ['eraser', Eraser],
    ['gradient', Blend],
    ['blur', Droplet],
    ['dodge', SunMedium],
  ],
  [
    ['pen', PenTool],
    ['type', Type],
    ['shape', Square],
  ],
  [
    ['hand', Hand],
    ['zoom', ZoomIn],
  ],
]

export function Toolbar() {
  const [art, showArt] = useState<{ kind: ArtworkKind; session: string; stateId: string }>()
  const tab = useWorkspace(current)
  const stale = !!art && (!tab || art.session !== tab.session || art.stateId !== tab.stateId)
  useEffect(() => {
    if (stale) showArt(undefined)
  }, [stale])
  const t = useText(),
    { active, bindings } = useStudio((s) => s.data)
  const order: [TextKey, LucideIcon][][] = []
  for (const tool of active.toolbar) {
    if (!tool.visible) continue
    if (!order.length || tool.breakBefore) order.push([])
    order.at(-1)!.push(groups.flat().find(([key]) => key === tool.id)!)
  }
  const { tool, activeId, temporaryHand } = useWorkspace()
  return (
    <>
      <aside className={'toolbar ' + active.columns} aria-label={t.tools}>
        {order.map((group, i) => (
          <div key={i}>
            {group.map(([key, Icon]) => {
              if (key === 'gradient')
                return (
                  <button
                    key={key}
                    title={t[key] + ' · ' + (bindings.gradient ?? 'G')}
                    aria-label={t[key]}
                    disabled={!tab || !!tab.solo}
                    onClick={() => requestEdit(() => openGradient())}
                  >
                    <Icon />
                    <span className="tip">{t[key]}</span>
                  </button>
                )
              if (key === 'type' || key === 'shape')
                return (
                  <button
                    key={key}
                    title={t[key] + ' · ' + t.artRaster}
                    aria-label={t[key]}
                    disabled={!tab || !!tab.solo}
                    onClick={() =>
                      requestEdit(() => {
                        const now = getTab()
                        if (now) showArt({ kind: key, session: now.session, stateId: now.stateId })
                      })
                    }
                  >
                    <Icon />
                    <span className="tip">{t[key]}</span>
                  </button>
                )
              if (key === 'pen')
                return (
                  <button
                    key={key}
                    disabled={!activeId}
                    aria-label={t.pen}
                    aria-pressed={tool === 'pen' && !temporaryHand}
                    title={t.pen + ' · ' + (bindings.pen ?? 'P')}
                    onClick={() =>
                      requestEdit(() => {
                        const t = getTab()
                        if (t) chooseTool(t, 'pen')
                      })
                    }
                  >
                    <PenTool />
                    <span className="tip">{t.pen}</span>
                  </button>
                )
              if (key === 'blur')
                return <HealingButton filter key={key} binding={bindings.fbBlur} />
              if (key === 'dodge')
                return <HealingButton retouch key={key} binding={bindings.rtDodge} />
              if (key === 'healing') return <HealingButton key={key} binding={bindings.healing} />
              if (key === 'object') return <GroupButton key={key} binding={bindings.wand} />
              if (key === 'lasso') return <LassoButton key={key} binding={bindings[key]} />
              if (key === 'marquee') return <MarqueeButton key={key} binding={bindings[key]} />
              if (key === 'brush' || key === 'eraser')
                return <DrawingButton key={key} erase={key === 'eraser'} binding={bindings[key]} />
              const enabled =
                key === 'eyedropper' ||
                key === 'stamp' ||
                key === 'hand' ||
                key === 'zoom' ||
                key === 'move' ||
                key === 'crop'
              const tip =
                t[key] +
                ' · ' +
                (enabled
                  ? (bindings[key] ??
                    (key === 'eyedropper'
                      ? 'I'
                      : key === 'stamp'
                        ? 'S'
                        : key === 'hand'
                          ? 'H'
                          : key === 'move'
                            ? 'V'
                            : key === 'crop'
                              ? 'C'
                              : 'Z'))
                  : t.planned)
              return (
                <button
                  key={key}
                  aria-label={t[key]}
                  title={tip}
                  disabled={!enabled || (key === 'crop' && !activeId)}
                  aria-pressed={(temporaryHand ? 'hand' : tool) === key}
                  onClick={() => enabled && requestEdit(() => selectEditorTool(key))}
                >
                  <Icon />
                  <span className="tip">{tip}</span>
                </button>
              )
            })}
          </div>
        ))}
        <div>
          <button
            disabled={!activeId}
            title={t.measureTool}
            aria-label={t.measureTool}
            aria-pressed={!temporaryHand && tool === 'measureTool'}
            onClick={() => requestEdit(() => selectEditorTool('measureTool'))}
          >
            <Ruler />
            <span className="tip">{t.measureTool}</span>
          </button>
        </div>
        <Swatches />
        <button
          title={t.screenMode + ' · ' + (bindings.screenMode ?? 'F')}
          aria-label={t.screenMode}
          onClick={cycleScreen}
        >
          <Fullscreen />
        </button>
      </aside>
      {art && tab && !stale && (
        <Suspense>
          <Artwork key={tab.session} tab={tab} kind={art.kind} close={() => showArt(undefined)} />
        </Suspense>
      )}
    </>
  )
}
