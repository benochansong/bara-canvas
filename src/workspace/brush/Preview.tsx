import { useLayoutEffect, useState, useRef } from 'react'
import { useText } from '../../i18n'
import { useBrush, useInk } from '../../stores/brush'
import { Stroke } from '../../engines/brush/engine'
import { point } from '../../engines/brush/path'
import { identity } from '../../engines/transform/matrix'
const samples = ['brTip', 'brLine', 'brCurve', 'brPressure'] as const
export function Preview() {
  const ref = useRef<HTMLCanvasElement>(null),
    t = useText()
  const [mode, show] = useState<(typeof samples)[number]>('brCurve')
  const settings = useBrush((s) => s.settings),
    alpha = useBrush((s) => s.foreground),
    hex = useInk((s) => s.foreground)
  useLayoutEffect(() => {
    const g = ref.current!.getContext('2d')!,
      width = 240,
      height = 82
    const pen = mode === 'brPressure'
    const s = {
      ...settings,
      size: Math.min(settings.size, mode === 'brTip' ? 72 : 44),
      pressure: pen || settings.pressure,
    }
    const stroke = new Stroke(
      {
        width,
        height,
        doc: { width, height },
        matrix: identity,
        locked: false,
        mask: false,
        read: () => new Uint8ClampedArray(width * height * 4),
      },
      s,
      { hex, alpha },
    )
    if (mode === 'brTip') stroke.path.add(point({ x: 120, y: 41 }))
    else
      for (let i = 0; i <= 60; i++) {
        const u = i / 60
        stroke.path.add({
          ...point({
            x: 25 + 190 * u,
            y: 41 + (mode === 'brCurve' ? 17 * Math.sin(Math.PI * 2 * u) : 0),
          }),
          pressure: pen || s.pressure ? u : 1,
        })
      }
    stroke.path.finish()
    stroke.flush()
    g.clearRect(0, 0, width, height)
    for (const v of stroke.updated.values())
      g.putImageData(new ImageData(v.data, width, height), 0, 0)
  }, [settings, mode, hex, alpha])
  return (
    <>
      <label>
        {t.brPreview}
        <select
          aria-label={t.brStroke}
          value={mode}
          onChange={(e) => show(e.target.value as typeof mode)}
        >
          {samples.map((m) => (
            <option key={m} value={m}>
              {t[m]}
            </option>
          ))}
        </select>
      </label>
      <canvas className="br-preview" ref={ref} width="240" height="82" />
    </>
  )
}
