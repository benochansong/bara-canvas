export const presets = [
  { key: 'fullHD', width: 1920, height: 1080 },
  { key: 'uhd', width: 3840, height: 2160 },
  { key: 'square', width: 1080, height: 1080 },
  { key: 'portrait', width: 1080, height: 1920 },
  { key: 'a4', width: 2480, height: 3508 },
  { key: 'texture', width: 1024, height: 1024 },
  { key: 'textureHD', width: 2048, height: 2048 },
] as const
export type PresetKey = (typeof presets)[number]['key'] | 'custom'
