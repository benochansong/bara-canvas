import { z } from 'zod'
import { endian, requireValue, uuid } from './model'
import type { Entries } from '../../../engines/file/project/limits'
const path = (id: string) => 'assets/lut/' + id + '.bin'
export function projectTables(files: Entries) {
  const byData = new Map<ArrayBuffer, string>(),
    resources = new Map<string, ArrayBuffer>()
  return {
    save(data: ArrayBuffer) {
      let id = byData.get(data)
      if (!id) {
        for (const [key, b] of resources)
          if (b.byteLength === data.byteLength) {
            const other = new Uint8Array(b)
            if (new Uint8Array(data).every((x, i) => x === other[i])) {
              id = key
              break
            }
          }
        if (!id) {
          id = uuid()
          resources.set(id, data)
          files[path(id)] = endian(new Uint8Array(data))
        }
        byData.set(data, id)
      }
      return { lutResource: id }
    },
    restore(layers: unknown) {
      requireValue(Array.isArray(layers))
      const read = (t: { data: unknown }) => {
        const { lutResource: id } = z.strictObject({ lutResource: z.uuid() }).parse(t.data)
        if (!resources.has(id)) {
          const bytes = files[path(id)]
          requireValue(bytes && bytes.length && bytes.length <= 36 * 1024 ** 2)
          resources.set(id, endian(bytes).buffer)
        }
        t.data = resources.get(id)
      }
      for (const l of layers) {
        const s = l?.adjustment
        if (s?.kind !== 'lut') continue
        requireValue(Array.isArray(s.stack) && s.stack.length <= 16)
        for (const entry of s.stack) {
          read(entry.table)
          if (entry.shaper) read(entry.shaper)
        }
      }
      return resources.size
    },
  }
}
