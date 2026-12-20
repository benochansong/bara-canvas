export const modes = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'colorBurn',
  'linearBurn',
  'darkerColor',
  'lighten',
  'screen',
  'colorDodge',
  'linearDodge',
  'lighterColor',
  'overlay',
  'softLight',
  'hardLight',
  'vividLight',
  'linearLight',
  'pinLight',
  'hardMix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const
export type BlendMode = (typeof modes)[number]
export type Affine = [number, number, number, number, number, number]
export const identity: Affine = [1, 0, 0, 1, 0, 0]
export const isIdentity = (matrix: Affine) => matrix.every((v, i) => v === identity[i])

export const operations = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  difference: 'difference',
  exclusion: 'exclusion',
  colorBurn: 'color-burn',
  colorDodge: 'color-dodge',
  softLight: 'soft-light',
  hardLight: 'hard-light',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
} as const satisfies Partial<Record<BlendMode, GlobalCompositeOperation>>
export function nativeMode(mode: BlendMode): GlobalCompositeOperation | undefined {
  return Object.hasOwn(operations, mode) ? operations[mode as keyof typeof operations] : undefined
}
export const categories = [
  'blendBasic',
  'darken',
  'lighten',
  'blendContrast',
  'blendComparison',
  'blendColors',
] as const
export const blendRegistry = modes.map(
  (id, index) =>
    ({
      id,
      name: id === 'linearLight' ? ('blendModeLinear' as const) : id,
      description: `hint_${id}` as const,
      category: categories[[2, 7, 12, 19, 23, 27].findIndex((n) => index < n)]!,
      canvas: nativeMode(id),
      available: true,
      software: id,
      gpu: null,
      transparency: true,
      fill: 'coverage',
      groups: 'isolated',
      clipping: true,
      colorMode: 'RGB/8',
      psd: id.replace(/[A-Z]/g, (c) => ' ' + c.toLowerCase()),
      compatibility: id === 'dissolve' ? 'bake' : 'mapped',
    }) as const,
)
export const modernBlend = (l: { blendMode: BlendMode; blending?: unknown }) =>
  !!l.blending || !nativeMode(l.blendMode)
