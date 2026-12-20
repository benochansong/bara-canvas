import { describe, it, expect } from 'vitest'
import {
  preset,
  presets,
  groupsOf,
  locate,
  locations,
  validate,
  group,
  split,
} from '../workspace/layout/model'
import { fitFrame, relocate, reveal, solve } from '../workspace/layout/docking'
import {
  baseline,
  customLayout,
  removeWorkspace,
  switchLayout,
  encodeWorkspace,
  decodeWorkspace,
  recover,
  storageKey,
} from '../workspace/layout/storage'
import { definitions, verifyKeys, reserved, chord } from '../workspace/layout/shortcuts'
describe('workspace invariants', () => {
  it.each(presets)('keeps a visible document and unique panels in %s', (k) => {
    const l = validate(preset(k))
    for (const [width, height] of [
      [1280, 720],
      [3840, 2160],
      [900, 560],
    ] as const) {
      const plan = solve(l, width - 62, height - 130)
      expect(plan.center.width).toBeGreaterThan(360)
      expect(plan.center.height).toBeGreaterThan(180)
      expect(plan.slots.every((s) => s.box.width >= 250 && s.box.height >= 99)).toBe(true)
    }
  })
  it('splits in both directions, combines, closes empty groups and floats', () => {
    let l = preset()
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      l = relocate(l, 'navigator', { kind: 'edge', side })
      expect(locate(l, 'navigator')?.side).toBe(side)
    }
    l = relocate(l, 'navigator', {
      kind: 'float',
      frame: { x: 800, y: 520, width: 320, height: 420 },
    })
    l = relocate(l, 'history', { kind: 'tab', id: l.floats[0]!.group.id })
    expect(l.floats[0]?.group.tabs).toEqual(['navigator', 'history'])
    l = relocate(l, 'history', { kind: 'edge', side: 'left' }, true)
    expect(l.floats).toHaveLength(0)
    const id = locate(l, 'history')!.group.id
    l = relocate(l, 'layers', { kind: 'split', side: 'right', id })
    expect(l.root.docks.left.child?.kind).toBe('row')
    l = relocate(l, 'history', { kind: 'split', side: 'bottom', id: locate(l, 'layers')!.group.id })
    expect(groupsOf(l.root.docks.left.child)).toHaveLength(3)
    for (const p of locations(l).flatMap((i) => i.group.tabs)) l = relocate(l, p, { kind: 'close' })
    expect(locations(l)).toHaveLength(0)
    expect(solve(l, 900, 600).center.width).toBe(900)
    expect(locate(reveal(l, 'layers'), 'layers')?.side).toBe('left')
  })
  it('rejects unknown, duplicate, cyclic, empty and missing document data', () => {
    const l = preset(),
      g = group('layers')
    l.root.docks.left.child = g
    expect(() => validate(l)).toThrow()
    g.tabs = []
    expect(() => validate(l)).toThrow()
    const n = split(g, group('history'), 'column')
    n.first = n
    l.root.docks.left.child = n
    expect(() => validate(l)).toThrow()
    expect(() => validate({ ...preset(), root: {} })).toThrow()
    expect(() =>
      decodeWorkspace(encodeWorkspace(preset()).replace('"history"', '"script"')),
    ).toThrow()
    expect(() => decodeWorkspace(encodeWorkspace(preset()).replace('1.0.0', '2.0.0'))).toThrow()
  })
  it('constrains external positions and sizes', () => {
    expect(fitFrame({ x: -950, y: 900, width: 12, height: 680 }, 800, 450)).toEqual({
      x: 0,
      y: 0,
      width: 260,
      height: 450,
    })
  })
  it('saves named baselines separately from autosave and recovers a corrupt active layout', () => {
    let c = customLayout(baseline(), '사진', 'new')
    const id = c.active.id
    c = customLayout(c, '작업 공간', 'rename')
    c = { ...c, active: relocate(c.active, 'layers', { kind: 'close' }) }
    c = switchLayout(switchLayout(c, 'painting'), id)
    expect(locate(c.active, 'layers')).toBeUndefined()
    c = switchLayout(c, id, true)
    expect(locate(c.active, 'layers')).toBeTruthy()
    c = customLayout(c, 'Copy', 'new')
    expect(() => customLayout(c, 'copy', 'new')).toThrow()
    expect(() => customLayout(c, ' ', 'new')).toThrow()
    const recovered = recover({ getItem: (k) => (k === storageKey ? 'bad' : JSON.stringify(c)) })
    expect(recovered.warning).toBe(true)
    expect(recovered.data.active.name).toBe('Copy')
    expect(removeWorkspace(c, c.active.id).custom).toHaveLength(1)
    expect(decodeWorkspace(encodeWorkspace(c.active)).keys).toBeUndefined()
    expect(
      recover({
        getItem: () => {
          throw Error()
        },
      }).data.active.preset,
    ).toBe('essentials')
  })
  it('validates shortcuts including conflicts and reserved bindings', () => {
    const defs = definitions({
      edit: [
        { key: 'undo', shortcut: 'Ctrl+Z', run: () => {} },
        { key: 'redo', shortcut: 'Ctrl+Shift+Z', run: () => {} },
      ],
    })
    expect(verifyKeys({ undo: 'Alt+U' }, defs).undo).toBe('Alt+U')
    expect(() => verifyKeys({ undo: 'Ctrl+Shift+Z' }, defs)).toThrow()
    expect(reserved('Ctrl+W')).toBe(true)
    expect(
      chord({
        key: 'z',
        code: 'KeyZ',
        metaKey: true,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
      }),
    ).toBe('Ctrl+Z')
  })
})
