import { FORMAT } from '../../../core/document/model'
import { check, MAGIC, REQUIRED, type Entries } from './limits'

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
    manifest.requiredFeatures.every((feature) => REQUIRED.includes(feature)),
    'unsupportedFeature',
  )
  check(REQUIRED.every((feature) => manifest.requiredFeatures.includes(feature)))
}
