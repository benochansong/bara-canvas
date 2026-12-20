// The transferred bitmap is an independent handle. The original stays in the editor.
self.onmessage = async ({ data: image }: MessageEvent<ImageBitmap>) => {
  try {
    const canvas = new OffscreenCanvas(image.width, image.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('context')
    ctx.drawImage(image, 0, 0)
    if (ctx.isContextLost?.()) throw new Error('context')
    const png = await canvas.convertToBlob({ type: 'image/png' })
    self.postMessage(png)
  } catch {
    self.postMessage(null)
  } finally {
    image.close()
  }
}
