import { requestNext } from '../../engines/transform/session'
import {
  Fullscreen,
  Move,
  SquareDashed,
  Lasso,
  MousePointerSquareDashed,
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

export const tools = { hand: Hand, zoom: ZoomIn, move: Move }
const groups: [TextKey, LucideIcon][][] = [
  [
    ['move', Move],
    ['marquee', SquareDashed],
    ['lasso', Lasso],
    ['object', MousePointerSquareDashed],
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
  const { tool, selectTool, temporaryHand } = useWorkspace()
  return (
    <aside className={'toolbar ' + active.columns} aria-label={t.tools}>
      {order.map((group, i) => (
        <div key={i}>
          {group.map(([key, Icon]) => {
            const enabled = key === 'hand' || key === 'zoom' || key === 'move'
            const tip =
              t[key] +
              ' · ' +
              (enabled
                ? (bindings[key] ?? (key === 'hand' ? 'H' : key === 'move' ? 'V' : 'Z'))
                : t.planned)
            return (
              <button
                key={key}
                aria-label={t[key]}
                title={tip}
                disabled={!enabled}
                aria-pressed={(temporaryHand ? 'hand' : tool) === key}
                onClick={() => enabled && requestNext(() => selectTool(key))}
              >
                <Icon />
                <span className="tip">{tip}</span>
              </button>
            )
          })}
        </div>
      ))}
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
