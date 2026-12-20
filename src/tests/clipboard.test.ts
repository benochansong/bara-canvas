import { plan } from '../core/layer/operations'
import { setLanguage } from '../i18n'
import { describe, it, expect } from 'vitest'
import {
  defaults,
  positions,
  presets,
  settings,
  power,
  angleAt,
  formatName,
} from '../engines/clipboard/arrays'
import { selection, splitAlpha, coverage, mapMask, maskSchema } from '../engines/clipboard/mask'
import {
  matrix,
  translate,
  project,
  rotate,
  mul,
  pt,
  transformed,
  scale,
} from '../engines/transform/matrix'
import { layerDefaults, type Layer } from '../core/layer/model'
import { createDocument } from '../core/document/model'
import { duplicateDocument, remap } from '../engines/clipboard/transfer'
import { match, marker, incoming } from '../services/clipHistory'
const box = { x: 5, y: 5, width: 10, height: 10 }
describe('Repeat, layout and clipboard geometry', () => {
  it('numbers repeated layer names and localizes the copy suffix', () => {
    const doc = createDocument(
      { name: 'Accent', width: 40, height: 40, background: 'transparent', color: '#000' },
      crypto.randomUUID(),
    )
    const first = plan(doc, [doc.activeLayerId], { kind: 'duplicateLayer' })!.after
    expect(first.layers.at(-1)?.name).toBe('Accent Copy')
    const second = plan({ ...doc, ...first }, first.selected, { kind: 'duplicateLayer' })!.after
    expect(second.layers.at(-1)?.name).toBe('Accent Copy 2')
    try {
      setLanguage('ko')
      expect(
        plan(doc, [doc.activeLayerId], { kind: 'duplicateLayer' })!.after.layers.at(-1)?.name,
      ).toBe('Accent 복사본')
    } finally {
      setLanguage('en')
    }
  })

  it.each(presets(box))('$name is a real layout', ({ value }) => {
    const slots = positions(settings.parse(value), box)
    expect(slots.length).toBeGreaterThan(1)
    expect(slots.every((v) => v.m.every(Number.isFinite))).toBe(true)
  })
  it('preserves partial endpoints and excludes the full turn', () => {
    const s = { ...defaults('radialArray', box), radius: 300, count: 24 }
    expect(angleAt(s, 23)).toBe(345)
    expect(angleAt({ ...s, count: 1, arc: 180 }, 0)).toBe(0)
    expect(angleAt({ ...s, arc: 180 }, 23)).toBe(180)
    expect(angleAt({ ...s, clockwise: false, arc: 180, endpoint: false }, 23)).toBe(-172.5)
    expect(positions(s, box).map((r) => r.angle)).toEqual(
      Array.from({ length: 24 }, (_, i) => 15 * i),
    )
  })
  it('uses original matrices in either coordinate space', () => {
    const orig = rotate(90),
      s = { ...defaults('stepRepeat', box), dx: 10 }
    expect(project(positions(s, box)[4]!.m, pt(0, 0)).x).toBe(50)
    expect(project(positions({ ...s, local: true }, box, orig)[4]!.m, pt(0, 0)).y).toBeCloseTo(50)
    const delta = mul(translate(100, 0), rotate(15))
    const l: Layer = { ...layerDefaults('A', 10, 10), type: 'image', resourceId: 'id' }
    let moved = l as Layer
    for (let n = 1; n <= 10; n++) {
      moved = transformed(moved, delta)
      matrix(moved).forEach((v, i) => expect(v).toBeCloseTo(power(delta, n)[i]!, 9))
    }
  })
  it('distinguishes distance, gap, total size and offsets', () => {
    const s = { ...defaults('gridArray', box), offsetX: 5, names: 'cell' as const, prefix: 'Cell' }
    const slots = positions(s, box)
    expect(slots[3]!.m[2]).toBe(5)
    expect(slots[4]!.m[2]).toBe(35)
    expect(formatName(s, slots[4]!, 'A')).toBe('Cell_R02_C02')
    expect(positions({ ...s, distribution: 'total', dx: 110 }, box)[2]!.m[2]).toBe(100)
    expect(() => positions({ ...s, rows: 100, columns: 11 }, box)).toThrow()
  })
  it.each(['rectangle', 'ellipse', 'polygon'] as const)(
    'separates soft %s masks and inverse masks',
    (shape) => {
      const m = mapMask(
        { ...selection(40, 40), shape, feather: 5, density: 0.76 },
        mul(translate(10, 10), scale(2)),
      )
      expect(maskSchema.safeParse(m).success).toBe(true)
      const a = coverage(m),
        b = coverage({ ...m, inverted: true })
      expect(a(50, 50)).toBeCloseTo(0.76)
      for (let x = 0; x < 110; x++) expect(a(x, 40) + b(x, 40)).toBeCloseTo(1)
    },
  )
  it('reconstructs source alpha under source-over', () => {
    for (const a of [0, 0.1, 0.5, 0.99, 1])
      for (const m of [0, 0.25, 0.7, 1]) {
        const v = splitAlpha(a, m)
        expect(v.part + (1 - v.part) * v.left).toBeCloseTo(a, 10)
      }
  })
  it('remaps structure and drops missing clip bases', () => {
    const doc = createDocument(
      { name: 'Logo', width: 10, height: 10, background: 'transparent', color: '#000' },
      crypto.randomUUID(),
    )
    const copy = duplicateDocument(doc, 'Copy')
    expect(copy.id).not.toBe(doc.id)
    expect(copy.layers[1]!.id).not.toBe(doc.layers[1]!.id)
    expect(copy.layers[1]!.resourceId).toBe(doc.layers[1]!.resourceId)
    const clipped = { ...doc.layers[1]!, clip: { base: doc.layers[0]!.id } } as Layer
    expect(remap([clipped], 'shared').layers[0]!.clip).toBeUndefined()
  })
  it('does not use an old structure for unmatched paste text', () => {
    expect(match(marker('missing'))).toBeUndefined()
    expect(
      incoming({ files: [], getData: () => 'Hello' } as unknown as DataTransfer),
    ).toBeUndefined()
  })
})
