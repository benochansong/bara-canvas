import type { RasterDocument } from '../../core/document/model'
import type { Layer } from '../../core/layer/model'
import { LayerTree } from '../../core/layer/tree'
import { composite } from '../render/compositor'
import { surface } from '../blend/renderer'
import { at } from '../selection/mask'
import { collect, histogram, type Histogram } from './histogram'
import { clamp } from './curves'
import type { Params } from './model'

export const sources = ['ajIn', 'ajOut', 'ajDoc', 'ajLayer', 'ajSel'] as const
export type Source = (typeof sources)[number]
// Keep the nearest independent compositing context. Pass-through ancestors
// admit earlier siblings, but their own final masks must not bias the input.
export function inputDoc(doc: RasterDocument, id: string, source: Source) {
  if (source === 'ajDoc' || source === 'ajSel') return doc
  const tree = new LayerTree(doc.layers),
    l = tree.get(id)
  if (l.type !== 'adjustment') {
    if (source !== 'ajLayer') return doc
    return {
      ...doc,
      layers: tree.branch(l).map((v) => (v === l ? { ...v, parentId: null, clip: undefined } : v)),
    }
  }
  const context = tree.ancestors(l).find((g) => g.composition !== 'passThrough' || g.clip)
  const first = l.clip ? tree.get(l.clip.base) : context
  const start = first ? doc.layers.indexOf(tree.branch(first)[0]!) : 0
  const end = doc.layers.indexOf(l) + (source === 'ajIn' ? 0 : 1)
  const rows = doc.layers.slice(start, end)
  const ids = new Set(rows.map((v) => v.id))
  return {
    ...doc,
    layers: rows.map((v): Layer => {
      const next = v.parentId && !ids.has(v.parentId) ? { ...v, parentId: null } : v
      if (v === l && source === 'ajLayer')
        return {
          ...next,
          visible: true,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          blending: undefined,
          pasteMask: undefined,
          vectorMask: undefined,
        }
      if (v.id === l.clip?.base)
        return {
          ...next,
          opacity: 1,
          fillOpacity: 1,
          blendMode: 'normal',
          blending: undefined,
          style: undefined,
        }
      return next
    }),
  }
}
function read(
  doc: RasterDocument,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  selection = false,
) {
  const g = surface(w, h)
  try {
    g.setTransform(scale, 0, 0, scale, -x, -y)
    composite(g, doc, undefined, {
      x: x / scale,
      y: y / scale,
      width: w / scale,
      height: h / scale,
    })
    const data = g.getImageData(0, 0, w, h).data
    if (g.isContextLost?.()) throw Error('canvasError')
    if (selection) {
      const m = doc.marquee?.active
      for (let i = 0; i < w * h; i++)
        data[4 * i + 3] = m
          ? (data[4 * i + 3]! *
              at(
                m,
                Math.floor((x + (i % w) + 0.5) / scale),
                Math.floor((y + Math.floor(i / w) + 0.5) / scale),
              )) /
            255
          : 0
    }
    return data
  } finally {
    g.canvas.width = 0
  }
}
export type Sample = [number, number, number]
export function sample(
  doc: RasterDocument,
  id: string,
  px: number,
  py: number,
  size: number,
): Sample | undefined {
  if (px < 0 || py < 0 || px >= doc.width || py >= doc.height) return
  const x = Math.floor(px) - Math.floor(size / 2),
    y = Math.floor(py) - Math.floor(size / 2)
  const data = read(inputDoc(doc, id, 'ajIn'), x, y, size, size, 1)
  let count = 0
  const c: Sample = [0, 0, 0]
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3]!
    count += alpha
    for (let k = 0; k < 3; k++) c[k]! += alpha * data[i + k]!
  }
  if (!count) return
  return c.map((v) => Math.round(v / count)) as Sample
}
export function pickLevel(a: Params<'levels'>, c: Sample, point: 'black' | 'gray' | 'white') {
  const goal = (c[0] + c[1] + c[2]) / 765
  if (point === 'gray' && (goal < 0.02 || goal > 0.98 || c.some((n) => n === 0 || n === 255)))
    return a
  const next = structuredClone(a)
  c.forEach((v, i) => {
    const p = next.channels[i + 1]!
    if (point === 'black') p.black = Math.min(v, p.white - 1)
    if (point === 'white') p.white = Math.max(v, p.black + 1)
    if (point === 'gray')
      p.gamma = +clamp(
        Math.log(clamp((v - p.black) / (p.white - p.black), 0.001, 0.999)) / Math.log(goal),
        0.1,
        9.99,
      ).toFixed(3)
  })
  return next
}
const cache = new WeakMap<RasterDocument, Map<string, Histogram>>()
export async function analyze(
  doc: RasterDocument,
  id: string,
  source: Source,
  exact: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const key = id + '/' + source + '/' + exact
  const hit = cache.get(doc)?.get(key)
  if (hit) return hit
  const frame = inputDoc(doc, id, source)
  const scale = exact ? 1 : Math.min(1, 512 / Math.max(doc.width, doc.height))
  const width = Math.max(1, Math.round(doc.width * scale)),
    height = Math.max(1, Math.round(doc.height * scale))
  const job = crypto.randomUUID(),
    revision = doc.revision
  const worker =
    doc.width * doc.height > 512 * 512
      ? new Worker(new URL('../../workers/adjust.worker.ts', import.meta.url), { type: 'module' })
      : undefined
  let result = histogram()
  try {
    for (let y = 0; y < height; y += 512)
      for (let x = 0; x < width; x += 512) {
        signal.throwIfAborted()
        const w = Math.min(512, width - x),
          h = Math.min(512, height - y)
        const bytes = read(frame, x, y, w, h, scale, source === 'ajSel')
        if (!worker) {
          collect(result, bytes)
          continue
        }
        const last = x + w === width && y + h === height
        await new Promise<void>((resolve, reject) => {
          const abort = () => reject(signal.reason)
          signal.addEventListener('abort', abort, { once: true })
          worker.onerror = worker.onmessageerror = () => reject(Error('workerError'))
          worker.onmessage = ({ data }) => {
            signal.removeEventListener('abort', abort)
            if (signal.aborted || data.id !== job || data.revision !== revision) {
              reject(Error('stale'))
              return
            }
            if (last) result = data.result
            resolve()
          }
          worker.postMessage({ id: job, revision, bytes, last }, [bytes.buffer])
        })
      }
    signal.throwIfAborted()
    const map = cache.get(doc) ?? new Map<string, Histogram>()
    if (map.size >= 12) map.delete(map.keys().next().value!)
    map.set(key, result)
    cache.set(doc, map)
    return result
  } finally {
    worker?.terminate()
  }
}
