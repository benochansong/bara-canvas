import type { Input } from '../extract/runner'
import type { Roi, ScopeSource, Options } from './model'
import { entire } from './model'
import type { Tile } from './engine'
export type Frame = { data: Uint8ClampedArray; width: number; height: number }
export function frameInput(
  f: Frame,
  name: string,
  revision = crypto.randomUUID() as string,
): Input {
  return {
    source: { id: name, name, type: 'External', width: f.width, height: f.height, revision },
    read(y, h) {
      return { y, data: f.data.slice(y * f.width * 4, (y + h) * f.width * 4) }
    },
  }
}
export function identify(i: Input, pipelineStage: string, region: Roi = entire): ScopeSource {
  const s = i.source
  return {
    name: s.name,
    id: s.id,
    sourceRevision: s.revision,
    documentId: s.type === 'External' ? undefined : s.id,
    layerId: s.target,
    sourceType: s.type,
    pipelineStage,
    width: s.width,
    height: s.height,
    region,
    colorSpace: 'sRGB',
    transferFunction: 'sRGB',
    signalRange: 'Full',
    bitDepth: 8,
    alphaMode: 'Straight',
    profile: s.profile,
  }
}
export function sizes(source: ScopeSource, q: Options['quality']) {
  const w = source.width,
    h = source.height,
    budget = { Full: Infinity, High: 512000, Balanced: 100000, Draft: 18000 }[q]
  if (w * h > 12000 * 8000 || w <= 0 || h <= 0 || !Number.isSafeInteger(w * h)) throw Error('size')
  const ratio = Math.max(1, Math.sqrt((w * h) / budget))
  return {
    width: Math.max(1, Math.round(w / ratio)),
    height: source.region.shape === 'Profile' ? h : Math.max(1, Math.round(h / ratio)),
  }
}
export function index(i: number, n: number, m: number) {
  return Math.floor(((i + 0.5) * m) / n)
}
export function sampleRows(input: Input, y: number, width: number, height: number): Tile {
  const { width: w, height: h } = input.source
  const rows = Math.min(
    height - y,
    Math.max(1, Math.floor((Math.min(128, 1048576 / w) * height) / h)),
  )
  const start = index(y, height, h),
    end = index(y + rows - 1, height, h)
  const tile = input.read(start, end - start + 1)
  if (w === width && h === height) return tile
  const data = new Uint8ClampedArray(rows * width * 4),
    coverage = tile.coverage ? new Uint8Array(rows * width) : undefined
  const src = new Uint32Array(tile.data.buffer, tile.data.byteOffset, tile.data.length / 4),
    dest = new Uint32Array(data.buffer)
  for (let j = 0, k = 0; j < rows; j++) {
    const base = (index(j + y, height, h) - start) * w
    for (let x = 0; x < width; x++, k++) {
      const i = base + index(x, width, w)
      dest[k] = src[i]!
      if (coverage) coverage[k] = tile.coverage![i]!
    }
  }
  return { data, y, coverage }
}
