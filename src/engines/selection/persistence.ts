import { projectTables } from '../../core/chroma/lut/project'
import { archive } from '../modify/settings'
import { recipe } from '../color/recipe'
import { storedPaths, sanitize } from '../lasso/persistence'
import { z } from 'zod'
import { build, walk, type Mask, type Tiles } from './mask'
import { check, type Entries } from '../file/project/limits'
export const maskValue = z.custom<Mask>(
  (v) => !!v && typeof v === 'object' && 'tiles' in v && 'box' in v,
)
export const selectionSchema = z
  .strictObject({
    alphaSource: z.string().max(128).optional(),
    modification: archive.optional(),
    active: maskValue.optional(),
    recipe: recipe.optional(),
    paths: storedPaths.optional(),
    previous: maskValue.optional(),
    previousAlphaSource: z.string().max(128).optional(),
    revision: z.int().nonnegative(),
    saved: z
      .array(
        z.strictObject({
          id: z.uuid(),
          alphaSource: z.string().max(128).optional(),
          name: z.string().trim().min(1).max(120),
          created: z.int().nonnegative(),
          modified: z.int().nonnegative(),
          revision: z.int().positive(),
          mask: maskValue,
          recipe: recipe.optional(),
        }),
      )
      .max(64),
  })
  .refine((v) => new Set(v.saved.map((s) => s.id)).size === v.saved.length)
const path = (id: string) => 'assets/selection/' + id + '.bin'
export function packMask(m: Mask) {
  const dest = new Uint8Array(8 + 4 * Object.keys(m.tiles).length + m.bytes)
  const view = new DataView(dest.buffer)
  view.setUint16(0, 1)
  view.setUint16(2, m.width)
  view.setUint16(4, m.height)
  view.setUint16(6, m.base)
  let p = 8
  walk(m, (i) => {
    const t = m.tiles[i]
    if (t === undefined) return
    view.setUint16(p, i)
    view.setUint16(p + 2, typeof t === 'number' ? t : 256)
    p += 4
    if (typeof t !== 'number') {
      dest.set(t, p)
      p += t.length
    }
  })
  check(p === dest.length)
  return dest
}
export function unpackMask(bytes: Uint8Array, id: string) {
  check(bytes && bytes.length >= 8)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const width = view.getUint16(2),
    height = view.getUint16(4),
    base = view.getUint16(6)
  check(
    view.getUint16(0) === 1 &&
      width > 0 &&
      width <= 8192 &&
      height > 0 &&
      height <= 8192 &&
      base <= 255,
  )
  const tiles: Tiles = {}
  let last = -1
  for (let p = 8; p < bytes.length;) {
    check(p + 4 <= bytes.length)
    const i = view.getUint16(p),
      v = view.getUint16(p + 2),
      x = (i % 32) * 256,
      y = (i >>> 5) * 256
    check(i > last && x < width && y < height && v <= 256)
    last = i
    p += 4
    if (v < 256) tiles[i] = v
    else {
      const n = Math.min(256, width - x) * Math.min(256, height - y)
      check(p + n <= bytes.length)
      tiles[i] = bytes.slice(p, p + n)
      p += n
    }
  }
  return { ...build({ width, height }, base, (i) => tiles[i]), id }
}
export function writer(files: Entries) {
  const seen = new Map<string, Mask>(),
    tables = projectTables(files)
  return (v: unknown) =>
    new TextEncoder().encode(
      JSON.stringify(v, (_key, value) => {
        if (_key === 'data' && value instanceof ArrayBuffer) return tables.save(value)
        if (!value?.tiles || !value?.box || !value?.id || value.base === undefined) return value
        const m = value as Mask
        const old = seen.get(m.id)
        if (!old) {
          files[path(m.id)] = packMask(m)
          seen.set(m.id, m)
        } else if (old !== m && old.tiles !== m.tiles) {
          const blob = packMask(m),
            stored = files[path(m.id)]!
          check(blob.length === stored.length && blob.every((v, i) => v === stored[i]))
        }
        return { selectionResource: m.id }
      }),
    )
}
export function reader(files: Entries) {
  const masks = new Map<string, Mask>()
  const read = (v: unknown) => {
    if (v === undefined) return
    const { selectionResource: id } = z.strictObject({ selectionResource: z.uuid() }).parse(v)
    if (!masks.has(id)) masks.set(id, unpackMask(files[path(id)]!, id))
    return masks.get(id)!
  }
  return {
    masks,
    hydrate(data: unknown, layers: unknown) {
      if (data && typeof data === 'object' && 'channels' in data) {
        const c = data.channels as { items: { pixels: unknown }[]; assets: { planes: unknown[] }[] }
        check(
          c &&
            Array.isArray(c.items) &&
            c.items.length <= 64 &&
            Array.isArray(c.assets) &&
            c.assets.length <= 24,
        )
        for (const a of c.items) a.pixels = read(a.pixels)
        for (const a of c.assets) {
          check(Array.isArray(a.planes) && a.planes.length === 4)
          a.planes = a.planes.map(read)
        }
      }
      if (data && typeof data === 'object' && 'marquee' in data) {
        const v = data.marquee as { active?: Mask; previous?: Mask; saved: { mask?: Mask }[] }
        check(v && Array.isArray(v.saved) && v.saved.length <= 64)
        if ('paths' in v) v.paths = sanitize(v.paths)
        v.active = read(v.active)
        v.previous = read(v.previous)
        for (const saved of v.saved) saved.mask = read(saved.mask)
      }
      if (Array.isArray(layers))
        for (const l of layers) {
          if (l?.pasteMask?.pixels !== undefined) l.pasteMask.pixels = read(l.pasteMask.pixels)
          const s = l?.filterStack
          if (s && Array.isArray(s.filters) && s.filters.length <= 64)
            for (const m of [
              s.mask,
              ...s.filters.flatMap((f: { mask?: unknown; depthMap?: unknown }) => [
                f?.mask,
                f?.depthMap,
              ]),
            ])
              if (m?.pixels !== undefined) m.pixels = read(m.pixels)
        }
    },
  }
}
