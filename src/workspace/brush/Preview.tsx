import { style, strokeOptions, useLibrary } from '../../stores/library'
import { snapshot, useProfiles } from '../../stores/dynamics'
import { useLayoutEffect, useState, useRef } from 'react'
import { useText } from '../../i18n'
import { useBrush, useInk } from '../../stores/brush'
import { useDrawing, profile, activeTool } from '../../stores/drawing'
import { eraseTool } from '../../engines/brush/drawing'
import { maskOf, scanline } from '../../engines/wand/fill'
import { matcher } from '../../engines/wand/match'
import { defaults } from '../../engines/wand/settings'
import { describe } from '../../engines/color/space'
import { Stroke } from '../../engines/brush/engine'
import { point } from '../../engines/brush/path'
import { identity } from '../../engines/transform/matrix'
const samples = ['brTip', 'brLine', 'brCurve', 'brPressure'] as const
export function Preview() {
  const ref = useRef<HTMLCanvasElement>(null),
    t = useText()
  const [mode, show] = useState<(typeof samples)[number]>('brCurve')
  useDrawing()
  const profiles = useProfiles(),
    active = useLibrary((s) => s.active)
  useBrush((s) => s.settings)
  const tool = activeTool(),
    settings = profile(),
    alpha = useBrush((s) => s.foreground),
    hex = useInk((s) => s.foreground)
  useLayoutEffect(() => {
    const g = ref.current!.getContext('2d')!,
      width = 240,
      height = 82
    if (tool === 'magicEraser') {
      const match = matcher([describe([36, 72, 112, 255])], {
        ...defaults,
        metric: settings.metric,
        tolerance: settings.tolerance,
        de76: settings.tolerance,
        alphaTolerance: settings.tolerance,
      })
      const flags = new Uint8Array(width * height),
        im = g.createImageData(width, height)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const radius = Math.hypot(x - 120, y - 41),
            i = y * width + x
          const delta = radius < 14 || radius > 32 ? 0 : radius < 24 ? 60 : 115
          im.data.set([36 + delta, 72 + delta, 112 + delta, 255], i * 4)
          if (match.matches(match.test(36 + delta, 72 + delta, 112 + delta, 255)))
            flags[i] = settings.connected ? 1 : 255
        }
      if (settings.connected) scanline(flags, width, false, 0)
      const mask = maskOf({ width, height }, flags, settings.aa),
        tile = mask.tiles[0] ?? mask.base
      for (let j = 0; j < flags.length; j++)
        im.data[j * 4 + 3] =
          255 - ((typeof tile === 'number' ? tile : tile[j]!) * settings.opacity) / 100
      g.putImageData(im, 0, 0)
      return
    }
    const pen = mode === 'brPressure'
    const s = {
      ...settings,
      size: Math.min(settings.size, mode === 'brTip' ? 72 : 44),
      pressure: pen || settings.pressure,
    }
    const stroke = new Stroke(
      {
        width,
        tool,
        settings,
        style: style(),
        dynamics: strokeOptions(snapshot()),
        height,
        doc: { width, height },
        matrix: identity,
        locked: false,
        mask: false,
        read: () => {
          const data = new Uint8ClampedArray(width * height * 4)
          if (eraseTool(tool))
            for (let j = 0; j < data.length; j += 4) {
              data[j] = 36
              data[j + 1] = 72
              data[j + 2] = 112
              data[j + 3] = 255
            }
          return data
        },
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
          pointerType: 'pen',
          raw: pen || s.pressure ? u : 1,
          time: i * 8,
          pressure: pen || s.pressure ? u : 1,
        })
      }
    stroke.path.finish()
    stroke.flush()
    g.clearRect(0, 0, width, height)
    for (const v of stroke.updated.values())
      g.putImageData(new ImageData(v.data, width, height), 0, 0)
  }, [tool, settings, mode, hex, alpha, profiles, active])
  return (
    <>
      <label>
        {t.brPreview}
        {tool !== 'magicEraser' && (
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
        )}
      </label>
      <canvas className="br-preview" ref={ref} width="240" height="82" />
    </>
  )
}
