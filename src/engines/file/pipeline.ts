import { surface, toBlob } from './surface'
import { workerTask } from './project/worker'
import type { Job } from './codec.worker'
import { valid } from './binary'
import { detect, identify } from './detection'
import { firstPage, header, mime, registry, defaults, type Header, type Options } from './registry'
import { vector } from './svg'
import { check, MiB } from './project/limits'
import type { PsdData } from './psd'
import type { Size } from '../../core/types/geometry'

export const fileStats = { workers: 0, completed: 0, failed: 0, ms: 0 }
export async function codec<T>(job: Job, signal: AbortSignal, transfer: Transferable[] = []) {
  signal.throwIfAborted()
  const start = performance.now()
  const worker = new Worker(new URL('./codec.worker.ts', import.meta.url), { type: 'module' })
  fileStats.workers++
  try {
    const result = await workerTask<{ error: string } | { value: T }>(worker, job, signal, transfer)
    if ('error' in result) throw Error(result.error)
    fileStats.completed++
    return result.value
  } catch (e) {
    fileStats.failed++
    throw e
  } finally {
    fileStats.workers--
    fileStats.ms = performance.now() - start
  }
}
export async function inspect(file: File, signal: AbortSignal) {
  check(file.size > 0 && file.size <= 320 * MiB, 'tooLarge')
  const part = await file.slice(0, 128).text()
  const h = part.trimStart().startsWith('<')
    ? (check(file.size <= 2 * MiB, 'tooLarge'), vector(await file.text()).info)
    : file.size > 2 * MiB
      ? await codec<Header>({ op: 'inspect', file }, signal)
      : detect(new Uint8Array(await file.arrayBuffer()))
  signal.throwIfAborted()
  return identify(h, file)
}
export const readLayers = (file: Blob, signal: AbortSignal) =>
  codec<PsdData>({ op: 'psd', file }, signal)
export async function decode(
  file: Blob,
  h: Header,
  signal: AbortSignal,
  index = 0,
  size?: Size,
  matte?: string,
) {
  signal.throwIfAborted()
  const fmt = h.format
  let b: ImageBitmap
  if (fmt === 'svg') b = await vector(await file.text()).raster(size ?? h, matte)
  else if (fmt === 'psd') {
    const psd = await readLayers(file, signal)
    valid(psd.composite)
    b = await createImageBitmap(psd.composite)
  } else if (registry[fmt].decoder === 'browser') {
    b = await createImageBitmap(file.slice(0, file.size, mime(fmt)), {
      imageOrientation: 'from-image',
      colorSpaceConversion: 'default',
    })
  } else b = await codec<ImageBitmap>({ op: 'decode', file, index }, signal)
  try {
    signal.throwIfAborted()
    header(fmt, b.width, b.height)
    const s = firstPage(h, index)
    if (!['svg', 'tiff', 'avif'].includes(fmt)) valid(s.width === b.width && s.height === b.height)
    return b
  } catch (e) {
    b.close()
    throw e
  }
}
export async function encoded(
  bitmap: ImageBitmap,
  o: Options,
  metadata: Record<string, string>,
  signal: AbortSignal,
) {
  try {
    if (o.format !== 'ico') header(o.format, bitmap.width, bitmap.height)
    check(
      o.quality >= 1 &&
        o.quality <= 100 &&
        o.ppi > 0 &&
        o.ppi <= (o.format === 'jpeg' || o.format === 'psd' ? 65535 : 100000),
      'invalidSize',
    )
    signal.throwIfAborted()
    const blob =
      typeof OffscreenCanvas === 'undefined'
        ? await (await import('./encoder')).encode(bitmap, o, metadata)
        : await codec<Blob>({ op: 'encode', source: bitmap, o, metadata }, signal, [bitmap])
    return verify(blob, o, signal)
  } finally {
    bitmap.close()
  }
}
export async function verify(blob: Blob, o: Options, signal: AbortSignal) {
  const h = await inspect(
    new File([blob], 'output.' + registry[o.format].extensions[0], { type: blob.type }),
    signal,
  )
  check(h.format === o.format && blob.type === mime(o.format), 'exportError')
  if (o.format === 'webp' && o.lossless) valid(h.metadata.codec === 'VP8L')
  if (registry[o.format].density) check(!!h.ppi && Math.abs(h.ppi - o.ppi) < 0.51, 'exportError')
  return { blob, h }
}
export type Available = { avif: boolean; webp: boolean; lossless: boolean; nativeAvif: boolean }
let probe: Promise<Available> | undefined
export function capabilities() {
  return (probe ??= (async () => {
    const c = surface(4, 4)
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ff000080'
    ctx.fillRect(0, 0, 2, 2)
    const signal = new AbortController().signal
    async function test(format: 'avif' | 'webp', lossless = false) {
      try {
        const { blob, h } = await encoded(
          await createImageBitmap(c),
          { ...defaults(format), lossless },
          {},
          signal,
        )
        const b = await decode(blob, h, signal)
        b.close()
        return true
      } catch {
        return false
      }
    }
    const nativeAvif = await toBlob(c, { type: mime('avif') })
      .then((b) => b.type === mime('avif'))
      .catch(() => false)
    return {
      webp: await test('webp'),
      lossless: await test('webp', true),
      avif: await test('avif'),
      nativeAvif,
    }
  })())
}
