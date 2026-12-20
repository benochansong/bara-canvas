import { materialize, type LayerComp } from '../../core/layer/comps'
import type { RasterDocument } from '../../core/document/model'
import { resources } from '../../services/resources'
import { Names, serial } from './names'
import { output } from './output'
import { defaults } from './registry'
import { capabilities } from './pipeline'
import { archive } from './batch'
import { check, MiB } from './project/limits'
export const compDefaults = {
  format: 'png' as 'png' | 'jpeg' | 'webp',
  scale: 100,
  quality: 90,
  alpha: true,
  prefix: '',
  suffix: '',
  numbered: false,
  zip: true,
}
export async function exportComps(
  doc: RasterDocument,
  comps: LayerComp[],
  o: typeof compDefaults,
  signal: AbortSignal,
  progress = (n: number) => {
    void n
  },
) {
  const release = resources.pin(doc)
  try {
    check(
      comps.length > 0 && o.scale > 0 && o.scale <= 800 && o.quality >= 1 && o.quality <= 100,
      'invalidSize',
    )
    if (o.format === 'webp') check((await capabilities()).webp, 'unsupportedFeature')
    const names = new Names(),
      files = []
    let bytes = 0
    for (const [i, c] of comps.entries()) {
      signal.throwIfAborted()
      const copy = materialize(doc, c)
      const { blob } = await output(
        copy,
        {
          ...defaults(o.format, doc.resolution),
          scale: o.scale,
          quality: o.quality,
          alpha: o.alpha,
        },
        signal,
      )
      bytes += blob.size
      check(bytes <= 256 * MiB, 'tooLarge')
      const name = names.next(
        o.prefix + c.name + o.suffix + (o.numbered ? serial(i + 1) : ''),
        o.format,
      )
      files.push({ name, blob })
      progress(i + 1)
    }
    signal.throwIfAborted()
    return o.zip
      ? [{ name: names.next(doc.name + '-comps', 'zip'), blob: await archive(files, signal) }]
      : files
  } finally {
    release()
  }
}
