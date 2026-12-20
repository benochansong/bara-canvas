import {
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
import { useWorkspace } from '../../stores/workspace'

export const tools = { hand: Hand, zoom: ZoomIn }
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
  const t = useText()
  const { tool, selectTool, temporaryHand } = useWorkspace()
  return (
    <aside className="toolbar" aria-label={t.tools}>
      {groups.map((group, i) => (
        <div key={i}>
          {group.map(([key, Icon]) => {
            const enabled = key === 'hand' || key === 'zoom'
            const tip = t[key] + ' · ' + (enabled ? (key === 'hand' ? 'H' : 'Z') : t.planned)
            return (
              <button
                key={key}
                aria-label={t[key]}
                title={tip}
                disabled={!enabled}
                aria-pressed={(temporaryHand ? 'hand' : tool) === key}
                onClick={() => enabled && selectTool(key)}
              >
                <Icon />
                <span className="tip">{tip}</span>
              </button>
            )
          })}
        </div>
      ))}
    </aside>
  )
}
