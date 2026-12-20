import { validSize } from '../../core/document/model'
import type { Size } from '../../core/types/geometry'
export const units = ['px', 'percentUnit', 'inches', 'cm', 'mm', 'points'] as const
export type Unit = (typeof units)[number]
export const ratios = [
  'freeRatio',
  'originalRatio',
  '1:1',
  '3:2',
  '2:3',
  '4:3',
  '3:4',
  '5:4',
  '4:5',
  '16:9',
  '9:16',
  '16:10',
  '21:9',
  '2:1',
  '1:2',
  'customRatio',
] as const
export const resolutions = [72, 96, 150, 200, 300, 350, 600]
export const size = (width: number, height: number): Size => ({ width, height })
export const roundSize = (s: Size) => size(Math.round(s.width), Math.round(s.height))
export const swapped = (s: Size) => size(s.height, s.width)
export const ratio = (s: Size) => s.width / s.height
export function factor(unit: Unit, ppi: number, original: number) {
  return {
    px: 1,
    percentUnit: original / 100,
    inches: ppi,
    cm: ppi / 2.54,
    mm: ppi / 25.4,
    points: ppi / 72,
  }[unit]
}
export const toPixels = (value: number, ...args: Parameters<typeof factor>) =>
  value * factor(...args)
export const fromPixels = (value: number, ...args: Parameters<typeof factor>) =>
  value / factor(...args)
export const density = (value: number, ppcm: boolean) => (ppcm ? value * 2.54 : value)
export const singleMB = (s: Size) => (s.width * s.height) / 262144
export function checkSize(s: Size, ppi = 72) {
  if (!validSize(s) || !(ppi > 0 && ppi <= 100000)) throw Error('invalidSize')
}
export function ratioValue(name: string, source: Size, custom: Size) {
  if (name === 'freeRatio') return 0
  if (name === 'originalRatio') return ratio(source)
  if (name === 'customRatio') return ratio(custom)
  const [a, b] = name.split(':').map(Number)
  return a! / b!
}
export function resizeAxis(s: Size, axis: keyof Size, value: number, lock: number) {
  if (!lock) return { ...s, [axis]: value }
  return axis === 'width' ? size(value, value / lock) : size(value * lock, value)
}
export const fits = ['stretchImage', 'fitInside', 'padImage', 'fillImage', 'canvasOnly'] as const
export type Fit = (typeof fits)[number]
export function layout(source: Size, target: Size, fit: Fit) {
  checkSize(target)
  const x = target.width / source.width,
    y = target.height / source.height
  const k = fit === 'canvasOnly' ? 1 : fit === 'fillImage' ? Math.max(x, y) : Math.min(x, y)
  const w = source.width * k,
    h = source.height * k
  const output =
    fit === 'fitInside' ? size(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))) : target
  const scale =
    fit === 'stretchImage' || fit === 'fitInside'
      ? size(output.width / source.width, output.height / source.height)
      : size(k, k)
  return {
    output,
    scale,
    x: (output.width - source.width * scale.width) / 2,
    y: (output.height - source.height * scale.height) / 2,
  }
}
export function power(n: number, mode: 'nextPower' | 'prevPower' | 'nearPower') {
  const lo = 2 ** Math.floor(Math.log2(n)),
    hi = 2 ** Math.ceil(Math.log2(n))
  return mode === 'nextPower' ? hi : mode === 'prevPower' ? lo : n - lo < hi - n ? lo : hi
}
export const presetGroups = {
  displayPreset: [
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [7680, 4320],
  ],
  webPreset: [
    [1080, 1080],
    [1080, 1350],
    [1080, 1920],
    [1920, 1080],
    [1280, 720],
    [2560, 1440],
  ],
  texturePreset: [64, 128, 256, 512, 1024, 2048, 4096, 8192].map((n) => [n, n]),
  artPreset: [16, 32, 48, 64, 96, 128, 256].map((n) => [n, n]),
  printPreset: [
    [148, 210],
    [210, 297],
    [297, 420],
    [420, 594],
    [594, 841],
    [841, 1189],
  ],
}
export const sizes = Object.entries(presetGroups).flatMap(([k, list]) =>
  list.map(([a, b], i) => {
    const print = k === 'printPreset'
    return {
      group: k as keyof typeof presetGroups,
      name: (print ? 'A' + (5 - i) + ' · ' : '') + a + ' × ' + b + (print ? ' mm' : ' px'),
      width: a! * (print ? 300 / 25.4 : 1),
      height: b! * (print ? 300 / 25.4 : 1),
    }
  }),
)
