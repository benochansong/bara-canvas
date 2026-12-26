import { type Tab } from '../../../stores/workspace'
import { LayerTree } from '../../layer/tree'
import { initial } from '../../../engines/magnetic/settings'
import { sample } from '../../../engines/magnetic/source'
import { at, type Mask } from '../../../engines/selection/mask'
import { projectedMask } from '../../../engines/masks/raster'
import { selection } from '../../../engines/vector/raster'
import { world } from '../../../engines/vector/model'
import { decode, inspect } from '../../../engines/file/pipeline'
import { firstPage } from '../../../engines/file/registry'
import type { Input } from './runner'
import type { Source, Settings } from './settings'
export type Region = NonNullable<Source['region']>
const ids = new WeakMap<object, string>()
function token(v: object) {
  if (!ids.has(v)) ids.set(v, crypto.randomUUID())
  return ids.get(v)!
}
export function revision(t: Tab) {
  const d = t.doc
  return [
    t.session,
    t.stateId,
    d.revision,
    token(d.layers),
    d.chroma?.space,
    d.marquee?.revision,
    d.marquee?.active?.id,
  ].join('/')
}
export function currentInput(
  t: Tab,
  type: Source['type'],
  o: Settings,
  box?: Region,
  layerId = t.doc.activeLayerId,
  label = '',
): Input {
  const d = t.doc,
    tree = new LayerTree(d.layers),
    l = tree.get(layerId)
  const roots =
    type === 'Layers' ? tree.roots(t.selected) : type === 'Layer' || type === 'Mask' ? [l] : []
  if ((type === 'Layers' && !roots.length) || roots.some((p) => !tree.visible(p)))
    throw Error('hidden')
  const keep = new Set(roots.flatMap((p) => [...tree.ancestors(p), ...tree.branch(p)]))
  const region =
    type === 'Region' && box ? { ...box } : { x: 0, y: 0, width: d.width, height: d.height }
  const { x, y, width, height } = region
  if (
    !Object.values(region).every(Number.isInteger) ||
    width < 1 ||
    height < 1 ||
    x < 0 ||
    y < 0 ||
    x + width > d.width ||
    y + height > d.height
  )
    throw Error('region')
  let coverage: Mask | undefined
  if (type === 'Selection') {
    coverage = d.marquee?.active
    if (!coverage) throw Error('selection')
  }
  const raster = type === 'Mask' && l.pasteMask?.enabled !== false && l.pasteMask
  if (type === 'Mask') {
    if (raster) coverage = projectedMask(d, l, raster, true)
    else if (l.vectorMask?.enabled)
      coverage = selection(l.vectorMask, world(l, l.vectorMask), d, true)
    else throw Error('mask')
  }
  const layers = !roots.length
    ? d.layers
    : d.layers.map((p) => {
        const adjustment = p.type === 'adjustment'
        const visible =
          p.visible &&
          (keep.has(p) ||
            (adjustment && o.adjustments && roots.some((q) => q.parentId === p.parentId))) &&
          (!adjustment || o.adjustments)
        const separate = type === 'Mask' && p === l
        return {
          ...p,
          visible,
          ...(o.opacity ? {} : { opacity: 1, fillOpacity: 1 }),
          ...(o.effects ? {} : { effects: undefined, style: undefined, filterStack: undefined }),
          ...(!o.mask || (separate && raster) ? { pasteMask: undefined } : {}),
          ...(!o.mask || (separate && !raster) ? { vectorMask: undefined } : {}),
        }
      })
  const doc = { ...d, layers }
  const source: Source = {
    id: d.id,
    target: layerId,
    revision: revision(t),
    name:
      label.trim() ||
      roots
        .map((p) => p.name)
        .join(' + ')
        .slice(0, 128) ||
      d.name,
    region,
    width,
    height,
    type,
    profile: d.chroma?.space ?? 'srgb',
    layers: layers
      .filter((p) => p.visible)
      .map((p) => ({ name: p.name, id: p.id, revision: p.contentRevision })),
  }
  return {
    source,
    read(row, h) {
      const { data } = sample(
        doc,
        { ...initial, effects: true, source: 'mgAll' },
        { x, y: y + row, width, height: h },
        1,
      )
      const bytes = coverage ? new Uint8Array(width * h) : undefined
      if (coverage && bytes)
        for (let i = 0; i < bytes.length; i++)
          bytes[i] = at(coverage, x + (i % width), y + row + Math.floor(i / width))
      return { y: row, data, coverage: bytes }
    },
  }
}
export async function external(
  file: File,
  signal: AbortSignal,
  page = 0,
  info?: (pages: number, format: string) => void,
): Promise<Input> {
  const h = await inspect(file, signal)
  const pages = h.pages?.length ?? 1
  info?.(
    pages,
    h.format.toUpperCase() +
      ' · ' +
      h.depth +
      ' bit' +
      (h.frames ? ' · frame 1 / ' + h.frames : ''),
  )
  if (page < 0 || page >= pages) throw Error('page')
  const size = firstPage(h, page)
  if (size.width * size.height * 4 > 256 * 1024 ** 2) throw Error('size')
  const bitmap = await decode(file, h, signal, page)
  try {
    const { width, height } = bitmap
    const source: Source = {
      id: token(file),
      revision: String(file.lastModified),
      type: 'External',
      name: file.name.slice(0, 128),
      width,
      height,
      profile: h.profile ? 'Embedded · browser/codec' : 'Unspecified',
      page,
    }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = 128
    const g = canvas.getContext('2d', { willReadFrequently: true })
    if (!g) throw Error('memory')
    return {
      source,
      read(y, h) {
        g.clearRect(0, 0, width, h)
        g.drawImage(bitmap, 0, y, width, h, 0, 0, width, h)
        if (g.isContextLost?.()) throw Error('memory')
        return { y, data: g.getImageData(0, 0, width, h).data }
      },
      dispose() {
        bitmap.close()
        canvas.width = 0
      },
    }
  } catch (e) {
    bitmap.close()
    throw e
  }
}
