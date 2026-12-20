// Add physical density to canvas-encoded rasters without decoding their pixels.
export async function withDensity(blob: Blob, ppi: number) {
  if (!Number.isFinite(ppi) || ppi <= 0) return blob
  if (blob.type === 'image/jpeg') {
    const density = Math.round(ppi)
    if (density < 1 || density > 65535) return blob
    const header = new Uint8Array(await blob.slice(0, 20).arrayBuffer())
    if (header.length < 20 || header[0] !== 255 || header[1] !== 216) return blob
    const jfif = new Uint8Array([255, 224, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0])
    const view = new DataView(jfif.buffer)
    view.setUint16(12, density)
    view.setUint16(14, density)
    if (
      header[2] === 255 &&
      header[3] === 224 &&
      header[6] === 74 &&
      header[7] === 70 &&
      header[8] === 73 &&
      header[9] === 70
    ) {
      header.set(jfif.subarray(11, 16), 13)
      return new Blob([header, blob.slice(20)], { type: blob.type })
    }
    return new Blob([blob.slice(0, 2), jfif, blob.slice(2)], { type: blob.type })
  }
  if (blob.type !== 'image/png') return blob
  const density = Math.round(ppi / 0.0254)
  if (!density) return blob
  const chunk = new Uint8Array(21),
    view = new DataView(chunk.buffer)
  view.setUint32(0, 9)
  view.setUint32(4, 0x70485973)
  view.setUint32(8, density)
  view.setUint32(12, density)
  chunk[16] = 1
  let crc = -1
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1
  }
  view.setUint32(17, ~crc)
  let at = 33
  while (at + 12 <= blob.size) {
    const head = new DataView(await blob.slice(at, at + 8).arrayBuffer())
    const type = head.getUint32(4),
      length = head.getUint32(0)
    if (type === 0x70485973 || type === 0x49444154) {
      const tail = type === 0x70485973 ? at + length + 12 : at
      return new Blob([blob.slice(0, at), chunk, blob.slice(tail)], { type: blob.type })
    }
    at += length + 12
  }
  return blob
}
