import { describe, expect, it, afterEach } from 'vitest'
import { createDocument, validSize } from '../core/document/model'
import { current, useWorkspace } from '../stores/workspace'
import { messages, setLanguage } from '../i18n'
import {
  centered,
  clampZoom,
  documentPoint,
  fit,
  screenPoint,
  zoomAt,
} from '../engines/render/coordinates'

const spec = {
  name: 'Sky',
  width: 1200,
  height: 630,
  background: 'customColor',
  color: '#551155',
} as const
const workspace = useWorkspace.getState
const selected = () => current(workspace())!
afterEach(() => {
  for (const tab of workspace().tabs) workspace().close(tab.doc.id)
})
describe('document invariants', () => {
  it.each([0, -1, 1.2, 8193, NaN, Infinity])('rejects side %s', (width) => {
    expect(validSize({ ...spec, width })).toBe(false)
    expect(() => createDocument({ ...spec, height: width })).toThrow()
  })
  it('allows both bounds and respects device limits', () => {
    expect(validSize({ width: 8192, height: 1 })).toBe(true)
    expect(validSize(spec, 1024)).toBe(false)
  })
  it('builds a background and selects the imported layer without copying pixels', () => {
    const doc = createDocument(spec, 'resource')
    expect(doc.layers).toMatchObject([
      { color: spec.color },
      { resourceId: 'resource', id: doc.activeLayerId },
    ])
    expect(doc.layers[0]!.id).not.toBe(doc.activeLayerId)
  })
  it('keeps independent tabs, pan and history and releases the last tab', () => {
    const a = createDocument(spec)
    workspace().add(a)
    workspace().zoom('actual')
    workspace().pan({ x: 13, y: 47 })
    workspace().add(createDocument(spec))
    expect(selected().doc.id).not.toBe(a.id)
    workspace().activate(a.id)
    expect(selected().view.pan.x).toBe(13)
    expect(selected().past).toHaveLength(0)
    workspace().close(a.id)
    expect(selected().doc.id).not.toBe(a.id)
  })
  it('renames, toggles, travels and invalidates a redo branch', () => {
    const doc = createDocument(spec, 'source')
    workspace().add(doc)
    workspace().edit(doc.activeLayerId, 'Sky 2')
    workspace().edit(doc.activeLayerId, false)
    expect(selected().doc.layers[1]).toMatchObject({ visible: false, name: 'Sky 2' })
    workspace().history('undo')
    workspace().history('undo')
    expect(selected().doc.dirty).toBe(false)
    workspace().history('redo')
    expect(selected().doc.layers[1]).toMatchObject({ visible: true, name: 'Sky 2' })
    workspace().edit(doc.activeLayerId, 'Clouds')
    expect(selected().future).toEqual([])
  })
})
it('keeps the pointer fixed while converting coordinates', () => {
  const area = { width: 930, height: 720 }
  const p = { x: 93, y: 112 }
  const v = fit(spec, area)
  const next = zoomAt(v, area, 4, p)
  const q = screenPoint(documentPoint(p, spec, area, v), spec, area, next)
  expect(q.x).toBeCloseTo(p.x)
  expect(q.y).toBeCloseTo(p.y)
  expect(centered().zoom).toBe(1)
  expect(clampZoom(800)).toBe(64)
  expect(clampZoom(-2)).toBe(0.01)
})
it('changes languages live', () => {
  setLanguage('ko')
  expect(messages().newDoc).toBe('새 문서')
  setLanguage('en')
  expect(messages().newDoc).toBe('New Document')
})
