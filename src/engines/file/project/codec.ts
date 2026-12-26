import { writer } from '../../selection/persistence'
import { packInstance, entry, uniqueAssets } from '../../smart/model'
import { layerRegistry } from '../../../core/layer/registry'
import type { RasterDocument } from '../../../core/document/model'
import type { View } from '../../render/coordinates'
import { APP_NAME, MAGIC, assetPath, check, MAX_ARCHIVE, type Entries } from './limits'
import { requiredFeatures } from './migration'
import { checksums, json, validate } from './validation'
import { directory, pack, unpack } from './compression'

export interface Snapshot {
  doc: RasterDocument
  view: View
  appVersion: string
  assets: Record<string, Blob>
  preview: Blob
}
export async function encode(snapshot: Snapshot) {
  const { doc, view, appVersion, assets, preview } = snapshot
  const { layers, ...persisted } = doc
  const data = { ...persisted, dirty: undefined }
  const features = requiredFeatures(
    layers,
    true,
    !!doc.comps?.length,
    !!doc.links ||
      doc.comps?.some((c) => c.capture.links !== undefined || c.capture.clipping !== undefined),
    doc.comps,
    !!doc.globalLight,
    !!doc.precision,
    !!doc.marquee,
    !!doc.marquee?.paths,
    doc.marquee?.paths?.some((p) => !!p.magnetic),
    !!doc.marquee?.recipe || doc.marquee?.saved.some((s) => !!s.recipe),
    doc.marquee?.recipe?.kind === 'range' ||
      doc.marquee?.saved.some((s) => s.recipe?.kind === 'range'),
    doc.marquee?.recipe?.kind === 'quick' ||
      doc.marquee?.saved.some((s) => s.recipe?.kind === 'quick'),
    !!doc.marquee?.modification,
    !!doc.marquee?.alphaSource || doc.marquee?.saved.some((s) => !!s.alphaSource),
    !!doc.marquee?.previousAlphaSource,
    !!doc.vectors,
    !!doc.channels,
    !!doc.chroma,
    !!doc.harmony,
    !!doc.palettes,
    !!doc.gradients,
    !!doc.themeBook,
  )
  const binary: Entries = {},
    persist = writer(binary)
  const files: Entries = {
    'manifest.json': json({
      format: MAGIC,
      formatVersion: data.formatVersion,
      applicationName: APP_NAME,
      applicationVersion: appVersion,
      projectId: data.projectId,
      projectName: data.name,
      createdAt: data.createdAt,
      modifiedAt: data.modifiedAt,
      requiredFeatures: features,
      optionalFeatures: ['workspace'],
      assetCount: Object.keys(assets).length,
      documentEntry: 'document.json',
      previewEntry: 'preview.png',
    }),
    'document.json': persist(data),
    'layers.json': persist(
      layers.map((layer, order) => {
        const data = {
          ...layerRegistry[layer.type].serialize(layer, order),
          smart: layer.smart ? packInstance(layer.smart) : undefined,
        }
        return features.includes('advancedLayerV1')
          ? data
          : {
              ...data,
              schemaVersion: undefined,
              fillOpacity: undefined,
              effects: undefined,
              transformLock: undefined,
              effectLock: undefined,
            }
      }),
    ),
    'workspace.json': json(view),
    'preview.png': new Uint8Array(await preview.arrayBuffer()),
  }
  Object.assign(files, binary)
  let size = Object.values(binary).reduce((n, t) => n + t.length, 0)
  for (const a of uniqueAssets(layers)) {
    size += a.content.size + (a.source?.size ?? 0)
    check(size <= MAX_ARCHIVE, 'tooLarge')
    files[entry(a.id)] = new Uint8Array(await a.content.arrayBuffer())
    if (a.source) files[entry(a.id, true)] = new Uint8Array(await a.source.arrayBuffer())
  }
  for (const [id, blob] of Object.entries(assets)) {
    size += blob.size
    check(size <= MAX_ARCHIVE, 'tooLarge')
    files[assetPath(id)] = new Uint8Array(await blob.arrayBuffer())
  }
  files['checksums.json'] = json(await checksums(files))
  await validate(files, 8192)
  const zip = pack(files)
  directory(zip.buffer as ArrayBuffer)
  return new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' })
}
export async function decode(file: Blob, limit: number) {
  check(file.size <= MAX_ARCHIVE, 'tooLarge')
  const files = await unpack(await file.arrayBuffer())
  const { data, layers, view, assets, preview, repairs } = await validate(files, limit, true)
  const raster: Record<string, Blob> = {}
  for (const id of assets) raster[id] = new Blob([files[assetPath(id)]!], { type: 'image/png' })
  const clean = layers.map(({ order, ...layer }, index) => {
    check(order === index)
    return layerRegistry[layer.type].deserialize(layer)
  })
  const doc: RasterDocument = { ...data, layers: clean, dirty: repairs > 0 }
  return {
    doc,
    view,
    repairs,
    assets: raster,
    dimensions: preview,
    preview: new Blob([files['preview.png']!], { type: 'image/png' }),
  }
}
export type Decoded = Awaited<ReturnType<typeof decode>>
export type Job = { op: 'encode'; snapshot: Snapshot } | { op: 'decode'; file: Blob; limit: number }
