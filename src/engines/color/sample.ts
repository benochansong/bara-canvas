import type { Point, Size, Bounds } from '../../core/types/geometry'
import type { Pixels } from '../magnetic/edges'
import { describe, type RGBA } from './space'
export const averages = ['cwWeighted', 'cwMean', 'cwMedian'] as const
export type Average = (typeof averages)[number]
export function sampleBox(s: Size, p: Point, size: number) {
  const x = Math.floor(p.x),
    y = Math.floor(p.y),
    r = size >> 1
  if (!(x >= 0 && y >= 0 && x < s.width && y < s.height)) throw Error('cwOutside')
  const a = Math.max(0, x - r),
    b = Math.max(0, y - r)
  return {
    x: a,
    y: b,
    width: Math.min(s.width, x + r + 1) - a,
    height: Math.min(s.height, y + r + 1) - b,
  }
}
const median = (a: number[]) => {
  a.sort((x, y) => x - y)
  return a.length ? Math.round((a[(a.length - 1) >> 1]! + a[a.length >> 1]!) / 2) : 0
}
export function sampleColor(
  { data, width, height }: Pixels,
  method: Average,
  box: Bounds = { x: 0, y: 0, width, height },
): RGBA {
  let r = 0,
    g = 0,
    b = 0,
    alpha = 0,
    total = 0
  const mr: number[] = [],
    mg: number[] = [],
    mb: number[] = [],
    ma: number[] = []
  for (let y = box.y; y < box.y + box.height; y++)
    for (let x = box.x; x < box.x + box.width; x++) {
      const i = 4 * (y * width + x),
        a = data[i + 3]!
      alpha += a
      if (method === 'cwMedian') ma.push(a)
      if (!a) continue
      if (method === 'cwMedian') {
        mr.push(data[i]!)
        mg.push(data[i + 1]!)
        mb.push(data[i + 2]!)
        continue
      }
      const weight = method === 'cwWeighted' ? a : 1
      r += data[i]! * weight
      g += data[i + 1]! * weight
      b += data[i + 2]! * weight
      total += weight
    }
  if (method === 'cwMedian') {
    const a = median(ma)
    return a ? [median(mr), median(mg), median(mb), a] : [0, 0, 0, 0]
  }
  return total
    ? [
        Math.round(r / total),
        Math.round(g / total),
        Math.round(b / total),
        Math.round(alpha / (box.width * box.height)),
      ]
    : [0, 0, 0, 0]
}
export type Read = (b: Bounds) => Promise<Pixels>
export async function pick(read: Read, s: Size, p: Point, size: number, method: Average) {
  return describe(sampleColor(await read(sampleBox(s, p, size)), method))
}
