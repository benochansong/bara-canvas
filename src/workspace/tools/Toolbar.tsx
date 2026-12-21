import { LassoButton } from '../lasso/Button'
import { MarqueeButton } from '../selection/Menus'
import { requestEdit, selectEditorTool } from '../../engines/image/controller'
import {
  Ruler,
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
  PenTool,
  Type,
  Square,
  Hand,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react'
import { useText, type TextKey } from '../../i18n'
import { useStudio, cycleScreen } from '../layout/store'
import { useInk } from '../panels/Dock'
import { useWorkspace } from '../../stores/workspace'

export const tools = {
  marquee: SquareDashed,
  lasso: Lasso,
  wand: WandSparkles,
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
  const t = useText(),
    { active, bindings } = useStudio((s) => s.data),
    ink = useInk()
  const order: [TextKey, LucideIcon][][] = []
  for (const tool of active.toolbar) {
    if (!tool.visible) continue
    if (!order.length || tool.breakBefore) order.push([])
    order.at(-1)!.push(groups.flat().find(([key]) => key === tool.id)!)
  }
  const { tool, activeId, temporaryHand } = useWorkspace()
  return (
    <aside className={'toolbar ' + active.columns} aria-label={t.tools}>
      {order.map((group, i) => (
        <div key={i}>
          {group.map(([key, Icon]) => {
            if (key === 'object')
              return (
                <button
                  key={key}
                  className="cw-button"
                  title={t.wand + ' · ' + (bindings.wand ?? 'W')}
                  aria-label={t.wand}
                  aria-pressed={tool === 'wand' && !temporaryHand}
                  onClick={() => requestEdit(() => selectEditorTool('wand'))}
                >
                  <Icon />
                  <span className="tip">
                    {t.wand} · {bindings.wand ?? 'W'}
                  </span>
                </button>
              )
            if (key === 'lasso') return <LassoButton key={key} binding={bindings[key]} />
            if (key === 'marquee') return <MarqueeButton key={key} binding={bindings[key]} />
            const enabled = key === 'hand' || key === 'zoom' || key === 'move' || key === 'crop'
            const tip =
              t[key] +
              ' · ' +
              (enabled
                ? (bindings[key] ??
                  (key === 'hand' ? 'H' : key === 'move' ? 'V' : key === 'crop' ? 'C' : 'Z'))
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
      <div className="ink-tools">
        {(['foreground', 'background'] as const).map((k) => (
          <input
            type="color"
            key={k}
            title={t[k]}
            aria-label={t[k]}
            value={ink[k]}
            onChange={(e) => useInk.setState({ [k]: e.target.value })}
          />
        ))}
      </div>
      <button
        title={t.screenMode + ' · ' + (bindings.screenMode ?? 'F')}
        aria-label={t.screenMode}
        onClick={cycleScreen}
      >
        <Fullscreen />
      </button>
    </aside>
  )
}
