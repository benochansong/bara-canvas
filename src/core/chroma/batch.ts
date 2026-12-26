import { lut, luma, encode } from './transfer'
export function statistics(data: Uint8Array | Uint8ClampedArray, raw = false) {
  const bins = new Uint32Array(256)
  let count = 0,
    sum = 0
  for (let i = 0; i < data.length; i += 4) {
    if (!raw && !data[i + 3]) continue
    const value = raw
      ? data[i]! / 255
      : luma(lut[data[i]!]!, lut[data[i + 1]!]!, lut[data[i + 2]!]!)
    sum += value
    count++
    const k = Math.round(value * 255)
    bins[k] = bins[k]! + 1
  }
  return { sum, count, bins }
}
export type Stats = ReturnType<typeof statistics>
export function roundTrip(data: Uint8Array, temp: Float32Array, out: Uint8Array) {
  if (!temp.length || data.length !== out.length) throw Error('chromaRange')
  for (let offset = 0; offset < data.length; offset += temp.length) {
    const end = Math.min(data.length - offset, temp.length)
    for (let j = 0; j < end; j++) temp[j] = lut[data[offset + j]!]!
    for (let j = 0; j < end; j++) out[offset + j] = Math.round(encode(temp[j]!) * 255)
  }
}
