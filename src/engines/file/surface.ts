export function surface(width: number, height: number) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}
type Surface = ReturnType<typeof surface>
export function toBlob(canvas: Surface, { type = 'image/png', quality }: ImageEncodeOptions = {}) {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality })
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('canvasError'))), type, quality),
  )
}
export async function snapshot(canvas: Surface) {
  if ('transferToImageBitmap' in canvas) return canvas.transferToImageBitmap()
  try {
    return await createImageBitmap(canvas)
  } finally {
    canvas.width = 0
  }
}
