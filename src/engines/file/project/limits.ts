export const MiB = 1024 * 1024
export const MAX_ARCHIVE = 320 * MiB
export const MAX_DECODED = 384 * MiB
export const MAX_ENTRIES = 198
export { MAX_NODES as MAX_LAYERS } from '../../../core/layer/model'
export const MAGIC = 'org.bara-canvas.project'
export const APP_NAME = 'BARA CANVAS'
export const assetPath = (id: string) => 'assets/raster/' + id + '.png'
export const REQUIRED = ['raster', 'rgb8', 'normal']
export const pathRule =
  /^(?:(?:manifest|document|layers|workspace|checksums)\.json|preview\.png|assets\/smart\/[a-f0-9-]{36}\.(?:bcanvas|bin)|assets\/(?:selection|lut)\/[a-f0-9-]{36}\.bin|assets\/raster\/[a-f0-9-]{36}\.png)$/
export function check(ok: unknown, code = 'invalidProject'): asserts ok {
  if (!ok) throw new Error(code)
}
export type Entries = Record<string, Uint8Array<ArrayBuffer>>
export function validName(name: string) {
  return (
    name.length > 8 &&
    name[0] !== '.' &&
    name.length <= 240 &&
    name === name.trim() &&
    /\.bcanvas$/i.test(name) &&
    !/[<>:"/\\|?*]/.test(name) &&
    ![...name].some((c) => c.charCodeAt(0) < 32) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) &&
    !/[. ]\.bcanvas$/i.test(name)
  )
}
export function defaultName(name: string) {
  const base = name
    .replace(/\.(?:png|webp|jpe?g|tiff?|tga|gif|avif|bmp|svg|ico|psd|bcanvas)$/i, '')
    .replace(/[<>:"/\\|?*]/g, '-')
    .trim()
    .slice(0, 215)
  const file = base + '.bcanvas'
  return validName(file) ? file : 'BARA.bcanvas'
}
