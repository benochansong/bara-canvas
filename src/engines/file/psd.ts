import {
  initializeCanvas,
  readPsd,
  writePsd,
  type Psd,
  type Layer as PsdLayer,
  type PixelData,
  type BlendMode,
} from 'ag-psd'
import { modes } from '../../core/layer/blend'
import { layerDefaults, labels, type Layer } from '../../core/layer/model'
import { LayerTree, MAX_DEPTH } from '../../core/layer/tree'
import { check, MiB } from './project/limits'
import { header, mime } from './registry'
import { Binary, valid } from './binary'
import { psdHeader } from './detection'

initializeCanvas(
  () => {
    throw Error('canvasError')
  },
  (w, h) => new ImageData(w, h),
)
const toMode = (mode: Layer['blendMode']) =>
  mode.replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase()) as BlendMode
const readOptions = {
  skipThumbnail: true,
  skipLinkedFilesData: true,
  useImageData: true,
  totalMemoryLimit: 256 * MiB,
  imageResourcesWhitelist: ['resolutionInfo'] as ['resolutionInfo'],
}
function pixels(v: PixelData) {
  header('psd', v.width, v.height)
  valid(v.data.BYTES_PER_ELEMENT === 1 && v.data.length === v.width * v.height * 4)
  return new ImageData(new Uint8ClampedArray(v.data), v.width, v.height)
}
export type PsdData = {
  layers: Layer[]
  buffers: Record<string, ImageData>
  composite?: ImageData
  warnings: string[]
  groups: number
  ppi?: number
}
export function decodePsd(bytes: Uint8Array<ArrayBuffer>): PsdData {
  const h = psdHeader(new Binary(bytes, false))
  const d = readPsd(bytes, { ...readOptions, skipCompositeImageData: !!h.metadata.composite })
  const warnings = new Set<string>()
  const layers: Layer[] = [],
    buffers: Record<string, ImageData> = {}
  let groups = 0,
    total = h.width * h.height * 4
  function visit(list: PsdLayer[], parentId: string | null, level: number) {
    check(level <= MAX_DEPTH, 'tooLarge')
    for (const p of list) {
      const group = !!p.children,
        data = group ? undefined : p.imageData
      const name = (p.name?.trim() || 'Layer').slice(0, 255)
      for (const key of [
        'text',
        'adjustment',
        'placedLayer',
        'vectorMask',
        'vectorFill',
        'mask',
        'realMask',
        'effects',
        'clipping',
        'artboard',
        'filterEffectsMasks',
      ] as const)
        if (key in p && p[key as keyof PsdLayer]) warnings.add(key)
      if (p.blendingRanges) {
        const br = p.blendingRanges
        if (
          [
            br.compositeGrayBlendSource,
            br.compositeGraphBlendDestinationRange,
            ...br.ranges.flatMap((r) => [r.sourceRange, r.destRange]),
          ].some((v) => v.join() !== '0,0,255,255')
        )
          warnings.add('blendingRanges')
      }
      if (p.fillOpacity !== undefined && p.fillOpacity !== 1) warnings.add('fillOpacity')
      if (p.blendMode === 'dissolve') warnings.add('dissolve')
      if (!group && !data) warnings.add('noPixels')
      const mode = modes.find((m) => toMode(m) === (p.blendMode ?? 'normal'))
      if (!mode) warnings.add(p.blendMode ?? 'blend')
      const base = {
        ...layerDefaults(name, data?.width ?? h.width, data?.height ?? h.height),
        visible: !p.hidden,
        opacity: p.opacity ?? 1,
        parentId,
        blendMode: mode ?? ('normal' as const),
        label: labels.find((c) => c === p.layerColor) ?? ('none' as const),
        locked: !!p.protected?.all,
        positionLock: !!p.protected?.position,
        alphaLock: !!(p.protected?.transparency || p.transparencyProtected),
        pixelLock: !!p.protected?.composite,
      }
      if (p.children) {
        groups++
        visit(p.children, base.id, level + 1)
        layers.push({ ...base, type: 'group', resourceId: null })
      } else {
        check(Math.abs(p.left ?? 0) < 1e8 && Math.abs(p.top ?? 0) < 1e8, 'invalidSize')
        if (data) {
          total += data.width * data.height * 4
          check(total <= 192 * MiB, 'tooLarge')
          buffers[base.id] = pixels(data)
        }
        layers.push({ ...base, type: 'raster', x: p.left ?? 0, y: p.top ?? 0, resourceId: null })
      }
    }
  }
  visit(d.children ?? [], null, 0)
  if (Object.keys(buffers).length > 64) warnings.add('limit64')
  const r = d.imageResources?.resolutionInfo
  return {
    layers,
    buffers,
    composite: d.imageData ? pixels(d.imageData) : undefined,
    groups,
    warnings: [...warnings],
    ppi: r?.horizontalResolution,
  }
}
export type WritePsd = {
  layers: Layer[]
  buffers: Record<string, ImageData>
  composite: ImageData
  ppi: number
}
export function encodePsd(job: WritePsd) {
  const tree = new LayerTree(job.layers),
    { width, height } = job.composite
  const build = (id: string | null): PsdLayer[] =>
    tree.list(id).map((l) => ({
      name: l.name,
      opacity: l.opacity,
      hidden: !l.visible,
      blendMode: toMode(l.blendMode),
      layerColor: l.label,
      protected: {
        all: l.locked,
        position: l.positionLock,
        composite: l.pixelLock,
        transparency: l.alphaLock,
      },
      ...(l.type === 'group'
        ? { children: build(l.id) }
        : { left: l.x, top: l.y, imageData: job.buffers[l.id] }),
    }))
  const d: Psd = {
    width,
    height,
    children: build(null),
    imageData: job.composite,
    imageResources: {
      resolutionInfo: {
        horizontalResolution: job.ppi,
        verticalResolution: job.ppi,
        horizontalResolutionUnit: 'PPI',
        verticalResolutionUnit: 'PPI',
        widthUnit: 'Inches',
        heightUnit: 'Inches',
      },
    },
  }
  const bytes = writePsd(d, { noBackground: true, trimImageData: false })
  return new Blob([bytes], { type: mime('psd') })
}
