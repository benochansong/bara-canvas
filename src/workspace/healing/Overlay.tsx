import { useLayoutEffect, useRef } from 'react'
import { useHealing } from '../../stores/healing'
import { current, useWorkspace } from '../../stores/workspace'
import { origin } from '../../engines/render/coordinates'
import { useText } from '../../i18n'
export function HealingOverlay() {
  const s = useHealing(),
    t = useText(),
    tab = useWorkspace(current),
    area = useWorkspace((w) => w.area)
  const ref = useRef<HTMLCanvasElement>(null)
  const b = s.preview?.box ?? s.brush?.box
  const repair = s.preview?.result.repairs[s.index]
  const v = s.view,
    threshold = s.settings.threshold
  useLayoutEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g || !b) return
    const im = g.createImageData(b.width, b.height),
      p = im.data
    const mask = repair?.coverage ?? s.brush?.mask
    if (mask)
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue
        const j = i * 4
        if (!repair || v === 'hlAffected') {
          p[j] = 36
          p[j + 1] = 172
          p[j + 2] = 255
          p[j + 3] = mask[i]! * 150
          continue
        }
        if (v === 'hlBefore' || (v === 'hlSplit' && i % b.width < b.width / 2)) continue
        if (v === 'hlConfidence' || v === 'hlLow') {
          const n = repair.confidence[i]! / 2.55
          if (v === 'hlLow' && n >= threshold) continue
          p[j] = n < 75 || n < threshold ? 250 : 48
          p[j + 1] = n < threshold ? 68 : 211
          p[j + 2] = 74
          p[j + 3] = 190
        } else {
          for (let k = 0; k < 3; k++) p[j + k] = repair.rgb[i * 3 + k]!
          p[j + 3] = mask[i]! * 255
        }
      }
    g.putImageData(im, 0, 0)
  }, [b, repair, s.brush, threshold, v])
  if (!tab) return null
  const start = origin(tab.doc, area, tab.view),
    z = tab.view.zoom
  const label = s.stage ?? s.message ?? (s.preview ? 'hlReview' : undefined)
  return (
    <>
      {b && (
        <canvas
          className="hl-preview"
          width={b.width}
          height={b.height}
          ref={ref}
          aria-hidden
          style={{
            left: start.x + b.x * z,
            top: start.y + b.y * z,
            width: b.width * z,
            height: b.height * z,
          }}
        />
      )}
      {label && (
        <div role="status" className="hl-notice">
          {s.stage && <progress />}
          {t[label]}
          {s.preview && s.message && ' ' + t.hlReview}
        </div>
      )}
    </>
  )
}
