import { index, type Pixels } from '../healing/model'
import type { Input, Options } from './model'
import { distances } from '../modify/distance'
export type Level = {
  w: number
  h: number
  data: Uint8ClampedArray
  hole: Uint8Array
  allowed: Uint8Array
  scale: number
}
export function pyramid(j: Input, mask: Uint8Array) {
  const { field, box, o } = j,
    w = field.width,
    h = field.height,
    hole = new Uint8Array(w * h),
    allowed = j.allowed.slice()
  for (let i = 0; i < mask.length; i++)
    if (mask[i]) {
      const p = index(field, box.x + (i % box.width), box.y + Math.floor(i / box.width))
      hole[p] = 1
      allowed[p] = 0
    }
  if (!allowed.includes(1)) throw Error('ptInsufficient')
  const levels: Level[] = [{ w, h, data: field.data, allowed, hole, scale: 1 }]
  const span = Math.max(box.width, box.height)
  while (levels.length < 5) {
    const prev = levels[levels.length - 1]!
    if (span / prev.scale <= (o.quality === 'hlFast' ? 24 : 48) || Math.min(prev.w, prev.h) < 24)
      break
    const next = down(prev)
    if (!next.allowed.includes(1)) break
    levels.push(next)
  }
  return levels.reverse()
}
function down(p: Level): Level {
  const w = Math.ceil(p.w / 2),
    h = Math.ceil(p.h / 2),
    n = w * h,
    data = new Uint8ClampedArray(n * 4),
    allowed = new Uint8Array(n).fill(1),
    hole = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const x = (i % w) * 2,
      y = Math.floor(i / w) * 2
    let count = 0,
      r = 0,
      g = 0,
      b = 0
    for (let v = y; v < Math.min(p.h, y + 2); v++)
      for (let u = x; u < Math.min(p.w, x + 2); u++) {
        const k = v * p.w + u
        if (!p.allowed[k]) allowed[i] = 0
        if (p.hole[k]) hole[i] = 1
        if (!p.allowed[k] || p.hole[k]) continue
        r += p.data[4 * k]!
        g += p.data[4 * k + 1]!
        b += p.data[4 * k + 2]!
        count++
      }
    if (count) {
      data[i * 4] = r / count
      data[i * 4 + 1] = g / count
      data[i * 4 + 2] = b / count
      data[i * 4 + 3] = 255
    }
  }
  return { w, h, data, allowed, hole, scale: p.scale * 2 }
}
// Estimate structural continuations only from opposing known endpoints. This is a
// target for matching, never a source of texture. No defect pixels enter features.
export function guidance(p: Level, o: Options) {
  const { w, h, hole, allowed, data } = p,
    n = w * h,
    guide = data.slice(),
    certainty = new Float32Array(n),
    depth = new Uint16Array(n)
  distances(hole, w, false, 'moClamp', 1, (i, d) => {
    if (hole[i]) depth[i] = Math.min(65535, Math.round(Math.sqrt(d)))
  })
  for (let i = 0; i < n; i++) if (hole[i]) guide.fill(0, i * 4, i * 4 + 4)
  if (o.edge || o.strength) {
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const step = dy * w + dx
      for (let i = 0; i < n; i++) {
        if (!hole[i]) continue
        const x = i % w
        if ((dx > 0 && x === 0) || (dx < 0 && x === w - 1) || i < step || !allowed[i - step])
          continue
        let t = i,
          len = 0
        while (hole[t]) {
          len++
          if ((dx > 0 && t % w === w - 1) || (dx < 0 && t % w === 0)) {
            t = -1
            break
          }
          t += step
        }
        if (!allowed[t]) continue
        const a = (i - step) * 4,
          b = t * 4
        const delta =
          Math.abs(data[a]! - data[b]!) +
          Math.abs(data[a + 1]! - data[b + 1]!) +
          Math.abs(data[a + 2]! - data[b + 2]!)
        // A narrow line exits both banks with a strong local contrast.
        let edge = 0
        for (const k of [i - step, t]) {
          const axis = dx ? w : 1
          for (const j of [k - axis, k + axis])
            if (allowed[j] && (axis === w || Math.abs((k % w) - (j % w)) === 1))
              edge += Math.abs(data[k * 4 + 1]! - data[j * 4 + 1]!)
        }
        // Reject a spurious diagonal between two perpendicular lines. Both
        // banks must also agree one step farther along the proposed tangent.
        if (edge > 80) {
          const left = i - step * 2,
            right = t + step
          if (
            !allowed[left] ||
            !allowed[right] ||
            Math.abs(data[4 * left + 1]! - data[a + 1]!) > 32 ||
            Math.abs(data[4 * right + 1]! - data[b + 1]!) > 32
          )
            continue
        }
        const weight =
          (1 + Math.min(6, edge / 75)) /
          (1 + delta / 24) /
          Math.pow(len * (dx && dy ? 1.414 : 1), 0.35)
        for (let j = 0; j < len; j++) {
          const k = i + j * step,
            old = certainty[k]!,
            f = (1 + j) / (1 + len)
          if (old >= weight) continue
          for (let c = 0; c < 3; c++) guide[k * 4 + c] = (1 - f) * data[a + c]! + f * data[b + c]!
          certainty[k] = weight
        }
      }
    }
  }
  return { guide, depth, certainty }
}
export function features(p: Level, guide: Pixels['data']) {
  const { w, h, allowed } = p,
    n = w * h,
    l = new Uint8Array(n),
    gx = new Int16Array(n),
    gy = new Int16Array(n),
    detail = new Uint8Array(n)
  for (let i = 0; i < n; i++)
    l[i] = (guide[i * 4]! * 54 + guide[i * 4 + 1]! * 183 + guide[i * 4 + 2]! * 19) >>> 8
  for (let i = 0; i < n; i++) {
    const v = l[i]!,
      a = i % w && allowed[i - 1] ? l[i - 1]! : v,
      b = i % w !== w - 1 && allowed[i + 1] ? l[i + 1]! : v,
      c = allowed[i - w] ? l[i - w]! : v,
      d = allowed[i + w] ? l[i + w]! : v
    gx[i] = b - a
    gy[i] = d - c
    detail[i] = Math.abs(v * 4 - a - b - c - d) >>> 2
  }
  return { l, gx, gy, detail }
}
