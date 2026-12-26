import { bookSchema as themes } from '../../../core/chroma/theme/graph'
import { projectSchema } from '../../../core/chroma/palette/model'
import { harmonySchema } from '../../../core/chroma/harmony/model'
import { profileSchema } from '../../../core/chroma/profile'
import { stack as exposureSchema } from '../../luma/exposure'
import { schema as compositeSchema } from '../../composite/model'
import { checkGraph } from '../../luma/dependencies'
import { channelSchema } from '../../channels/model'
import {
  schema as gradientDefinition,
  book as gradientBook,
} from '../../../core/chroma/gradient/model'
import { stackSchema as filterStackSchema, recover } from '../../filters/model'
import { vectorSchema, vectorsSchema, validateVectors } from '../../vector/model'
import { layerSettings } from '../../local/model'
import { schema as adjustmentSchema } from '../../adjust/model'
import { retouchLayer } from '../../retouch/model'
import { projectTables } from '../../../core/chroma/lut/project'
import { reader, selectionSchema } from '../../selection/persistence'
import { precisionSchema } from '../../precision/model'
import { migrateMask } from '../../masks/raster'
import { maskSchema } from '../../clipboard/mask'
import { entry, wireSmart, type Smart, type Asset } from '../../smart/model'
import { directory } from './compression'
import { styleSchema, lightSchema } from '../../styles/model'
import { blendingSchema, active } from '../../blend/settings'
import { clipSchema } from '../../../core/layer/clipping'
import { linksSchema, linkIndex } from '../../../core/layer/links'
import { layerRegistry } from '../../../core/layer/registry'
import { stackSchema, effectTypes } from '../../../core/layer/effects'
import { compSchema } from '../../../core/layer/comps'
import { Dependencies } from '../../../core/layer/dependencies'
import { matrix, normalized } from '../../transform/matrix'
import { labels } from '../../../core/layer/model'
import { LayerTree } from '../../../core/layer/tree'
import { isIdentity } from '../../../core/layer/blend'
import { z } from 'zod'
import { FORMAT, MAX_SIDE } from '../../../core/document/model'
import { MAX_ZOOM, MIN_ZOOM } from '../../render/coordinates'
import { APP_NAME, assetPath, check, MAX_DECODED, MAX_LAYERS, type Entries } from './limits'
import { modes } from '../../../core/layer/blend'
import { checkVersion, requiredFeatures, restoreGroups } from './migration'

const id = z.uuid()
const name = z
  .string()
  .min(1)
  .max(255)
  .refine((v) => !!v.trim())
const time = z.int().min(0).max(8640000000000000)
const side = z.int().min(1).max(MAX_SIDE)
const color = z
  .string()
  .regex(/^#[\da-fA-F]{6}$/)
  .nullable()
const metadata = z.record(
  z
    .string()
    .max(100)
    .regex(/^[a-zA-Z0-9_.-]+$/),
  z.string().max(4096),
)
const header = z.object({
  format: z.string(),
  formatVersion: z.string(),
  requiredFeatures: z.array(z.string()).max(64),
})
const manifestSchema = header
  .extend({
    applicationName: z.literal(APP_NAME),
    applicationVersion: z.string().max(64),
    projectId: id,
    projectName: name,
    createdAt: time,
    modifiedAt: time,
    optionalFeatures: z.array(z.string()).max(64),
    assetCount: z.int().min(0).max(64),
    documentEntry: z.literal('document.json'),
    previewEntry: z.literal('preview.png'),
  })
  .strict()
const documentSchema = z.strictObject({
  id,
  projectId: id,
  name,
  width: side,
  height: side,
  resolution: z.number().positive().max(100000).default(72),
  resolutionUnit: z.literal('ppi').default('ppi'),
  colorMode: z.literal('RGB'),
  bitDepth: z.literal(8),
  background: z.enum(['transparent', 'white', 'black', 'customColor']),
  backgroundColor: color,
  activeLayerId: id,
  links: linksSchema.optional(),
  comps: z.array(compSchema).min(1).max(100).optional(),
  globalLight: lightSchema.optional(),
  chroma: profileSchema.optional(),
  harmony: harmonySchema.optional(),
  themeBook: themes.optional(),
  gradients: gradientBook.optional(),
  palettes: projectSchema.optional(),
  channels: channelSchema.optional(),
  vectors: vectorsSchema.optional(),
  precision: precisionSchema.optional(),
  marquee: selectionSchema.optional(),
  activeComp: id.optional(),
  createdAt: time,
  modifiedAt: time,
  lastSavedAt: time.nullable(),
  revision: z.int().positive(),
  savedRevision: z.int().positive().nullable(),
  formatVersion: z.literal(FORMAT),
  metadata,
})
const pan = z.number().min(-1e9).max(1e9)
const workspaceSchema = z.strictObject({
  zoom: z.number().min(MIN_ZOOM).max(MAX_ZOOM),
  pan: z.strictObject({ x: pan, y: pan }),
  autoFit: z.boolean(),
})
const base = {
  schemaVersion: z.literal(1).default(1),
  fillOpacity: z.number().min(0).max(1).default(1),
  transformLock: z.boolean().default(false),
  effectLock: z.boolean().default(false),
  composition: z.enum(['isolated', 'passThrough']).optional(),
  style: styleSchema.optional(),
  effects: stackSchema.optional(),
  vectorMask: vectorSchema.optional(),
  pasteMask: maskSchema.optional(),
  exposureBlend: exposureSchema.optional(),
  compositeSession: compositeSchema.optional(),
  gradientFill: gradientDefinition.optional(),
  filterStack: filterStackSchema.optional(),
  localFilter: layerSettings.optional(),
  retouch: retouchLayer.optional(),
  clip: clipSchema.optional(),
  id,
  name,
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
  locked: z.boolean(),
  parentId: id.nullable().default(null),
  label: z.enum(labels).default('none'),
  positionLock: z.boolean().default(false),
  pixelLock: z.boolean().default(false),
  alphaLock: z.boolean().default(false),
  createdAt: time.default(0),
  modifiedAt: time.default(0),
  contentRevision: z.int().nonnegative().default(0),
  thumbnailRevision: z.int().nonnegative().default(0),
  blendMode: z.enum(modes),
  blending: blendingSchema.optional(),
  x: pan,
  y: pan,
  width: side,
  height: side,
  metadata,
  order: z.int().nonnegative(),
  projection: z.tuple([pan, pan]).optional(),
  pivot: z.strictObject({ x: pan, y: pan }).optional(),
  interpolation: z.enum(['automatic', 'nearest', 'bilinear', 'highQuality']).optional(),
  transformVersion: z.literal(1).optional(),
  transformRevision: z.int().nonnegative().optional(),
  transform: z.tuple([pan, pan, pan, pan, pan, pan]),
}
const layersSchema = (smart: z.ZodType<Smart>) =>
  z
    .array(
      z.discriminatedUnion('type', [
        z.strictObject({
          ...base,
          type: z.literal('group'),
          resourceId: z.null(),
        }),
        z.strictObject({
          ...base,
          type: z.literal('adjustment'),
          resourceId: z.null(),
          adjustment: adjustmentSchema,
          parameterVersion: z.literal(1),
          processingVersion: z.literal(1),
        }),
        z.strictObject({ ...base, type: z.literal('raster'), resourceId: id.nullable() }),
        z.strictObject({
          ...base,
          type: z.literal('image'),
          resourceId: id,
          smart: smart.optional(),
        }),
        z.strictObject({ ...base, type: z.literal('background'), color, resourceId: z.null() }),
      ]),
    )
    .min(1)
    .max(MAX_LAYERS)

export function json(data: unknown) {
  return new TextEncoder().encode(JSON.stringify(data))
}
function read(files: Entries, key: string): unknown {
  check(files[key])
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(files[key]))
}
export async function checksums(files: Entries) {
  const result: Record<string, string> = {}
  for (const [key, bytes] of Object.entries(files)) {
    if (key === 'checksums.json') continue
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    result[key] = Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('')
  }
  return result
}
function png(bytes: Uint8Array<ArrayBuffer> | undefined, limit: number) {
  check(bytes && bytes.length > 32)
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  check(
    v.getUint32(0) === 0x89504e47 &&
      v.getUint32(4) === 0x0d0a1a0a &&
      v.getUint32(8) === 13 &&
      v.getUint32(12) === 0x49484452,
  )
  const width = v.getUint32(16),
    height = v.getUint32(20)
  check(width && height && width <= limit && height <= limit, 'tooLarge')
  check(v.getUint8(24) === 8 && [2, 6].includes(v.getUint8(25)))
  return { width, height }
}
export async function validate(files: Entries, limit: number, opening = false) {
  const raw = read(files, 'manifest.json')
  checkVersion(header.parse(raw))
  const manifest = manifestSchema.parse(raw)
  const plain = read(files, 'document.json'),
    records = read(files, 'layers.json')
  const { hydrate, masks } = reader(files)
  hydrate(plain, records)
  const tableCount = projectTables(files).restore(records)
  let paletteRepair = 0
  if (
    opening &&
    plain &&
    typeof plain === 'object' &&
    'palettes' in plain &&
    !projectSchema.safeParse(plain.palettes).success
  ) {
    Reflect.deleteProperty(plain, 'palettes')
    paletteRepair = 1
  }
  const data = documentSchema.parse(plain)
  if (data.channels)
    for (const a of data.channels.items)
      check(a.pixels.width === data.width && a.pixels.height === data.height)
  if (data.marquee)
    for (const m of [
      data.marquee.active,
      data.marquee.previous,
      ...data.marquee.saved.map((v) => v.mask),
    ])
      if (m) check(m.width === data.width && m.height === data.height)
  check([...masks.values()].reduce((n, m) => n + m.bytes, 0) <= 192 * 1024 ** 2, 'tooLarge')
  if (Array.isArray(records))
    for (const l of records) {
      check(
        l &&
          Object.hasOwn(layerRegistry, l.type) &&
          (l.type !== 'adjustment' ||
            (l.processingVersion === 1 &&
              l.parameterVersion === 1 &&
              adjustmentSchema.safeParse(l.adjustment).success)) &&
          (!('schemaVersion' in l) || l.schemaVersion === 1),
        'unsupportedFeature',
      )
      if (Array.isArray(l.effects))
        for (const e of l.effects)
          check(e && effectTypes.includes(e.type) && e.version === 1, 'unsupportedFeature')
    }
  const smartFiles = new Set<string>(),
    catalog = new Map<string, Asset>()
  const smart = wireSmart.transform((s): Smart => {
    const meta = s.asset,
      key = meta.id,
      existing = catalog.get(key)
    check(!meta.children.includes(key) && (!meta.children.length || meta.depth > 1), 'smartCycle')
    if (existing) {
      check(
        JSON.stringify({ ...existing, content: undefined, source: undefined }) ===
          JSON.stringify(meta),
      )
      return { ...s, asset: existing }
    }
    const bytes = files[entry(key)],
      source = files[entry(key, true)]
    check(
      bytes &&
        bytes.length > 0 &&
        !!source === meta.original &&
        (!source || source.length === meta.bytes),
    )
    check(catalog.size < 64, 'tooLarge')
    directory(bytes.slice().buffer)
    smartFiles.add(entry(key))
    if (source) smartFiles.add(entry(key, true))
    const asset = {
      ...meta,
      content: new Blob([bytes]),
      source: source ? new Blob([source]) : undefined,
    }
    catalog.set(key, asset)
    return { ...s, asset }
  })
  if (opening && Array.isArray(records))
    for (const l of records) if (l?.filterStack) l.filterStack = recover(l.filterStack)
  const layers = layersSchema(smart).parse(records)
  const hierarchy = manifest.requiredFeatures.includes('layerTree')
  const repairs = opening
    ? paletteRepair + restoreGroups(layers, manifest.requiredFeatures, data.comps ?? [])
    : 0
  const tree = new LayerTree(layers)
  new Dependencies(tree, data.links)
  const comps = data.comps ?? []
  check(
    new Set(comps.map((c) => c.id)).size === comps.length &&
      (!data.activeComp || comps.some((c) => c.id === data.activeComp)),
  )
  for (const c of comps) {
    check(Object.values(c.capture).some(Boolean) && Object.keys(c.states).length <= MAX_LAYERS)
    check(!!c.links === !!c.capture.links)
    for (const id of linkIndex(c.links).keys()) check(!!c.states[id])
    for (const [id, s] of Object.entries(c.states)) {
      check(
        (s.clip !== undefined) === !!c.capture.clipping &&
          (!s.clip ||
            (c.states[s.clip.base] && s.clip.base !== id && !c.states[s.clip.base]?.clip)),
      )
      const l = tree.byId.get(id)
      check(
        (s.visible !== undefined) === c.capture.visibility &&
          (!s.style || c.capture.effects) &&
          !!s.effects === c.capture.effects &&
          !!s.appearance === c.capture.appearance &&
          !!s.position === (c.capture.position && s.type !== 'group'),
      )
      if (s.appearance?.composition === 'passThrough')
        check(
          s.appearance.blendMode === 'normal' && !active(s.appearance.blending),
          'unsupportedFeature',
        )
      check(!s.appearance?.composition || s.type === 'group')
      if (l && s.type === l.type && s.position)
        normalized(matrix({ ...l, projection: undefined, ...s.position }), l)
    }
  }
  for (const l of layers) {
    if (l.gradientFill) check(l.type === 'raster' && !!l.resourceId && !l.retouch && !l.localFilter)
    if (l.localFilter) check(l.type === 'raster' && !l.resourceId && !l.retouch)
    if (l.retouch)
      check(
        l.type === 'raster' &&
          !l.resourceId &&
          (!l.retouch.gray || l.retouch.settings.tool !== 'rtSponge'),
      )
    layerRegistry[l.type].validate(l)
  }
  validateVectors(layers, data.vectors)
  checkGraph(layers)
  for (const l of layers) if (l.exposureBlend) check(l.type === 'group')
  for (const l of layers) if (l.compositeSession) check(l.type === 'group' && !l.exposureBlend)
  check(
    requiredFeatures(
      layers,
      hierarchy,
      !!comps.length,
      !!data.links ||
        comps.some((c) => c.capture.links !== undefined || c.capture.clipping !== undefined),
      comps,
      !!data.globalLight,
      !!data.precision,
      !!data.marquee,
      !!data.marquee?.paths,
      data.marquee?.paths?.some((p) => !!p.magnetic),
      !!data.marquee?.recipe || data.marquee?.saved.some((s) => !!s.recipe),
      data.marquee?.recipe?.kind === 'range' ||
        data.marquee?.saved.some((s) => s.recipe?.kind === 'range'),
      data.marquee?.recipe?.kind === 'quick' ||
        data.marquee?.saved.some((s) => s.recipe?.kind === 'quick'),
      !!data.marquee?.modification,
      !!data.marquee?.alphaSource || data.marquee?.saved.some((s) => !!s.alphaSource),
      !!data.marquee?.previousAlphaSource,
      !!data.vectors,
      !!data.channels,
      !!data.chroma,
      !!data.harmony,
      !!data.palettes,
      !!data.gradients,
      !!data.themeBook,
    ).every((feature) => manifest.requiredFeatures.includes(feature)),
  )
  const view = workspaceSchema.parse(read(files, 'workspace.json'))
  check(
    data.projectId === manifest.projectId &&
      data.name === manifest.projectName &&
      data.createdAt === manifest.createdAt &&
      data.modifiedAt === manifest.modifiedAt,
  )
  check(data.width <= limit && data.height <= limit, 'tooLarge')
  check(data.savedRevision === null || data.savedRevision <= data.revision)
  if (!hierarchy)
    check(layers[0]?.type === 'background' && layers[0].color === data.backgroundColor)
  check((data.background === 'transparent') === (data.backgroundColor === null))
  if (data.background === 'white') check(data.backgroundColor?.toLowerCase() === '#ffffff')
  if (data.background === 'black') check(data.backgroundColor === '#000000')
  const layerIds = new Set<string>(),
    assets = new Set<string>()
  let decoded = 0
  for (const [index, layer] of layers.entries()) {
    check(layer.order === index && !layerIds.has(layer.id))
    layerIds.add(layer.id)
    if (!hierarchy)
      check(
        layer.parentId === null &&
          (layer.type === 'image' || (layer.type === 'background' && index === 0)),
      )
    normalized(matrix(layer), layer)
    if (layer.projection) check(layer.transformVersion === 1 && layer.type !== 'group')
    if (layer.type === 'group') check(isIdentity(layer.transform) && layer.x === 0 && layer.y === 0)
    if ((layer.type === 'background' && !layer.transformVersion) || layer.type === 'group')
      check(layer.width === data.width && layer.height === data.height)
    if (layer.resourceId) {
      const { width, height } = png(files[assetPath(layer.resourceId)], limit)
      check(layer.width === width && layer.height === height)
      if (!assets.has(layer.resourceId)) decoded += width * height * 4
      assets.add(layer.resourceId)
    }
  }
  check(decoded <= MAX_DECODED, 'tooLarge')
  check(
    layerIds.has(data.activeLayerId) &&
      assets.size === manifest.assetCount &&
      Object.keys(files).length === 6 + assets.size + smartFiles.size + masks.size + tableCount,
  )
  const preview = png(files['preview.png'], 512)
  const scale = Math.min(1, 512 / data.width, 512 / data.height)
  check(
    preview.width === Math.max(1, Math.round(data.width * scale)) &&
      preview.height === Math.max(1, Math.round(data.height * scale)),
  )
  const hashes = z
    .record(z.string(), z.string().regex(/^[0-9a-f]{64}$/))
    .parse(read(files, 'checksums.json'))
  const actual = await checksums(files)
  check(
    Object.keys(hashes).length === Object.keys(actual).length &&
      Object.entries(actual).every(([path, value]) => hashes[path] === value),
    'integrityError',
  )
  // Validate the original feature list before adding defaults to legacy group masks.
  for (const layer of layers) if (layer.pasteMask) layer.pasteMask = migrateMask(layer.pasteMask)
  return { data, layers, view, repairs, assets: [...assets], preview }
}
