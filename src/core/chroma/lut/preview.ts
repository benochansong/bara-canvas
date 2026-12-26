import { type Stack } from './model'
import { render } from './sample'
import { eligible, CubeGPU } from './gpu'
import type { Raster } from './bake'
export type Request = { image: Raster; s: Stack; cpu: boolean }
export class Preview {
  gpu?: CubeGPU
  run({ image, s, cpu }: Request) {
    if (!cpu && eligible(s)) {
      try {
        this.gpu ??= new CubeGPU()
        return { data: this.gpu.render(image, s), engine: 'WebGL2', warn: false }
      } catch {
        this.dispose()
      }
    }
    let warn = false
    const data = render(image.data, s, () => (warn = true))
    return { data, engine: 'CPU', warn }
  }
  dispose() {
    this.gpu?.dispose()
    this.gpu = undefined
  }
}
