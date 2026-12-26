import { type Harmony, init, make, roles, locks, update } from '../harmony/model'
import { palette, swatch, visible, type Palette, type Swatch } from './model'
import { fromHex, hex } from '../text'
import type { RasterDocument } from '../../document/model'
import { known } from '../../../engines/styles/model'
import { LayerTree } from '../../layer/tree'
import { mapped, type Color } from '../math'
export function fromHarmony(s: Harmony, selected = false, keep = true) {
  const list = s.colors
    .filter((c) => !selected || c.id === s.selected)
    .map((c) => ({
      ...swatch(c.color, c.name, c.role),
      weight: c.weight,
      locked: c.locks.includes('full'),
      locks: c.locks,
      origin: c.id,
      colorSpace: s.space,
    }))
  return { ...palette(s.name, 'user', list), source: 'Harmony', harmony: keep ? s : undefined }
}
const equivalents: Record<string, string> = {
  'main costume': 'primary',
  'secondary costume': 'secondary',
  'skin reference': 'skin',
  armor: 'accent',
  emission: 'accent',
  'text primary': 'text',
  atmosphere: 'background',
  midtone: 'primary',
  material: 'primary',
  wood: 'accent',
  glass: 'surface',
  concrete: 'primary',
  metal: 'border',
  stone: 'secondary',
}
export function harmonyOf(p: Palette, list = visible(p).slice(0, 16)): Harmony {
  const original = p.harmony
  const colors = list.slice(0, 16).map((c, i) => {
    const name = c.role.toLowerCase(),
      role = roles.find((r) => r === (equivalents[name] ?? name)) ?? 'custom'
    const item = original?.colors.find((x) => x.id === c.origin)
    return {
      ...(item ?? make(c.color, i)),
      id: 'c' + i,
      color: c.color,
      name: c.name.slice(0, 64),
      role,
      weight: c.weight,
      locks: locks.filter((k) => (k === 'full' ? c.locked : c.locks.includes(k))),
    }
  })
  if (colors.length < 2) colors.push(make(fromHex('#ffffff'), 1))
  const base =
    colors[
      Math.max(
        0,
        list.findIndex((c) => c.origin === original?.base),
      )
    ]?.id ?? 'c0'
  return update(original ?? init(), {
    name: p.name.slice(0, 64),
    colors,
    base,
    selected: base,
    rule: original?.rule ?? 'custom',
  })
}
export function collect(doc: RasterDocument) {
  const list: Swatch[] = [],
    seen = new Set<string>()
  function visit(value: unknown, role: string) {
    if (!value || typeof value !== 'object') return
    for (const [k, v] of Object.entries(value)) {
      if (
        ['color', 'shadow', 'highlight'].includes(k) &&
        typeof v === 'string' &&
        /^#[a-f0-9]{6}$/i.test(v)
      ) {
        const id = role + v.toUpperCase()
        if (!seen.has(id)) {
          seen.add(id)
          list.push(swatch(fromHex(v), role + ' ' + v, role))
        }
      } else visit(v, role)
    }
  }
  for (const l of doc.layers) {
    if (l.type === 'background') visit({ color: l.color }, 'Background')
    if (l.type === 'adjustment') visit(l.adjustment, l.adjustment.kind)
    for (const e of l.style?.effects ?? []) visit(e, e.type)
  }
  return palette(doc.name.slice(0, 128), 'project', list)
}
export function applyStyle(
  doc: RasterDocument,
  selection: string[],
  kind: 'stroke' | 'colorOverlay',
  color: Color,
) {
  const tree = new LayerTree(doc.layers),
    code = hex(mapped(color))
  let changed = false
  const layers = doc.layers.map((l) => {
    if (
      !selection.includes(l.id) ||
      !tree.allowed(l, 'effects') ||
      !l.style?.effects.some(
        (e) =>
          known(e) &&
          e.type === kind &&
          'color' in e &&
          (e.type !== 'stroke' || e.fill === 'solid'),
      )
    )
      return l
    changed = true
    return {
      ...l,
      style: {
        ...l.style,
        effects: l.style.effects.map((e) =>
          known(e) && e.type === kind && 'color' in e && (e.type !== 'stroke' || e.fill === 'solid')
            ? { ...e, color: code }
            : e,
        ),
      },
      modifiedAt: Date.now(),
      contentRevision: l.contentRevision + 1,
      thumbnailRevision: l.thumbnailRevision + 1,
    }
  })
  if (!changed) throw Error('locked')
  return { ...doc, layers }
}
