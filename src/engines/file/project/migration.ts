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
  'groupCompositingV1',
  'adjustmentsV1',
  'smartStackV1',
  'chromaV1',
  'harmonyV1',
  'gradientsV1',
  'themesV1',
  'gradeV1',
  'lutV1',
  'palettesV1',
  'channelsV1',
  'luminosityV1',
  'compositeV1',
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
// 012–043 rendered masked pass-through groups in isolation. Preserve that
// appearance when loading an archive written before backdrop interpolation.
export function restoreGroups(layers: Layer[], features: string[], comps: LayerComp[]) {
  const legacy = !features.includes('groupCompositingV1')
  const plain = new Map<string | null, string>()
  let repairs = 0
  for (const l of layers) {
    if (
      legacy &&
      l.type === 'group' &&
      ((l.pasteMask && l.pasteMask.enabled !== false) || l.vectorMask?.enabled)
    ) {
      if (l.composition === 'passThrough') l.composition = 'isolated'
      for (const comp of comps) {
        const appearance = comp.states[l.id]?.appearance
        if (appearance?.composition === 'passThrough') appearance.composition = 'isolated'
      }
    }
    if (!l.clip) plain.set(l.parentId, l.id)
    else if (l.clip.base !== plain.get(l.parentId)) {
      // Never let a repaired node become a new base for the remainder of a broken run.
      l.clip = undefined
      plain.delete(l.parentId)
      repairs++
    }
  }
  return repairs
}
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
  channels = false,
  chroma = false,
  harmony = false,
  palettes = false,
  gradients = false,
  themes = false,
) {
  const features = [...REQUIRED]
  if (layers.some((l) => l.type === 'adjustment' && l.adjustment.kind === 'grade'))
    features.push('gradeV1')
  if (layers.some((l) => l.type === 'adjustment' && l.adjustment.kind === 'lut'))
    features.push('lutV1')
  if (themes || layers.some((l) => l.type === 'adjustment' && l.adjustment.kind === 'colorReplace'))
    features.push('themesV1')
  if (
    gradients ||
    layers.some(
      (l) =>
        l.gradientFill ||
        (l.type === 'adjustment' &&
          l.adjustment.kind === 'gradientMap' &&
          l.adjustment.chromaGradient) ||
        l.style?.effects.some((e) => 'chromaGradient' in e && e.chromaGradient),
    )
  )
    features.push('gradientsV1')
  if (palettes) features.push('palettesV1')
  if (harmony) features.push('harmonyV1')
  if (chroma) features.push('chromaV1')
  if (channels) features.push('channelsV1')
  if (layers.some((l) => l.compositeSession)) features.push('compositeV1')
  if (
    layers.some(
      (l) =>
        l.exposureBlend ||
        l.pasteMask?.luminosity ||
        l.filterStack?.mask?.luminosity ||
        l.filterStack?.filters.some((f) => f.mask?.luminosity),
    )
  )
    features.push('luminosityV1')
  if (layers.some((l) => l.filterStack)) features.push('smartStackV1')
  if (
    layers.some((l) => l.type === 'adjustment') ||
    versions?.some((c) => Object.values(c.states).some((s) => s.type === 'adjustment'))
  )
    features.push('adjustmentsV1')
  const bases = new Set(layers.map((l) => l.clip?.base))
  if (
    layers.some(
      (l) =>
        l.composition === 'passThrough' &&
        (l.opacity !== 1 ||
          l.fillOpacity !== 1 ||
          l.clip ||
          bases.has(l.id) ||
          (l.pasteMask && l.pasteMask.enabled !== false) ||
          l.vectorMask?.enabled),
    ) ||
    versions?.some((c) =>
      Object.values(c.states).some(
        (s) =>
          s.appearance?.composition === 'passThrough' &&
          (s.appearance.opacity !== 1 || s.appearance.fillOpacity !== 1),
      ),
    )
  )
    features.push('groupCompositingV1')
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
