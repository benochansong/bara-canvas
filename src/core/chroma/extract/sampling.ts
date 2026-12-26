import { budgets, random, type Source, type Settings, type Sample } from './settings'
type Visit = (offset: number, x: number, y: number, area: number) => void
// Disjoint pixel intervals prevent duplicate samples, even on one-pixel-wide images.
export function sampler(source: Source, o: Settings) {
  const { width, height } = source
  if (
    ![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 32768) ||
    width * height > 100000000
  )
    throw Error('size')
  const area = width * height,
    limit = budgets[o.quality],
    full = o.sampling === 'Full' || limit >= area
  const rand = random(o.seed),
    adaptive = o.sampling === 'Adaptive'
  const cells = Math.min(area, Math.floor(limit / (adaptive ? 4 : 1)))
  const cols = Math.max(1, Math.min(width, cells, Math.round(Math.sqrt((cells * width) / height))))
  const rows = Math.min(height, Math.floor(cells / cols))
  let next = 0,
    expectedY = 0
  const points = !full && o.sampling === 'Random' ? new Uint32Array(limit) : null
  if (points) {
    const picked = new Set<number>()
    for (let j = area - limit; j < area; j++) {
      const x = Math.floor(rand() * (j + 1))
      picked.add(picked.has(x) ? j : x)
    }
    let i = 0
    for (const x of picked) points[i++] = x
    points.sort()
  }
  function feed(block: Sample, visit: Visit) {
    const { data, y: start } = block,
      end = start + data.length / (4 * width)
    if (
      !Number.isInteger(end) ||
      end <= start ||
      start !== expectedY ||
      start < 0 ||
      end > height ||
      (block.coverage && block.coverage.length !== data.length / 4)
    )
      throw Error('tile')
    expectedY = end
    if (full) {
      for (let y = start; y < end; y++)
        for (let x = 0; x < width; x++) visit(((y - start) * width + x) * 4, x, y, 1)
    } else if (points) {
      while (next < points.length && points[next]! < end * width) {
        const i = points[next++]!
        visit((i - start * width) * 4, i % width, Math.floor(i / width), area / points.length)
      }
    } else {
      // Same random Y for a given cell on either side of a stripe boundary.
      for (let row = Math.floor((start * rows) / height); row < rows; row++) {
        const y0 = Math.floor((row * height) / rows),
          y1 = Math.floor(((row + 1) * height) / rows)
        if (y0 >= end) break
        const randomRow = random(o.seed + Math.imul(row + 1, 2654435761))
        for (let col = 0; col < cols; col++) {
          const x0 = Math.floor((col * width) / cols),
            x1 = Math.floor(((col + 1) * width) / cols)
          const x = x0 + Math.floor((x1 - x0) * (o.sampling === 'Uniform' ? 0.5 : randomRow()))
          const y = y0 + Math.floor((y1 - y0) * (o.sampling === 'Uniform' ? 0.5 : randomRow()))
          if (y < start || y >= end) continue
          const offset = ((y - start) * width + x) * 4
          if (adaptive && x1 > x0 + 1 && y1 > y0 + 1 && y0 >= start && y1 <= end) {
            const a = ((y0 - start) * width + x0) * 4,
              b = ((y1 - 1 - start) * width + x1 - 1) * 4
            let variation = 0
            for (let k = 0; k < 4; k++)
              variation +=
                Math.abs(data[a + k]! - data[offset + k]!) +
                Math.abs(data[b + k]! - data[offset + k]!)
            if (variation > 52) {
              const xx = Math.floor((x0 + x1) / 2),
                yy = Math.floor((y0 + y1) / 2)
              for (const [l, r] of [
                [x0, xx],
                [xx, x1],
              ] as const)
                for (const [t, b] of [
                  [y0, yy],
                  [yy, y1],
                ] as const) {
                  const u = Math.floor((l + r) / 2),
                    v = Math.floor((t + b) / 2)
                  visit(((v - start) * width + u) * 4, u, v, (r - l) * (b - t))
                }
              continue
            }
          }
          visit(offset, x, y, (x1 - x0) * (y1 - y0))
        }
      }
    }
  }
  return { full, feed, complete: () => expectedY === height }
}
