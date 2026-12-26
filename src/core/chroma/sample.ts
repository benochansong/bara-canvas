import type { Config } from './config'
import type { RasterDocument } from '../document/model'
import type { Point } from '../types/geometry'
import { sample } from '../../engines/magnetic/source'
import { initial } from '../../engines/magnetic/settings'
import { sampleBox } from '../../engines/color/sample'
import { at } from '../../engines/selection/mask'
import { color, decode, encode, type V } from './math'
export function average(d: ArrayLike<number>, o: Config) {
  const sums: V = [0, 0, 0],
    values: number[][] = [[], [], [], []]
  let total = 0,
    alpha = 0,
    n = 0
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]! / 255
    if (!a && o.ignore) continue
    n++
    alpha += a
    const weight = o.mode === 'weighted' ? a : 1
    total += weight
    if (o.mode === 'median') values[3]!.push(a)
    for (let j = 0; j < 3; j++) {
      const x = d[i + j]! / 255
      if (o.mode === 'median') values[j]!.push(x)
      else sums[j] = sums[j]! + weight * (o.mode === 'linear' ? decode(x) : x)
    }
  }
  if (!alpha || !total) return
  function median(i: number) {
    const a = values[i]!.sort((a, b) => a - b)
    return (a[(a.length - 1) >> 1]! + a[a.length >> 1]!) * 0.5
  }
  const v = sums.map((s, i) =>
    o.mode === 'median' ? median(i) : o.mode === 'linear' ? encode(s / total) : s / total,
  ) as V
  return color(v, o.mode === 'median' ? median(3) : alpha / n)
}
export function measure(doc: RasterDocument, p: Point, o: Config) {
  if (!(p.x >= 0 && p.y >= 0 && p.x < doc.width && p.y < doc.height)) return
  const index = doc.layers.findIndex((l) => l.id === doc.activeLayerId),
    active = doc.layers[index]
  if (
    !active ||
    (o.source === 'smart' && !active.smart) ||
    (o.source === 'group' && active.type !== 'group' && !active.parentId)
  )
    return
  const box = sampleBox(doc, p, o.size)
  let layers = doc.layers
  if (o.source === 'below') {
    const ancestors = new Set<string>()
    let parent = active.parentId
    while (parent && !ancestors.has(parent)) {
      ancestors.add(parent)
      parent = layers.find((l) => l.id === parent)?.parentId ?? null
    }
    layers = layers.filter((l, i) => i <= index || ancestors.has(l.id))
  }
  if (o.before) layers = layers.map((l) => (l.type === 'adjustment' ? { ...l, visible: false } : l))
  const source =
    o.source === 'current' || o.source === 'smart'
      ? 'mgRendered'
      : o.source === 'group'
        ? 'mgGroup'
        : 'mgAll'
  const alpha = doc.channels?.items.find((a) => a.id === o.channel)
  const part = 'RGBA'.indexOf(o.channel)
  if (o.source === 'channel' && !alpha && part < 0) return
  const d =
    o.source === 'channel' && alpha
      ? new Uint8ClampedArray(box.width * box.height * 4)
      : sample({ ...doc, layers }, { ...initial, source, effects: true }, box, 1).data
  if (o.source === 'channel')
    for (let j = 0, i = 0; j < d.length; j += 4, i++) {
      const n = alpha
        ? at(alpha.pixels, box.x + (i % box.width), box.y + Math.floor(i / box.width))
        : d[j + part]!
      d[j] = d[j + 1] = d[j + 2] = n
      d[j + 3] = 255
    }
  return average(d, o)
}
