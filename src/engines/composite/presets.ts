import { z } from 'zod'
import { defaults, options, type Options } from './model'
const catalog: [string, string, Partial<Options>][] = [
  [
    'Landscape Panorama',
    '풍경 파노라마',
    { projection: 'cylindrical', levels: 5, match: 'luminance' },
  ],
  [
    'City Panorama',
    '도시 파노라마',
    { alignment: 'perspective', levels: 4, amount: 0.4, match: 'statistics' },
  ],
  ['Architecture Panorama', '건축 파노라마', { alignment: 'affine', levels: 5, detail: 1 }],
  ['Wide Mountain', '넓은 산맥', { projection: 'spherical', fov: 95, width: 16, levels: 6 }],
  ['Vertical Panorama', '세로 파노라마', { alignment: 'translation', crop: true, width: 8 }],
  ['Jewelry Detail', '보석 디테일', { sensitivity: 5, noise: 0.12, radius: 3 }],
  ['Macro Photography', '매크로 사진', { sensitivity: 4, alignment: 'similarity', levels: 5 }],
  ['Product Sharp', '제품 선명도', { sensitivity: 3.5, radius: 6, sharpen: 0.2 }],
  ['Electronics Detail', '전자 제품', { noise: 0.5, sensitivity: 4.2, radius: 2 }],
  ['Architecture Model', '건축 모형', { radius: 7, levels: 6, noise: 0.3 }],
  ['Natural Exposure', '자연스러운 노출', { saturation: 0.3, ghost: 0.4 }],
  ['Landscape Exposure', '풍경 노출', { saturation: 0.6, contrast: 1.3, levels: 6 }],
  ['Interior Window', '실내 창문', { high: 1.4, exposed: 2, ghost: 0.7 }],
  ['Sunset Balance', '일몰 균형', { exposed: 1.5, low: 0.8, saturation: 0.8 }],
  ['Night City', '도시 야경', { low: 1.7, contrast: 0.6, ghost: 0.85 }],
  [
    'Portrait Background Match',
    '인물 배경 일치',
    { match: 'statistics', skin: 0.72, light: 0.18, matte: 'defringe' },
  ],
  ['Product Background Match', '제품 배경 일치', { match: 'luminance', light: 0.2, protect: 0.64 }],
  ['Warm Lighting', '따뜻한 조명', { temp: 0.28, gradient: 0.24, light: 0.25 }],
  ['Cool Lighting', '차가운 조명', { temp: -0.32, tint: 0.03, light: 0.28 }],
  ['Film Grain Match', '필름 입자 일치', { texture: 0.8, grain: 3, seed: 124 }],
  [
    'Exterior Billboard',
    '외벽 광고판',
    { alignment: 'perspective', light: 0.42, match: 'luminance', texture: 0.6 },
  ],
  [
    'Interior Wall Art',
    '실내 벽면 디자인',
    { alignment: 'perspective', cast: 0.24, length: 0.05, distance: 5, light: 0.3 },
  ],
  [
    'Floor Logo',
    '바닥 로고',
    { alignment: 'perspective', match: 'statistics', protect: 0.4, amount: 0.35 },
  ],
  ['Glass Reflection', '유리 반사', { reflect: 0.43, rough: 3, contact: 0.24 }],
  ['Atmospheric Distance', '대기 거리감', { haze: 0.66, reduction: 0.5, depthBlur: 3 }],
  [
    'BARA Cinematic Composite',
    'BARA 시네마틱 합성',
    { temp: -0.18, gradient: 0.44, grain: 2, haze: 0.13 },
  ],
  [
    'BARA Natural Blend',
    'BARA 자연스러운 혼합',
    { mode: 'autoBlend', levels: 5, width: 12, match: 'statistics', amount: 0.32 },
  ],
  [
    'BARA Product Studio',
    'BARA 제품 스튜디오',
    { contact: 0.5, reflect: 0.23, cast: 0.18, neutral: 0.3 },
  ],
  [
    'BARA Architecture Vision',
    'BARA 건축 투시',
    { light: 0.36, alignment: 'perspective', haze: 0.24, texture: 0.33 },
  ],
  [
    'BARA Game Poster',
    'BARA 게임 포스터',
    { rim: 0.55, contact: 0.5, gradient: 0.32, grain: 1.3, match: 'statistics' },
  ],
]
export const presets = catalog.map(([name, ko, s], i) => ({
  name,
  ko,
  value: options.parse({
    ...defaults(),
    mode: i < 5 ? 'panorama' : i < 10 ? 'focusStack' : i < 15 ? 'exposureFusion' : 'manual',
    ...s,
  }),
}))
const pack = z.strictObject({
  version: z.literal(1),
  items: z
    .array(z.strictObject({ name: z.string().trim().min(1).max(96), value: options }))
    .min(1)
    .max(64),
})
export type Preset = { name: string; value: Options }
export const encode = (items: Preset[]) =>
  JSON.stringify(
    pack.parse({ version: 1, items: items.map(({ name, value }) => ({ name, value })) }),
  )
export function parse(text: string) {
  if (text.length > 1048576) throw Error('tooLarge')
  return pack.parse(JSON.parse(text)).items
}
