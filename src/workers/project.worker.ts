import { decode, encode, type Job } from '../engines/file/project/codec'
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const result =
      data.op === 'encode' ? await encode(data.snapshot) : await decode(data.file, data.limit)
    self.postMessage({ result })
  } catch (error) {
    const key = error instanceof Error ? error.message : ''
    const known = [
      'tooLarge',
      'unsupportedVersion',
      'unsupportedFeature',
      'integrityError',
      'invalidProject',
    ]
    self.postMessage({ error: known.includes(key) ? key : 'invalidProject' })
  }
}
