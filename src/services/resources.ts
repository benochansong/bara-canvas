export class ImageResources {
  private images = new Map<string, ImageBitmap>()
  add(image: ImageBitmap) {
    const id = crypto.randomUUID()
    this.images.set(id, image)
    return id
  }
  get(id: string) {
    const image = this.images.get(id)
    if (!image) throw new Error('missing bitmap')
    return image
  }
  release(id: string) {
    this.images.get(id)?.close()
    this.images.delete(id)
  }
}
export const resources = new ImageResources()
