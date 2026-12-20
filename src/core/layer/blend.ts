export const modes = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'difference',
  'exclusion',
  'colorBurn',
  'colorDodge',
  'softLight',
  'hardLight',
  'hue',
  'saturation',
  'color',
  'luminosity',
] as const
export type BlendMode = (typeof modes)[number]
export type Affine = [number, number, number, number, number, number]
export const identity: Affine = [1, 0, 0, 1, 0, 0]
export const isIdentity = (matrix: Affine) => matrix.every((v, i) => v === identity[i])
