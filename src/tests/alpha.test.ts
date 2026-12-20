import { it, expect } from 'vitest'
import { en, ko } from '../i18n/messages'
import {
  centered,
  deviceToViewport,
  documentToScreen,
  screenToDocument,
  screenToViewport,
  viewportToDevice,
  zoomAt,
} from '../engines/render/coordinates'
import { scales } from '../workspace/layout/model'
import { recordFault, recentFaults } from '../services/faults'
it('round trips fractional client positions, anchors and device pixels across all UI scales', () => {
  const doc = { width: 8192, height: 4097 },
    area = { width: 1017, height: 731 }
  let peak = 0
  for (const scale of scales)
    for (const dpr of [1, 1.25, 1.5, 2])
      for (const zoom of [0.01, 0.1, 0.25, 0.5, 1, 1.25, 2, 4, 8, 16, 32, 64]) {
        const rect = {
          x: 72.5,
          y: 113.25,
          width: (area.width * scale) / 100,
          height: (area.height * scale) / 100,
        }
        const base = { ...centered(), pan: { x: 31.2, y: -72.8 } }
        for (const point of [
          { x: 73.5, y: 124 },
          { x: 879.4, y: 570.2 },
          { x: 500, y: 302 },
        ]) {
          const anchor = screenToViewport(point, rect, area)
          const view = zoomAt(
            base,
            area,
            zoom,
            deviceToViewport(viewportToDevice(anchor, dpr), dpr),
          )
          for (const v of [base, view]) {
            const back = documentToScreen(
              screenToDocument(point, rect, doc, area, v),
              rect,
              doc,
              area,
              view,
            )
            peak = Math.max(peak, Math.hypot(point.x - back.x, point.y - back.y))
          }
        }
      }
  expect(peak).toBeLessThan(1e-7)
})
it('has bilingual strings and keeps only bounded non-identifying diagnostics', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(ko).sort())
  for (const value of [...Object.values(en), ...Object.values(ko)])
    expect(value.trim()).not.toMatch(/^$|�/)
  for (let i = 0; i < 50; i++) recordFault('saveError', 'project', Error('private file.png'))
  expect(recentFaults()).toHaveLength(40)
  expect(JSON.stringify(recentFaults())).not.toContain('private')
})
