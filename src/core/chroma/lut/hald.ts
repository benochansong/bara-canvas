import { png, decode } from '../../../engines/channels/png'
import { type Stack, requireValue, table, point } from './model'
import { transform } from './sample'
export function hald(s: Stack, level: number) {
  requireValue(Number.isInteger(level) && level >= 2 && level <= 12)
  const n = level ** 2,
    width = level ** 3,
    data = new Uint8Array(width * width * 4),
    fn = transform(s)
  for (let i = 0; i < width * width; i++) {
    const v = fn(point(i, n, '3D'))
    for (let j = 0; j < 3; j++) data[i * 4 + j] = Math.round(Math.max(0, Math.min(1, v[j]!)) * 255)
    data[i * 4 + 3] = 255
  }
  return png({ width, height: width, data }, 3)
}
export function fromHald(file: Uint8Array) {
  const header = new DataView(file.buffer, file.byteOffset, file.length),
    w = header.getUint32(16),
    l = Math.round(Math.cbrt(w))
  requireValue(
    w === header.getUint32(20) && w === l ** 3 && l >= 2 && l <= 12 && file[24] === 8,
    'HALD',
  )
  const { data } = decode(file),
    out = new Float32Array(w * w * 3)
  for (let i = 0; i < w * w; i++) {
    requireValue(data[4 * i + 3] === 255)
    for (let j = 0; j < 3; j++) out[i * 3 + j] = data[i * 4 + j]! / 255
  }
  return { ...table('HALD ' + l, '3D', l * l, out.buffer), source: 'HALD PNG' }
}
