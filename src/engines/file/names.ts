import { registry, type Output } from './registry'
export function safeStem(value: string) {
  let name =
    Array.from(
      value
        .normalize('NFC')
        .replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, '_')
        .replace(/^[. ]+/, ''),
    )
      .slice(0, 54)
      .join('')
      .replace(/[. ]+$/, '') || 'BARA'
  if (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])([ .]|$)/i.test(name)) name = '_' + name
  return name
}
export const stem = (v: string) => v.replace(/\.[^.\\/]*$/, '')
export const serial = (n: number) => '_' + String(n).padStart(3, '0')
export class Names {
  private used = new Set<string>()
  next(value: string, format: Output | 'zip', folders: string[] = []) {
    const ext = format === 'zip' ? format : registry[format].extensions[0]
    const path = folders.map((f) => safeStem(f) + '/').join('') + safeStem(value)
    let i = 0,
      name = path + '.' + ext
    while (this.used.has(name.toLowerCase())) name = path + serial(++i) + '.' + ext
    this.used.add(name.toLowerCase())
    return name
  }
}
