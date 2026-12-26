import { read, color, mapped, type V } from '../math'
import {
  check,
  folder,
  palette,
  swatch,
  visible,
  type Group,
  type Palette,
  type Swatch,
} from './model'
export function decodeASE(bytes: Uint8Array, name: string) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let i = 0,
    skipped = 0
  const u16 = () => {
    const v = data.getUint16(i)
    i += 2
    return v
  }
  const u32 = () => {
    const v = data.getUint32(i)
    i += 4
    return v
  }
  const f = () => {
    const v = data.getFloat32(i)
    i += 4
    check(Number.isFinite(v))
    return v
  }
  const label = () => {
    const len = u16()
    check(len > 0 && len <= 2049)
    let s = ''
    for (let j = 1; j < len; j++) s += String.fromCharCode(u16())
    check(u16() === 0)
    return s.trim().slice(0, 128) || 'Color'
  }
  check(u32() === 0x41534546 && u16() === 1 && u16() === 0)
  const count = u32(),
    stack: string[] = [],
    groups: Group[] = [],
    items: Swatch[] = []
  check(count <= 100000)
  for (let j = 0; j < count; j++) {
    const type = u16(),
      size = u32(),
      end = i + size
    check(end <= bytes.length)
    if (type === 0xc001) {
      const g = folder(label(), stack.at(-1) ?? null)
      g.order = groups.length
      groups.push(g)
      stack.push(g.id)
      check(stack.length <= 32)
    } else if (type === 0xc002) check(stack.pop())
    else if (type === 1) {
      const title = label(),
        model = String.fromCharCode(
          data.getUint8(i++),
          data.getUint8(i++),
          data.getUint8(i++),
          data.getUint8(i++),
        )
          .trim()
          .toUpperCase()
      if (['RGB', 'LAB', 'GRAY'].includes(model)) {
        const values: V = model === 'GRAY' ? [f(), 0, 0] : [f(), f(), f()]
        check(
          values[0] >= 0 &&
            values[0] <= 1 &&
            values.every((n) => (model === 'LAB' ? Math.abs(n) <= 160 : n >= 0 && n <= 1)),
        )
        const c =
          model === 'LAB'
            ? read('lab', [values[0] * 100, values[1], values[2]])
            : model === 'GRAY'
              ? color([values[0], values[0], values[0]])
              : color(values)
        check(u16() <= 2)
        items.push({ ...swatch(c, title), groupId: stack.at(-1) ?? null, tags: ['ASE', model] })
      } else {
        skipped++
        check(i <= end)
        i = end
      }
    } else {
      skipped++
      i = end
    }
    check(i === end)
  }
  check(i === bytes.length && !stack.length && items.length)
  return { value: { ...palette(name, 'user', items), groups }, skipped }
}
export function encodeASE(p: Palette) {
  const parts: Uint8Array[] = []
  function block(type: number, title = '', v?: V) {
    const len = (title ? 4 + title.length * 2 : 0) + (v ? 18 : 0)
    const a = new Uint8Array(len + 6),
      view = new DataView(a.buffer)
    view.setUint16(0, type)
    view.setUint32(2, len)
    let i = 6
    if (title) {
      view.setUint16(i, title.length + 1)
      i += 2
      for (let j = 0; j < title.length; j++, i += 2) view.setUint16(i, title.charCodeAt(j))
      i += 2
    }
    if (v) {
      view.setUint32(i, 0x52474220)
      i += 4
      for (const n of v) {
        view.setFloat32(i, Math.min(1, Math.max(0, n)))
        i += 4
      }
      view.setUint16(i, 2)
    }
    parts.push(a)
  }
  const byGroup = new Map<string | null, Swatch[]>()
  for (const s of visible(p)) {
    if (!byGroup.has(s.groupId)) byGroup.set(s.groupId, [])
    byGroup.get(s.groupId)!.push(s)
  }
  function write(parent: string | null) {
    for (const c of byGroup.get(parent) ?? []) block(1, c.name, mapped(c.color).v)
    for (const g of p.groups)
      if (!g.deleted && g.parent === parent) {
        block(0xc001, g.name)
        write(g.id)
        block(0xc002)
      }
  }
  write(null)
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 12)),
    head = new DataView(out.buffer)
  head.setUint32(0, 0x41534546)
  head.setUint16(4, 1)
  head.setUint32(8, parts.length)
  let at = 12
  for (const a of parts) {
    out.set(a, at)
    at += a.length
  }
  return out
}
