import type { Layer } from '../../../core/layer/model'
import { isIdentity } from '../../../core/layer/blend'
import { FORMAT } from '../../../core/document/model'
import { check, MAGIC, REQUIRED, type Entries } from './limits'

const supported = [...REQUIRED, 'blendModes', 'affine', 'layerTree']
export function requiredFeatures(layers: Layer[], tree = true) {
  const features = [...REQUIRED]
  if (layers.some((l) => l.blendMode !== 'normal')) features.push('blendModes')
  if (layers.some((l) => !isIdentity(l.transform))) features.push('affine')
  if (tree) features.push('layerTree')
  return features
}
export interface Migration {
  from: string
  to: string
  convert: (copy: Entries) => Promise<Entries>
}

export function checkVersion(manifest: {
  format: string
  formatVersion: string
  requiredFeatures: string[]
}) {
  check(manifest.format === MAGIC)
  check(manifest.formatVersion === FORMAT, 'unsupportedVersion')
  check(
    manifest.requiredFeatures.every((feature) => supported.includes(feature)),
    'unsupportedFeature',
  )
  check(REQUIRED.every((feature) => manifest.requiredFeatures.includes(feature)))
}
