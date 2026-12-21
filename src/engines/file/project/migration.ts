import type { Layer } from '../../../core/layer/model'
import type { LayerComp } from '../../../core/layer/comps'
import { isIdentity, modernBlend } from '../../../core/layer/blend'
import { FORMAT } from '../../../core/document/model'
import { check, MAGIC, REQUIRED, type Entries } from './limits'

const supported = [
  ...REQUIRED,
  'blendModes',
  'affine',
  'layerTree',
  'transformV1',
  'canvasGeometry',
  'advancedLayerV1',
  'layerRelationsV1',
  'advancedBlendV1',
  'layerStyleV1',
  'smartObjectV1',
  'layerMaskV1',
  'maskPropertiesV1',
  'vectorsV1',
  'localFilterV1',
  'localRetouchV1',
  'pasteMaskV1',
  'precisionV1',
  'selectionV1',
  'selectionOriginV1',
  'lassoV1',
  'magneticV1',
  'colorSelectionV1',
  'colorRangeV1',
  'selectionModificationV1',
  'quickSelectionV1',
]
export function requiredFeatures(
  layers: Layer[],
  tree = true,
  comps = false,
  relations = false,
  versions?: LayerComp[],
  light = false,
  precision = false,
  marquee = false,
  paths = false,
  magnetic = false,
  color = false,
  range = false,
  quick = false,
  modification = false,
  alphaSource = false,
  previousAlpha = false,
  vectors = false,
) {
  const features = [...REQUIRED]
  if (vectors || layers.some((l) => l.vectorMask)) features.push('vectorsV1')
  if (layers.some((l) => l.blendMode !== 'normal')) features.push('blendModes')
  if (layers.some((l) => !isIdentity(l.transform))) features.push('affine')
  if (
    layers.some(
      (l) =>
        l.transformVersion || l.projection || l.pivot || l.interpolation || l.transformRevision,
    )
  )
    features.push('transformV1')
  if (layers.some((l) => l.type === 'background' && l.transformVersion))
    features.push('canvasGeometry')
  if (
    comps ||
    layers.some(
      (l) =>
        l.effects?.length ||
        l.fillOpacity !== 1 ||
        l.composition ||
        l.transformLock ||
        l.effectLock,
    )
  )
    features.push('advancedLayerV1')
  if (relations || layers.some((l) => l.clip)) features.push('layerRelationsV1')
  if (
    layers.some(modernBlend) ||
    versions?.some((c) =>
      Object.values(c.states).some((s) => s.appearance && modernBlend(s.appearance)),
    )
  )
    features.push('advancedBlendV1')
  if (
    light ||
    layers.some((l) => l.style) ||
    versions?.some((c) => Object.values(c.states).some((s) => s.style))
  )
    features.push('layerStyleV1')
  if (layers.some((l) => l.smart)) features.push('smartObjectV1')
  if (
    alphaSource ||
    layers.some((l) => l.pasteMask && (l.type !== 'group' || l.pasteMask.enabled !== undefined))
  )
    features.push('layerMaskV1')
  if (
    layers.some(
      ({ pasteMask: m }) =>
        m && (m.origin || m.initialTransform || (m.pixels && (m.feather || m.density !== 1))),
    )
  )
    features.push('maskPropertiesV1')
  if (layers.some((l) => l.localFilter)) features.push('localFilterV1')
  if (layers.some((l) => l.retouch)) features.push('localRetouchV1')
  if (layers.some((l) => l.pasteMask)) features.push('pasteMaskV1')
  if (marquee || layers.some((l) => l.pasteMask?.pixels)) features.push('selectionV1')
  if (previousAlpha) features.push('selectionOriginV1')
  if (paths) features.push('lassoV1')
  if (magnetic) features.push('magneticV1')
  if (color) features.push('colorSelectionV1')
  if (range) features.push('colorRangeV1')
  if (modification) features.push('selectionModificationV1')
  if (quick) features.push('quickSelectionV1')
  if (precision) features.push('precisionV1')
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
