import { gaussian } from '../magnetic/edges'
import { linear, luminance } from '../healing/model'
export type Ticket = {
  id: number
  document: string
  layer: string
  revision: number
  view: 'fbDetailMap' | 'fbEdgeMap'
  width: number
  height: number
  radius: number
}
export const validTicket = (a: Ticket, b: Ticket) =>
  Object.keys(a).every((k) => a[k as keyof Ticket] === b[k as keyof Ticket])
export function analyze(t: Ticket, data: Uint8ClampedArray) {
  const w = t.width,
    h = t.height
  const l = new Float32Array(w * h)
  for (let i = 0, j = 0; i < l.length; i++, j += 4)
    l[i] = luminance(linear[data[j]!]!, linear[data[j + 1]!]!, linear[data[j + 2]!]!)
  const low = l.slice()
  gaussian(low, w, Math.min(10, t.radius / 3))
  for (let i = 0, j = 0; i < l.length; i++, j += 4) {
    const x = i % w
    const dx = l[x === w - 1 ? i : i + 1]! - l[x ? i - 1 : i]!,
      dy = l[i + w < l.length ? i + w : i]! - l[i < w ? i : i - w]!
    const value = t.view === 'fbEdgeMap' ? Math.sqrt(dx * dx + dy * dy) : 0.5 + l[i]! - low[i]!
    data[j] = data[j + 1] = data[j + 2] = value * 255
  }
  return data
}
