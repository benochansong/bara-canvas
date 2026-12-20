import { check } from './project/limits'
export function valid(ok: unknown): asserts ok {
  check(ok, 'decodeError')
}
export function supported(ok: unknown): asserts ok {
  check(ok, 'unsupportedFeature')
}
export class Binary extends DataView<ArrayBuffer> {
  bytes: Uint8Array<ArrayBuffer>
  constructor(
    bytes: Uint8Array<ArrayBuffer>,
    readonly little = true,
  ) {
    super(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    this.bytes = bytes
  }
  u8 = (at: number) => this.getUint8(at)
  u16 = (at: number) => this.getUint16(at, this.little)
  u32 = (at: number) => this.getUint32(at, this.little)
  i32 = (at: number) => this.getInt32(at, this.little)
  part(at: number, n: number) {
    valid(at >= 0 && n >= 0 && at + n <= this.byteLength)
    return this.bytes.subarray(at, at + n)
  }
  tag(at: number, n = 4) {
    return String.fromCharCode(...this.part(at, n))
  }
  w16(at: number, n: number) {
    this.setUint16(at, n, this.little)
  }
  w32(at: number, n: number) {
    this.setUint32(at, n, this.little)
  }
}
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = i & 1 ? (i >>> 1) ^ 0xedb88320 : i >>> 1
  return i
})
export function crc(data: Uint8Array) {
  let c = -1
  for (const byte of data) c = table[(c ^ byte) & 255]! ^ (c >>> 8)
  return ~c >>> 0
}
