import { MAX_SIDE } from '../../core/document/model'
import type { Size } from '../../core/types/geometry'
import type { Filter } from '../image/filters'
import { check } from './project/limits'
export const sideLimit = () =>
  ((globalThis.navigator as Navigator & { deviceMemory?: number })?.deviceMemory ?? 8) <= 2
    ? 4096
    : MAX_SIDE

export type Support =
  | 'supported'
  | 'partial'
  | 'importOnly'
  | 'exportOnly'
  | 'browserDependent'
  | 'unavailable'
  | 'experimental'
type Codec = 'browser' | 'rgba' | 'project' | 'psd' | 'svg' | 'ico' | 'wasm' | 'gif'
function entry(
  name: string,
  ext: string,
  mime: string,
  signature: string,
  decoder: Codec,
  encoder: Codec | null,
  status: Support,
  alpha: boolean,
  compression: string,
  density = false,
  profile = false,
  metadata = false,
  maximum = MAX_SIDE,
  depth = '8',
) {
  return {
    name,
    extensions: ext.split(' '),
    mime,
    signature,
    importable: true,
    exportable: encoder !== null,
    decoder,
    encoder,
    status,
    alpha,
    compression,
    density,
    profile,
    metadata,
    maximum,
    depth,
    layers: decoder === 'psd' || decoder === 'project',
    animation: false,
  }
}
export const registry = {
  bcanvas: entry(
    'BARA CANVAS',
    'bcanvas',
    'application/octet-stream',
    'ZIP + org.bara-canvas.project',
    'project',
    'project',
    'supported',
    true,
    'ZIP',
    true,
    false,
    true,
  ),
  png: entry(
    'PNG',
    'png',
    'image/png',
    '89 PNG',
    'browser',
    'browser',
    'supported',
    true,
    'Deflate',
    true,
    true,
    true,
    8192,
    '1–16 → 8',
  ),
  jpeg: entry(
    'JPEG',
    'jpg jpeg jpe',
    'image/jpeg',
    'FFD8',
    'browser',
    'browser',
    'supported',
    false,
    'DCT',
    true,
    true,
    true,
  ),
  webp: entry(
    'WebP',
    'webp',
    'image/webp',
    'RIFF WEBP',
    'browser',
    'wasm',
    'browserDependent',
    true,
    'VP8 / VP8L',
    false,
    true,
  ),
  bmp: entry('BMP', 'bmp', 'image/bmp', 'BM', 'rgba', 'rgba', 'partial', false, 'RGB24', true),
  tiff: entry(
    'TIFF',
    'tif tiff',
    'image/tiff',
    'II* / MM*',
    'rgba',
    'rgba',
    'partial',
    true,
    'Raw / Deflate',
    true,
    true,
    false,
    4096,
  ),
  gif: entry(
    'GIF',
    'gif',
    'image/gif',
    'GIF87a / 89a',
    'browser',
    'gif',
    'partial',
    true,
    'LZW',
    false,
    false,
    false,
    4096,
  ),
  avif: entry(
    'AVIF',
    'avif',
    'image/avif',
    'ftyp avif',
    'browser',
    'wasm',
    'browserDependent',
    true,
    'AV1',
    false,
    true,
    false,
    4096,
    '8–12 → 8',
  ),
  svg: entry('SVG', 'svg', 'image/svg+xml', '<svg>', 'svg', null, 'importOnly', true, '—'),
  ico: entry(
    'ICO',
    'ico',
    'image/x-icon',
    '00000100',
    'ico',
    'ico',
    'partial',
    true,
    'PNG',
    false,
    false,
    false,
    256,
  ),
  tga: entry(
    'TGA',
    'tga',
    'image/x-tga',
    'True Color 2/10',
    'rgba',
    'rgba',
    'partial',
    true,
    'Raw / RLE',
    false,
    false,
    false,
    4096,
  ),
  psd: entry(
    'PSD',
    'psd',
    'image/vnd.adobe.photoshop',
    '8BPS',
    'psd',
    'psd',
    'experimental',
    true,
    'Raw / RLE',
    true,
    true,
    false,
    4096,
  ),
} as const
export type Id = keyof typeof registry
export type Input = Exclude<Id, 'bcanvas'>
export type Output = Exclude<Input, 'svg'>
export const formats = (Object.keys(registry) as Id[]).map((id) => ({ id, ...registry[id] }))
export const outputs = formats
  .filter((f) => f.encoder && f.id !== 'bcanvas')
  .map((f) => f.id as Output)
export const rasters = formats.filter((f) => f.id !== 'bcanvas')
export const accept = rasters.flatMap((f) => f.extensions.map((ext) => '.' + ext)).join(',')
export const iconSizes = [16, 24, 32, 48, 64, 128, 256]
export interface Header extends Size {
  format: Input
  depth: number
  mode: string
  alpha: boolean
  ppi?: number
  ppiY?: number
  orientation?: number
  frames?: number
  pages?: Size[]
  layers?: number
  profile?: string
  mismatch?: boolean
  metadata: Record<string, string>
}
export function header(
  format: Input,
  width: number,
  height: number,
  extra: Partial<Header> = {},
): Header {
  const limit = Math.min(registry[format].maximum, sideLimit())
  check(
    [width, height].every((n) => Number.isInteger(n) && n > 0 && n <= limit),
    'invalidSize',
  )
  return {
    format,
    width,
    height,
    depth: 8,
    mode: 'RGB',
    alpha: registry[format].alpha,
    metadata: {},
    ...extra,
  }
}
export type Policy = 'privateExport' | 'stripAll' | 'keepSupported' | 'rightsOnly' | 'customFields'
export type Options = {
  format: Output
  quality: number
  lossless: boolean
  alpha: boolean
  matte: string
  compression: boolean
  bottom: boolean
  colors: number
  threshold: number
  dither: boolean
  icons: number[]
  fit: 'fit' | 'fill' | 'stretch'
  policy: Policy
  author: string
  copyright: string
  ppi: number
  method: Filter
  scale: number
}
export function defaults(format: Output = 'png', ppi = 72): Options {
  return {
    format,
    quality: format === 'webp' ? 85 : format === 'avif' ? 65 : 90,
    lossless: false,
    alpha: true,
    matte: '#ffffff',
    compression: true,
    bottom: false,
    colors: 256,
    threshold: 128,
    dither: false,
    icons: [...iconSizes],
    fit: 'fit',
    policy: 'privateExport',
    author: '',
    copyright: '',
    ppi,
    method: 'autoFilter',
    scale: 100,
  }
}
export function firstPage(info: Header, index = 0): Size {
  const { width, height } = info.pages?.[index] ?? info
  return (info.orientation ?? 1) >= 5 ? { width: height, height: width } : { width, height }
}
export const hasAlpha = (o: Options) => registry[o.format].alpha && o.alpha
export const mime = (format: Id) => registry[format].mime
