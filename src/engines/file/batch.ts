import type { Tab } from '../../stores/workspace'
import type { ResultFile } from '../../services/exportFiles'
import { LayerTree } from '../../core/layer/tree'
import type { Layer } from '../../core/layer/model'
import { registry, firstPage, type Options, type Header, defaults } from './registry'
import { inspect, decode, codec } from './pipeline'
import { isolate, output, rasterOutput, scopeDefaults, scaleSize, type Scope } from './output'
import { layout, size, power } from '../image/units'
import { Names, serial, stem } from './names'
import { check, MiB } from './project/limits'
import type { Size } from '../../core/types/geometry'

export const types = [
  'colorTexture',
  'uiTexture',
  'sprite',
  'appIcon',
  'background',
  'heightMap',
  'normalMap',
  'roughnessMap',
  'metallicMap',
  'alphaMask',
] as const
export type AssetType = (typeof types)[number]
export const targets = [
  'eachLayer',
  'selectedOnly',
  'visibleOnly',
  'eachGroup',
  'compositeFile',
] as const
export const naming = ['layerFile', 'documentFile', 'groupFile', 'indexFile'] as const
export type Source = { name: string; file?: File; layer?: Layer; folders?: string[]; index: number }
export type Recipe = {
  options: Options
  scope: Scope
  prefix: string
  suffix: string
  numbering: boolean
  folders: boolean
  rule: (typeof naming)[number]
  mode: 'maxSize' | 'originalSize' | 'fixedSize'
  target: Size
  asset?: AssetType
  square: boolean
  power: boolean
  intent: string
}
export function recipe(ppi = 72): Recipe {
  return {
    options: defaults('png', ppi),
    scope: { ...scopeDefaults },
    prefix: '',
    suffix: '',
    numbering: false,
    folders: true,
    rule: 'layerFile',
    mode: 'originalSize',
    target: size(1024, 1024),
    square: false,
    power: false,
    intent: 'sRGB',
  }
}
export function listLayers(
  tab: Tab,
  target: (typeof targets)[number],
  subgroups: boolean,
): Source[] {
  const { doc, selected } = tab,
    tree = new LayerTree(doc.layers)
  if (target === 'compositeFile') return [{ name: stem(doc.name), index: 1 }]
  const layers =
    target === 'selectedOnly'
      ? tree.roots(selected)
      : doc.layers.filter((l) =>
          target === 'eachGroup'
            ? l.type === 'group' && (subgroups || !l.parentId)
            : l.type !== 'group' &&
              (l.type !== 'background' || !!l.color) &&
              (target !== 'visibleOnly' || tree.visible(l)),
        )
  return layers.map((layer) => ({
    layer,
    name: layer.name,
    index: doc.layers.indexOf(layer) + 1,
    folders: tree
      .ancestors(layer)
      .reverse()
      .map((l) => l.name),
  }))
}
export function targetSize(s: Size, r: Recipe) {
  const to =
    r.mode === 'maxSize'
      ? layout(s, r.target, 'fitInside').output
      : r.mode === 'fixedSize'
        ? r.target
        : scaleSize(s, r.options.scale)
  return r.power ? size(power(to.width, 'nextPower'), power(to.height, 'nextPower')) : to
}
function folder(kind: AssetType) {
  return kind === 'sprite' ? 'sprites' : ['uiTexture', 'appIcon'].includes(kind) ? 'ui' : 'textures'
}
export type Item = ResultFile & { h: Header; asset?: ReturnType<typeof manifestItem> }
function manifestItem(r: Recipe, path: string, h: Header, source: Source) {
  const { format, alpha, quality, method, lossless, compression, matte, ppi } = r.options
  return {
    id: crypto.randomUUID(),
    name: stem(path.split('/').at(-1)!),
    path: path.slice('GameAssets/'.length),
    type: r.asset,
    width: h.width,
    height: h.height,
    format: h.format,
    alpha: h.alpha,
    colorSpaceIntent: r.intent,
    sourceLayerId: source.layer?.id ?? null,
    exportSettings: {
      format,
      alpha,
      quality,
      method,
      lossless,
      compression,
      matte,
      ppi: registry[format].density ? ppi : null,
      square: r.square,
      powerOfTwo: r.power,
      bounds: r.scope.bounds,
      clipping: r.scope.clipping,
      backdrop: r.scope.backdrop,
      padding: r.scope.padding,
    },
  }
}
export async function processFile(
  s: Source,
  tab: Tab | undefined,
  r: Recipe,
  names: Names,
  i: number,
  signal: AbortSignal,
  info: (h: Header) => void,
  progress: (fraction: number) => void,
): Promise<Item> {
  const o = r.options
  let result: { blob: Blob; h: Header }
  if (s.file) {
    const h = await inspect(s.file, signal)
    info(h)
    const b = await decode(s.file, h, signal)
    try {
      result = await rasterOutput(b, targetSize(b, r), o, h.metadata, signal, progress)
    } finally {
      b.close()
    }
  } else {
    check(tab, 'layerError')
    const doc = s.layer ? await isolate(tab.doc, [s.layer.id], r.scope, signal) : tab.doc
    result = await output(doc, o, signal, targetSize(doc, r), progress, r.square)
  }
  signal.throwIfAborted()
  const folderName = s.folders?.at(-1)
  const first =
    r.rule === 'documentFile' && tab
      ? stem(tab.doc.name) + '_'
      : r.rule === 'groupFile' && folderName
        ? folderName + '_'
        : r.rule === 'indexFile'
          ? String(s.index).padStart(3, '0') + '_'
          : ''
  const label =
    r.prefix +
    first +
    (s.file ? stem(s.name) : s.name) +
    r.suffix +
    (r.numbering ? serial(i + 1) : '')
  const path = names.next(label, o.format, [
    ...(r.asset ? ['GameAssets', folder(r.asset)] : []),
    ...(r.folders ? (s.folders ?? []) : []),
  ])
  return { ...result, name: path, asset: r.asset ? manifestItem(r, path, result.h, s) : undefined }
}
export function entries(items: Item[]) {
  const files: ResultFile[] = items.map(({ name, blob }) => ({ name, blob }))
  check(files.reduce((n, f) => n + f.blob.size, 0) <= 256 * MiB, 'tooLarge')
  const assets = items.map((v) => v.asset).filter(Boolean)
  if (assets.length)
    files.push({
      name: 'GameAssets/manifest.json',
      blob: new Blob(
        [
          JSON.stringify(
            { version: '0.1.0', format: 'org.bara-canvas.asset-proposal', assets },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    })
  return files
}
export const archive = (files: ResultFile[], signal: AbortSignal) =>
  codec<Blob>({ op: 'zip', files }, signal)
export const dimensions = (h: Header) => firstPage(h, h.pages ? h.pages.length - 1 : 0)
